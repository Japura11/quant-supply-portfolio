"""FND-02 · Filtro de Kalman (nivel local + estacional si hay ciclo)."""
from __future__ import annotations

import math

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.seasonal import STL
from statsmodels.tsa.statespace.structural import UnobservedComponents

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE, NoAporta

ID, NOMBRE = "FND-02", "Kalman · señal y ruido"
ORIGEN = "statsmodels.tsa.statespace.structural.UnobservedComponents"
PREGUNTA = "¿Qué parte de la serie es nivel real de fondo y qué parte es ruido pasajero?"


REMEDIO = ("modelo más completo: logaritmo, tendencia con pendiente, estación del año y ajuste de los meses extremos (más de 4 "
           "desviaciones)")


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def _fuerza_estacional(y_std: np.ndarray, periodo: int) -> float:
    stl = STL(y_std, period=periodo, robust=True).fit()
    var_r = float(np.var(stl.resid))
    var_sr = float(np.var(stl.seasonal + stl.resid))
    if var_sr <= 1e-12:
        return 0.0
    return max(0.0, 1.0 - var_r / var_sr)


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    y_raw = ds.serie.to_numpy(dtype=float)
    n = len(y_raw)
    if n < 30:
        raise NoAplica(f"{n} datos, pide mínimo 30 para estimar un filtro de Kalman.")

    usa_log = corregido and bool((y_raw > 0).all())
    y_mod = np.log(y_raw) if usa_log else y_raw
    a_nivel = np.exp if usa_log else (lambda v: v)
    mu_y = float(np.mean(y_mod))
    sd_y = float(np.std(y_mod, ddof=1))
    if sd_y <= 1e-12:
        raise NoAplica("La serie es constante (desviación = 0): no hay señal ni ruido que separar.")

    # Estimación siempre en escala estandarizada para buen condicionamiento numérico
    y_std = (y_mod - mu_y) / sd_y

    # Incluir componente estacional solo si el ciclo es calendario (mensual/trimestral) y supera Fs >= 0.30
    fs = 0.0
    usar_estacional = False
    if ds.periodo in (4, 12) and n >= 3 * ds.periodo:
        fs = _fuerza_estacional(y_std, ds.periodo)
        usar_estacional = corregido or fs >= 0.30

    opciones = dict(level="local linear trend" if corregido else "local level", seasonal=ds.periodo if usar_estacional else None)
    mod = UnobservedComponents(y_std, **opciones)
    extremos: list[int] = []
    if corregido:
        previo = mod.fit(disp=False, maxiter=300)
        e_prev = np.asarray(previo.standardized_forecasts_error[0], dtype=float)
        e_prev[: int(getattr(previo, "loglikelihood_burn", 1)) + 1] = 0.0
        extremos = sorted(np.argsort(-np.abs(np.nan_to_num(e_prev)))[:6].tolist())
        extremos = [i for i in extremos if abs(e_prev[i]) > 4.0]
        if extremos:
            mod = UnobservedComponents(y_std, exog=np.eye(n)[:, extremos], **opciones)
    p0 = np.asarray(mod.start_params, dtype=float)
    res = mod.fit(start_params=p0, disp=False, maxiter=200)
    convergio = bool((res.mle_retvals or {}).get("converged", False))
    if not convergio:
        res = mod.fit(start_params=p0, method="powell", disp=False, maxiter=500)
        convergio = bool((res.mle_retvals or {}).get("converged", False))

    if not convergio:
        raise Falla("El optimizador de máxima verosimilitud del filtro de Kalman no convergió.")

    params = np.asarray(res.params, dtype=float)
    if not np.all(np.isfinite(params)):
        raise Falla("El filtro de Kalman devolvió varianzas no finitas.")
    if float(np.max(np.abs(params - p0))) < 1e-6:
        raise Falla("El optimizador no movió las varianzas desde el punto de partida.")

    p_map = dict(zip(mod.param_names, params))
    var_ruido = float(p_map.get("sigma2.irregular", 0.0))
    var_nivel = float(p_map.get("sigma2.level", 0.0)) + float(p_map.get("sigma2.trend", 0.0))
    var_est = float(p_map.get("sigma2.seasonal", 0.0))
    var_tot = var_ruido + var_nivel + var_est
    frac_ruido = var_ruido / var_tot if var_tot > 0 else 0.0
    frac_nivel = var_nivel / var_tot if var_tot > 0 else 0.0

    # Chequeo de varianzas no degeneradas
    if corregido and (frac_ruido < 0.01 or var_ruido < 1e-5):
        raise NoAporta(f"La serie no trae ruido que limpiar ({100*frac_ruido:.2f}% del total): el mejor estimado del nivel es el propio dato.")
    if frac_ruido < 0.01 or var_ruido < 1e-5:
        raise Falla(
            f"Varianza del ruido degenerada (σ²_ruido = {var_ruido:.2e}, {100*frac_ruido:.2f}% del total): "
            "el filtro copia la serie observada y no limpia nada."
        )
    if frac_nivel < 0.01 or var_nivel < 1e-5:
        raise Falla(
            f"Varianza del nivel degenerada (σ²_nivel = {var_nivel:.2e}, {100*frac_nivel:.2f}% del total): "
            "el estado latente quedó congelado."
        )

    # Chequeo de residuos estandarizados 1 paso adelante (tras quemar inicialización difusa)
    burn = int(getattr(res, "loglikelihood_burn", 1))
    res_std = np.asarray(res.standardized_forecasts_error[0, burn:], dtype=float)
    res_std = res_std[np.isfinite(res_std)]
    if len(res_std) < 10:
        raise Falla(f"Solo quedaron {len(res_std)} residuos finitos tras la inicialización difusa.")
    lags_lb = min(10, max(1, len(res_std) // 5))
    lb_p = float(acorr_ljungbox(res_std, lags=[lags_lb], return_df=True)["lb_pvalue"].iloc[0])
    if not math.isfinite(lb_p) or lb_p < 0.05:
        raise Falla(
            f"Los residuos del filtro mantienen autocorrelación (Ljung-Box p = {lb_p:.4f} en {lags_lb} rezagos): "
            f"el modelo {'con pendiente y estación' if corregido else 'de nivel local'} dejó señal sin explicar."
        )

    # Ganancia de Kalman en estado estacionario para nivel local (q = Q/R)
    q_ratio = var_nivel / var_ruido
    k_est = (-q_ratio + math.sqrt(q_ratio * q_ratio + 4.0 * q_ratio)) / 2.0

    pulsos = np.zeros(n)
    if corregido:   # con pendiente no hay fórmula corta: la ganancia sale del propio filtro, ya estable
        k_est = float(res.filter_results.kalman_gain[0, 0, -1])
        for i in extremos:
            pulsos[i] = float(p_map[mod.param_names[-len(extremos) + extremos.index(i)]])
    nivel_suav = a_nivel(np.asarray(res.level.smoothed, dtype=float) * sd_y + mu_y)
    if usar_estacional:
        ajustado = a_nivel((np.asarray(res.level.smoothed, dtype=float) + np.asarray(res.seasonal.smoothed, dtype=float) + pulsos) * sd_y + mu_y)
    else:
        ajustado = a_nivel(np.log(nivel_suav) + pulsos * sd_y) if usa_log else nivel_suav + pulsos * sd_y
    ruido = y_raw - ajustado
    desv_ruido = float(np.std(ruido, ddof=1))

    titular = (
        f"El ruido explica {100*frac_ruido:.0f}% de la varianza de innovación (ganancia K = {k_est:.2f}); "
        f"el nivel suavizado separa la señal limpia."
    )

    fechas = ds.serie.index
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9.6, 5.0), sharex=True)
    ax1.plot(fechas, y_raw, color=SUAVE, lw=1.0, alpha=0.7, label="Observado")
    ax1.plot(fechas, nivel_suav, color=SERIES[0], lw=2.1, label="Nivel latente (sin ruido ni estación)" if usar_estacional else "Nivel latente (Kalman)")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(f"Señal separada con ganancia K = {k_est:.2f} ({100*frac_ruido:.0f}% ruido · Ljung-Box p = {lb_p:.2f})")
    ax1.legend(loc="best")

    ax2.plot(fechas, ruido, color=SERIES[2], lw=1.0)
    ax2.axhline(0.0, color=BORDE, lw=0.8)
    loc = mdates.AutoDateLocator(minticks=5, maxticks=7)
    ax2.xaxis.set_major_locator(loc)
    ax2.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax2.set_ylabel(f"Ruido ({ds.unidad})")
    ax2.set_title(f"Componente irregular extraído (desv. = {desv_ruido:.2f} {ds.unidad})")

    fechas_str = [d.strftime("%Y-%m-%d") for d in fechas]
    metricas = {
        "Proporción de ruido (%)": round(100.0 * frac_ruido, 1),
        "Ganancia de Kalman (K)": round(k_est, 3),
        "Relación señal/ruido (Q/R)": round(q_ratio, 3),
        "Estacionalidad incluida": f"sí (ciclo {ds.periodo})" if usar_estacional else "no",
        "Ljung-Box residuos (p)": round(lb_p, 4),
        f"Desv. del ruido ({ds.unidad})": round(desv_ruido, 3),
    }
    datos = {
        "fechas": _sub(fechas_str),
        "observado": _sub(np.round(y_raw, 4).tolist()),
        "nivel_kalman": _sub(np.round(nivel_suav, 4).tolist()),
        "ruido": _sub(np.round(ruido, 4).tolist()),
        "ganancia_k": round(k_est, 4),
        "fraccion_ruido": round(frac_ruido, 4),
    }
    avisos = []
    if extremos:
        avisos.append("Fechas extremas ajustadas aparte: " + ", ".join(f"{fechas[i]:%Y-%m}" for i in extremos) + ".")
    if usar_estacional:
        avisos.append(f"Se incluyó componente estacional de período {ds.periodo} (fuerza STL = {fs:.2f}).")
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
