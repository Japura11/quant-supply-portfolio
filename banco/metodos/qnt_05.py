"""QNT-05 · HAR-RV: pronóstico de volatilidad diaria con horizontes día, semana y mes."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import statsmodels.api as sm
from statsmodels.stats.diagnostic import acorr_ljungbox

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO, NoAporta

ID, NOMBRE = "QNT-05", "HAR-RV"
ORIGEN = "notebook 05_HAR_RV/1_Finance_Concept_HAR_RV"
PREGUNTA = "¿Anticipa la volatilidad diaria, semanal y mensual el riesgo de mañana mejor que una media móvil?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _qlike(y_real: np.ndarray, y_hat: np.ndarray) -> float:
    # Pérdida QLIKE de Patton: estrictamente consistente para la media condicional y finita incluso si y_real = 0.
    yh = np.maximum(y_hat, 1e-4)
    return float(np.mean(y_real / yh + np.log(yh)))


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    if ds.frecuencia != "D":
        raise NoAplica(
            f"Frecuencia {ds.frecuencia}: HAR-RV exige datos diarios para construir ventanas de 1, 5 y 22 días."
        )
    if len(ds.serie) < 500:
        raise NoAplica(f"{len(ds.serie)} datos diarios, requiere al menos 500 para estimar y validar HAR-RV.")

    r = ds.retornos()
    # Corrección sobre el notebook: en vez de simular RV explosivo y usar log-RV sin ajuste de Jensen,
    # se usa |retorno diario| en % (robusto a saltos aislados) y se compara OOS contra la media móvil de 22 días.
    rv = r.abs()
    lb = acorr_ljungbox(rv, lags=[10], return_df=True)
    p_lb = float(lb["lb_pvalue"].iloc[0])
    if p_lb >= 0.05:
        raise NoAplica(
            f"Sin persistencia de volatilidad diaria (Ljung-Box en |r| rezago 10: p = {p_lb:.3f} >= 0.05)."
        )

    df = pd.DataFrame({
        "y": rv.shift(-1),
        "d": rv,
        "w": rv.rolling(5).mean(),
        "m": rv.rolling(22).mean(),
    }).dropna()

    corte = int(0.7 * len(df))
    if len(df) - corte < 60:
        raise NoAplica(f"Solo {len(df) - corte} días fuera de muestra; requiere al menos 60.")

    tr = df.iloc[:corte]
    te = df.iloc[corte:]

    X_tr = sm.add_constant(tr[["d", "w", "m"]], has_constant="add")
    X_te = sm.add_constant(te[["d", "w", "m"]], has_constant="add")

    # Errores estándar HAC (Newey-West) por el traslape semanal/mensual.
    modelo = sm.OLS(tr["y"], X_tr).fit(cov_type="HAC", cov_kwds={"maxlags": 5})
    params = modelo.params
    if not np.all(np.isfinite(params.to_numpy(dtype=float))):
        raise Falla("La regresión HAR produjo coeficientes no finitos.")

    p_f = float(np.asarray(modelo.f_pvalue).item())
    if not np.isfinite(p_f) or p_f >= 0.05:
        raise Falla(f"Regresión HAR no significativa en entrenamiento (prueba F: p = {p_f:.4f} >= 0.05).")

    bd, bw, bm = float(params["d"]), float(params["w"]), float(params["m"])
    persistencia = bd + bw + bm
    if not (0.0 < persistencia < 1.05):
        raise Falla(f"Persistencia HAR fuera de rango estable (βd + βw + βm = {persistencia:.3f}).")

    y_te = te["y"].to_numpy(dtype=float)
    pred_har_raw = modelo.predict(X_te).to_numpy(dtype=float)
    n_clip = int(np.sum(pred_har_raw <= 1e-4))
    pred_har = np.maximum(pred_har_raw, 1e-4)
    pred_ma22 = np.maximum(te["m"].to_numpy(dtype=float), 1e-4)

    mse_har = float(np.mean((y_te - pred_har) ** 2))
    mse_ma22 = float(np.mean((y_te - pred_ma22) ** 2))
    qlike_har = _qlike(y_te, pred_har)
    qlike_ma22 = _qlike(y_te, pred_ma22)

    mejora_mse = (1.0 - mse_har / mse_ma22) * 100.0 if mse_ma22 > 0 else 0.0
    diff_qlike = qlike_ma22 - qlike_har  # > 0 favorece a HAR

    if mse_har >= mse_ma22:
        raise NoAporta(
            f"HAR-RV no mejora a la media móvil de 22 días fuera de muestra: "
            f"MSE HAR = {mse_har:.4f} vs MA(22) = {mse_ma22:.4f} ({mejora_mse:+.1f}%); "
            f"QLIKE HAR = {qlike_har:.4f} vs MA(22) = {qlike_ma22:.4f}."
        )

    bse = modelo.bse
    etiquetas_b = ["Día (1d)", "Semana (5d)", "Mes (22d)"]
    vals_b = [bd, bw, bm]
    err_b = [1.96 * float(bse["d"]), 1.96 * float(bse["w"]), 1.96 * float(bse["m"])]
    unidad_vol = "puntos porcentuales" if ds.tipo == "tasa" else "% diario"

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.4), gridspec_kw={"height_ratios": [1.5, 1.0]})
    ax1.plot(te.index, y_te, color=SUAVE, lw=0.8, alpha=0.45, label="Volatilidad observada |r|")
    ax1.plot(te.index, pred_har, color=SERIES[0], lw=1.7, label=f"HAR-RV (MSE {mse_har:.3f})")
    ax1.plot(te.index, pred_ma22, color=SERIES[2], lw=1.2, ls="--", label=f"Media móvil 22d (MSE {mse_ma22:.3f})")
    ax1.set_ylabel(f"Volatilidad |r| ({unidad_vol})")
    ax1.set_title(
        f"{ds.nombre}: HAR-RV reduce el error OOS en {mejora_mse:.1f}% frente a la media móvil de 22 días"
    )
    ax1.legend(loc="upper right", ncol=2)
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    pos_x = np.arange(3)
    ax2.bar(pos_x, vals_b, yerr=err_b, color=[SERIES[0], SERIES[1], SERIES[2]], width=0.52,
            capsize=4, error_kw={"ecolor": TEXTO, "lw": 1.1})
    ax2.axhline(0.0, color=BORDE, lw=0.9)
    ax2.set_xticks(pos_x)
    ax2.set_xticklabels(etiquetas_b)
    ax2.set_ylabel("Coeficiente β (IC 95% HAC)")

    avisos = [
        "Volatilidad realizada diaria aproximada por |retorno diario| al no contar con datos intradía.",
    ]
    if diff_qlike <= 0.0:
        avisos.append(
            f"HAR-RV gana en MSE ({mejora_mse:+.1f}%), pero no en QLIKE ({qlike_har:.4f} vs {qlike_ma22:.4f})."
        )
    if n_clip > 0:
        avisos.append(f"Se acotaron {n_clip} pronósticos HAR no positivos al piso 0.0001 para QLIKE.")

    dom_idx = int(np.argmax(np.abs(vals_b)))
    hor_dom = ["diario", "semanal", "mensual"][dom_idx]
    titular = (
        f"HAR-RV reduce el error de volatilidad en {mejora_mse:.1f}% vs media móvil de 22 días "
        f"(MSE {mse_har:.3f} vs {mse_ma22:.3f}; pesa más el componente {hor_dom})."
    )
    return {
        "titular": titular,
        "metricas": {
            "MSE HAR-RV (OOS)": round(mse_har, 4),
            "MSE media móvil 22d (OOS)": round(mse_ma22, 4),
            "Mejora MSE vs MA22 (%)": round(mejora_mse, 1),
            "QLIKE HAR-RV (OOS)": round(qlike_har, 4),
            "QLIKE MA22 (OOS)": round(qlike_ma22, 4),
            "β diario / semanal / mensual": f"{bd:.2f} / {bw:.2f} / {bm:.2f}",
            "Persistencia (Σβ)": round(persistencia, 3),
            "R² en entrenamiento": round(float(modelo.rsquared), 3),
        },
        "figura": fig,
        "datos": {
            "fechas_oos": _sub(te.index),
            "rv_observada": _sub(y_te),
            "pred_har": _sub(pred_har),
            "pred_ma22": _sub(pred_ma22),
            "betas": {"dia": round(bd, 4), "semana": round(bw, 4), "mes": round(bm, 4)},
            "mse_har": round(mse_har, 6),
            "mse_ma22": round(mse_ma22, 6),
            "qlike_har": round(qlike_har, 6),
            "qlike_ma22": round(qlike_ma22, 6),
        },
        "avisos": avisos,
    }
