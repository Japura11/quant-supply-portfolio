"""QNT-04 · Volatilidad condicional con GARCH(1,1) usando arch."""
from __future__ import annotations

from arch import arch_model
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from statsmodels.stats.diagnostic import het_arch

from nucleo import BORDE, Dataset, FONDO, Falla, NoAplica, SERIES, SUAVE, TEXTO, sin_calendario

ID, NOMBRE = "QNT-04", "GARCH · volatilidad condicional"
ORIGEN = "notebook 04_GARCH_Volatility/1_Finance_Concept_GARCH · arch"
PREGUNTA = "¿Cómo varía el riesgo en el tiempo y cuánto tarda en disiparse un choque?"

REMEDIO = "se quita el patrón de calendario y los errores siguen una t de Student, que tolera meses extremos como abril de 2020"
MIN_OBS = 50
HORIZONTE = 30


def _unidad_tiempo(freq: str) -> str:
    return {"D": "días", "MS": "meses", "QS": "trimestres"}.get(freq, "periodos")


def _fechas_futuras(ultima: pd.Timestamp, freq: str, pasos: int) -> pd.DatetimeIndex:
    if freq == "D":
        return pd.bdate_range(ultima + pd.Timedelta(days=1), periods=pasos)
    if freq == "QS":
        return pd.DatetimeIndex([ultima + pd.DateOffset(months=3 * i) for i in range(1, pasos + 1)])
    return pd.DatetimeIndex([ultima + pd.DateOffset(months=i) for i in range(1, pasos + 1)])


def _submuestrear(n: int, maximo: int = 250) -> np.ndarray:
    if n <= maximo:
        return np.arange(n, dtype=int)
    return np.unique(np.linspace(0, n - 1, maximo, dtype=int))


