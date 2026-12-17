"""FND-04 · Mínimos cuadrados ordinarios (tendencia lineal con errores HAC)."""
from __future__ import annotations

import math

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import statsmodels.api as sm
from statsmodels.stats.stattools import durbin_watson, jarque_bera

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "FND-04", "Gauss · mínimos cuadrados"
ORIGEN = "statsmodels.api.OLS (cov_type='HAC')"
PREGUNTA = "¿Tiene la serie una tendencia sostenida al año más allá del ruido y la estacionalidad?"


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    y = ds.serie.to_numpy(dtype=float)
    fechas = ds.serie.index
    n = len(y)
    if n < 12:
        raise NoAplica(f"Solo hay {n} datos (mínimo 12) para ajustar tendencia con errores HAC.")

    t_anios = (fechas - fechas[0]).days.to_numpy(dtype=float) / 365.25
    if t_anios[-1] <= 0.0:
        raise NoAplica("El rango temporal de la serie es nulo: no se puede estimar pendiente anual.")

    usar_log = (ds.tipo != "tasa") and bool(np.all(y > 0.0))
    y_mod = np.log(y) if usar_log else y

    x_mat = sm.add_constant(t_anios)
    maxlags = max(1, int(np.floor(4.0 * (n / 100.0) ** (2.0 / 9.0))))
    res = sm.OLS(y_mod, x_mat).fit(cov_type="HAC", cov_kwds={"maxlags": maxlags})

    if not np.all(np.isfinite(res.params)) or not np.all(np.isfinite(res.bse)):
        raise Falla("OLS con errores HAC produjo parámetros o errores estándar no finitos.")

    beta1 = float(res.params[1])
    t_hac = float(res.tvalues[1])
    p_hac = float(res.pvalues[1])
    r2 = float(res.rsquared)
    residuos = np.asarray(res.resid, dtype=float)
    ajustado_mod = np.asarray(res.fittedvalues, dtype=float)

    crec_anual = 100.0 * (math.exp(beta1) - 1.0) if usar_log else beta1
    pend_txt = f"{crec_anual:+.2f}% anual" if usar_log else f"{beta1:+.2f} {ds.unidad}/año"

    if not math.isfinite(p_hac) or p_hac >= 0.05:
        raise NoAplica(
            f"Sin tendencia lineal significativa con errores HAC (pendiente {pend_txt}, "
            f"t = {t_hac:.2f}, p = {p_hac:.3f}): no hay tendencia que modelar con OLS."
        )

    dw = float(durbin_watson(residuos))
    _, jb_p, _, _ = [float(v) for v in jarque_bera(residuos)]

    avisos = []
    if dw < 1.5 or dw > 2.5:
        avisos.append(
            f"Residuos autocorrelacionados (Durbin-Watson = {dw:.2f}): "
            f"los errores estándar clásicos subestiman la incertidumbre; se usa inferencia HAC (maxlags = {maxlags})."
        )
    if jb_p < 0.05:
        avisos.append(
            f"Residuos no normales (Jarque-Bera p = {jb_p:.4f}): la dispersión alrededor de la recta tiene colas pesadas."
        )

    # Banda de confianza 95% de la tendencia usando matriz de covarianza HAC
    cov = np.asarray(res.cov_params(), dtype=float)
    var_linea = np.maximum(0.0, np.einsum("ij,jk,ik->i", x_mat, cov, x_mat))
    se_linea = np.sqrt(var_linea)
    if usar_log:
        tend = np.exp(ajustado_mod)
        banda_inf = np.exp(ajustado_mod - 1.96 * se_linea)
        banda_sup = np.exp(ajustado_mod + 1.96 * se_linea)
        res_plot = 100.0 * residuos
        unidad_res = "Desvío log (%)"
    else:
        tend = ajustado_mod
        banda_inf = ajustado_mod - 1.96 * se_linea
        banda_sup = ajustado_mod + 1.96 * se_linea
        res_plot = residuos
        unidad_res = f"Residuo ({ds.unidad})"

    verbo = "Crece" if crec_anual >= 0 else "Cae"
    if usar_log:
        titular = f"{verbo} a razón de {abs(crec_anual):.1f}% anual (p HAC = {p_hac:.4f}, R² = {r2:.2f})."
    else:
        titular = f"{verbo} {abs(beta1):.2f} {ds.unidad} por año (p HAC = {p_hac:.4f}, R² = {r2:.2f})."

    # Figura: serie + recta/curva de tendencia con banda HAC + residuos (fechas reales)
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9.6, 5.0), sharex=True)
    ax1.plot(fechas, y, color=SUAVE, lw=1.1, label="Observado")
    ax1.fill_between(fechas, banda_inf, banda_sup, color=SERIES[0], alpha=0.2, label="IC 95% HAC")
    ax1.plot(fechas, tend, color=SERIES[0], lw=2.2, label=f"Tendencia ({pend_txt})")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(f"{titular[:-1]} · DW = {dw:.2f}")
    ax1.legend(loc="best")

    ax2.plot(fechas, res_plot, color=SERIES[2], lw=1.0)
    ax2.axhline(0.0, color=BORDE, lw=0.8)
    loc = mdates.AutoDateLocator(minticks=5, maxticks=7)
    ax2.xaxis.set_major_locator(loc)
    ax2.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax2.set_ylabel(unidad_res)
    ax2.set_title(f"Residuos en el tiempo · Durbin-Watson = {dw:.2f} · Jarque-Bera p = {jb_p:.4f}")

    fechas_str = [d.strftime("%Y-%m-%d") for d in fechas]
    clave_pend = "Tendencia anual (%)" if usar_log else f"Tendencia ({ds.unidad}/año)"
    metricas = {
        clave_pend: round(crec_anual if usar_log else beta1, 2),
        "p-valor HAC": round(p_hac, 4),
        "Estadístico t HAC": round(t_hac, 2),
        "R²": round(r2, 3),
        "Durbin-Watson": round(dw, 2),
        "Jarque-Bera (p)": round(jb_p, 4),
        "Escala": "log-lineal" if usar_log else "lineal",
    }
    datos = {
        "fechas": _sub(fechas_str),
        "observado": _sub(np.round(y, 4).tolist()),
        "tendencia": _sub(np.round(tend, 4).tolist()),
        "banda_inf": _sub(np.round(banda_inf, 4).tolist()),
        "banda_sup": _sub(np.round(banda_sup, 4).tolist()),
        "residuos": _sub(np.round(res_plot, 4).tolist()),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