def _formatear_fechas(ax) -> None:
    loc = mdates.AutoDateLocator(minticks=4, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    r = sin_calendario(ds.retornos(), ds.periodo) if corregido else ds.retornos()
    n = len(r)
    if n < MIN_OBS:
        raise NoAplica(f"{n} retornos, se requieren al menos {MIN_OBS} para estimar GARCH(1,1).")

    r_arr = r.to_numpy(dtype=float)
    std_r = float(np.std(r_arr, ddof=0))
    if not np.isfinite(std_r) or std_r <= 0:
        raise NoAplica("Retornos constantes: no hay volatilidad que modelar.")

    # Corrección al notebook: ARCH-LM sobre retornos centrados y sin imputar rezagos con la media
    lags = min(5, max(2, n // 20))
    lm_antes, p_antes, _, _ = het_arch(r_arr - float(np.mean(r_arr)), nlags=lags)
    if not np.isfinite(p_antes) or p_antes > 0.05:
        raise NoAplica(
            f"Sin efecto ARCH significativo (rezagos={lags}): LM = {lm_antes:.2f}, p = {p_antes:.3f} (> 0.05)."
        )

    # Escala cómoda para SLSQP en arch (std entre 1 y 50); luego se regresa a escala original
    escala = 10.0 / std_r if (std_r < 1.0 or std_r > 50.0) else 1.0
    y_fit = r_arr * escala
    modelo = arch_model(y_fit, mean="Constant", vol="Garch", p=1, q=1, dist="t" if corregido else "normal", rescale=False)
    res = modelo.fit(disp="off", show_warning=False)

    opt = getattr(res, "optimization_result", None)
    nit = int(getattr(opt, "nit", 1)) if opt is not None else 1
    sv = None
    if res.convergence_flag != 0 or nit == 0:
        sv = np.array([float(np.mean(y_fit)), max(float(np.var(y_fit)) * 0.05, 1e-4), 0.08, 0.87] + ([8.0] if corregido else []))
        res = modelo.fit(starting_values=sv, disp="off", show_warning=False)
        opt = getattr(res, "optimization_result", None)
        nit = int(getattr(opt, "nit", 1)) if opt is not None else 1

    if res.convergence_flag != 0:
        raise Falla(f"GARCH(1,1) no convergió (código {res.convergence_flag}).")
    if nit == 0 or (sv is not None and float(np.linalg.norm(res.params.to_numpy(dtype=float) - sv)) < 1e-6):
        raise Falla("El optimizador GARCH(1,1) no se movió del punto de partida.")

    omega_s = float(res.params["omega"])
    alpha = float(res.params["alpha[1]"])
    beta = float(res.params["beta[1]"])
    omega = omega_s / (escala * escala)
    persistencia = alpha + beta

    if not np.all(np.isfinite([omega, alpha, beta])) or omega <= 0 or alpha < 0 or beta < 0:
        raise Falla(f"Parámetros GARCH inválidos: ω={omega:.4f}, α={alpha:.3f}, β={beta:.3f}.")
    if persistencia <= 1e-4:
        raise Falla(f"GARCH colapsó a volatilidad constante (α+β = {persistencia:.4f}).")
    if persistencia >= 0.9995:
        raise Falla(
            f"Varianza no estacionaria: α+β = {persistencia:.4f} (≥ 1, los choques no se disipan)."
        )

    # Chequeo en residuos estandarizados: no debe quedar efecto ARCH
    z_resid = np.asarray(res.std_resid, dtype=float)
    z_resid = z_resid[np.isfinite(z_resid)]
    lm_desp, p_desp, _, _ = het_arch(z_resid - float(np.mean(z_resid)), nlags=lags)
    if not np.isfinite(p_desp) or p_desp <= 0.05:
        raise Falla(
            f"Queda efecto ARCH en los residuos estandarizados: LM = {lm_desp:.2f}, p = {p_desp:.3f} (≤ 0.05)."
        )

    sigma = np.asarray(res.conditional_volatility, dtype=float) / escala
    sigma_lp = float(np.sqrt(omega / (1.0 - persistencia)))
    # Corrección al notebook: vida media del choque usa α+β (no 1/(1-β))
    vida_media = float(np.log(0.5) / np.log(persistencia))

    fc = res.forecast(horizon=HORIZONTE)
    var_fc = np.asarray(fc.variance.iloc[-1], dtype=float)
    sigma_fc = np.sqrt(np.maximum(var_fc, 0.0)) / escala
    fechas_fc = _fechas_futuras(pd.Timestamp(r.index[-1]), ds.frecuencia, HORIZONTE)

    avisos: list[str] = []
    if persistencia > 0.97:
        avisos.append(f"Persistencia muy alta (α+β = {persistencia:.3f}): la volatilidad tarda en normalizarse.")

    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    u_tiempo = _unidad_tiempo(ds.frecuencia)
    sig_act = float(sigma[-1])
    rel = "por encima" if sig_act > 1.15 * sigma_lp else ("por debajo" if sig_act < 0.85 * sigma_lp else "cerca")
    titular = (
        f"{ds.nombre}: volatilidad actual {sig_act:.2f} {unidad_ret} ({rel} de lo normal, {sigma_lp:.2f} {unidad_ret}); "
        f"un choque tarda {vida_media:.1f} {u_tiempo} en caer a la mitad."
    )
    titulo_fig = f"{ds.nombre}: riesgo actual {sig_act:.2f} {unidad_ret} vs normal {sigma_lp:.2f} {unidad_ret}"

    # Figura: volatilidad condicional + pronóstico 30 pasos y retornos con banda ±2σ
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2), gridspec_kw={"height_ratios": [1.7, 1.1]})
    ax1.plot(r.index, np.abs(r_arr), color=SUAVE, lw=0.6, alpha=0.28, label="|Variación|")
    ax1.plot(r.index, sigma, color=SERIES[0], lw=1.6, label="Volatilidad condicional σ")
    ax1.plot(fechas_fc, sigma_fc, color=SERIES[3], lw=1.8, ls="--", label=f"Pronóstico {HORIZONTE} pasos")
    ax1.axhline(sigma_lp, color=SERIES[2], lw=1.1, ls=":", label=f"Largo plazo ({sigma_lp:.2f})")
    ax1.set_title(titulo_fig)
    ax1.set_ylabel(f"Volatilidad ({unidad_ret})")
    ax1.legend(loc="best", ncol=2)
    _formatear_fechas(ax1)

    ax2.fill_between(r.index, -2.0 * sigma, 2.0 * sigma, color=SERIES[0], alpha=0.18, label="Banda ±2σ")
    ax2.plot(r.index, r_arr, color=SERIES[1], lw=0.8, alpha=0.85, label="Variación")
    ax2.axhline(0.0, color=BORDE, lw=0.8)
    ax2.set_ylabel(f"Variación ({unidad_ret})")
    ax2.set_title(
        f"Retornos y banda ±2σ (ARCH-LM residuos p = {p_desp:.3f}, α+β = {persistencia:.3f})",
        fontsize=9.5, color=SUAVE,
    )
    ax2.legend(loc="best", ncol=2)
    _formatear_fechas(ax2)

    idx_sub = _submuestrear(n, 250)
    metricas = {
        f"Volatilidad actual ({unidad_ret})": round(sig_act, 3),
        f"Volatilidad normal ({unidad_ret})": round(sigma_lp, 3),
        "Persistencia (α+β)": round(persistencia, 3),
        "Vida media choque": f"{vida_media:.1f} {u_tiempo}",
        "α (impacto)": round(alpha, 3),
        "β (inercia)": round(beta, 3),
        "ARCH-LM antes (p)": round(float(p_antes), 4),
        "ARCH-LM residuos (p)": round(float(p_desp), 4),
    }
    datos = {
        "fechas": [str(pd.Timestamp(r.index[i]).date()) for i in idx_sub],
        "retornos": [round(float(r_arr[i]), 4) for i in idx_sub],
        "sigma": [round(float(sigma[i]), 4) for i in idx_sub],
        "unidad": unidad_ret,
        "omega": round(omega, 6),
        "alpha": round(alpha, 4),
        "beta": round(beta, 4),
        "persistencia": round(persistencia, 4),
        "sigma_largo_plazo": round(sigma_lp, 4),
        "vida_media": round(vida_media, 2),
        "fechas_pronostico": [str(pd.Timestamp(d).date()) for d in fechas_fc],
        "pronostico_30": [round(float(v), 4) for v in sigma_fc],
        "arch_lm_antes": {"lm": round(float(lm_antes), 3), "p": round(float(p_antes), 5)},
        "arch_lm_despues": {"lm": round(float(lm_desp), 3), "p": round(float(p_desp), 5)},
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
