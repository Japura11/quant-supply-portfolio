"""FND-01 · Actualización bayesiana Beta-Binomial de la probabilidad de subida."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from scipy import stats

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "FND-01", "Bayes · actualización"
ORIGEN = "scipy.stats.beta / betabinom"
PREGUNTA = "¿Con qué probabilidad sube la serie de un período al siguiente y se mantiene estable?"


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    ret = ds.retornos()
    n = len(ret)
    if n < 20:
        raise NoAplica(f"Solo hay {n} variaciones (mínimo 20) para actualizar y verificar calibración fuera de muestra.")

    sube = (ret.to_numpy(dtype=float) > 0.0).astype(int)
    fechas = ret.index

    # Actualización secuencial exacta desde prior uniforme Beta(1, 1)
    cum_s = np.cumsum(sube, dtype=float)
    pasos = np.arange(1, n + 1, dtype=float)
    alphas = 1.0 + cum_s
    betas = 1.0 + (pasos - cum_s)
    p_post = alphas / (alphas + betas)
    ci_lo = stats.beta.ppf(0.025, alphas, betas)
    ci_hi = stats.beta.ppf(0.975, alphas, betas)

    # Predicción 1 paso adelante estrictamente fuera de muestra (antes de ver cada dato)
    a_prev = np.concatenate([[1.0], alphas[:-1]])
    b_prev = np.concatenate([[1.0], betas[:-1]])
    p_pred = a_prev / (a_prev + b_prev)

    # Chequeo 1: la incertidumbre debe haberse estrechado respecto al prior Beta(1,1) (ancho = 0.95)
    ancho_final = float(ci_hi[-1] - ci_lo[-1])
    if ancho_final >= 0.475:
        raise Falla(
            f"El intervalo creíble 95% apenas se estrechó (ancho final {100*ancho_final:.1f} pp vs 95.0 pp del prior)."
        )

    # Chequeo 2: calibración fuera de muestra (1ra mitad predice distribución Beta-Binomial de la 2da mitad)
    mid = n // 2
    a1, b1 = float(alphas[mid - 1]), float(betas[mid - 1])
    p1 = a1 / (a1 + b1)
    n2 = n - mid
    k2 = int(np.sum(sube[mid:]))
    p2 = k2 / n2
    pred_lo = float(stats.betabinom.ppf(0.025, n2, a1, b1)) / n2
    pred_hi = float(stats.betabinom.ppf(0.975, n2, a1, b1)) / n2
    brier_oos = float(np.mean((sube[mid:] - p_pred[mid:]) ** 2))

    if not (pred_lo <= p2 <= pred_hi):
        raise Falla(
            f"Mala calibración fuera de muestra: la primera mitad predijo {100*p1:.1f}% de subidas "
            f"(IC predictivo 95%: {100*pred_lo:.1f}%–{100*pred_hi:.1f}%), pero la segunda mitad subió {100*p2:.1f}%."
        )

    p_final = float(p_post[-1])
    lo_final = float(ci_lo[-1])
    hi_final = float(ci_hi[-1])

    titular = (
        f"La probabilidad de subida converge a {100*p_final:.1f}% (IC 95%: {100*lo_final:.1f}%–{100*hi_final:.1f}%), "
        f"calibrada en la segunda mitad ({100*p2:.1f}%)."
    )

    # Figura: trayectoria de la creencia posterior y banda creíble 95% con fechas reales
    fig, ax = plt.subplots(figsize=(9.5, 4.1))
    ax.fill_between(fechas, 100.0 * ci_lo, 100.0 * ci_hi, color=SERIES[0], alpha=0.22, label="IC creíble 95%")
    ax.plot(fechas, 100.0 * p_post, color=SERIES[0], lw=2.0, label="Media posterior Beta")
    ax.axhline(50.0, color=SUAVE, ls=":", lw=0.9, label="50% (sin sesgo)")
    ax.axvline(fechas[mid], color=BORDE, ls="--", lw=1.1)
    ax.plot(
        [fechas[mid], fechas[-1]], [100.0 * p2, 100.0 * p2],
        color=SERIES[4], ls="--", lw=1.9, label=f"Observado 2da mitad ({100*p2:.1f}%)",
    )
    loc = mdates.AutoDateLocator(minticks=5, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax.set_ylim(0.0, 100.0)
    ax.set_ylabel("Probabilidad de subida (%)")
    ax.set_title(f"Probabilidad de subida en {100*p_final:.1f}% (±{50*(hi_final-lo_final):.1f} pp) · calibrada fuera de muestra")
    ax.legend(loc="best", ncol=2)

    fechas_str = [d.strftime("%Y-%m-%d") for d in fechas]
    metricas = {
        "Prob. de subida final (%)": round(100.0 * p_final, 1),
        "IC 95% inferior (%)": round(100.0 * lo_final, 1),
        "IC 95% superior (%)": round(100.0 * hi_final, 1),
        "Predicho 1ra mitad (%)": round(100.0 * p1, 1),
        "Observado 2da mitad (%)": round(100.0 * p2, 1),
        "Brier fuera de muestra": round(brier_oos, 4),
    }
    datos = {
        "fechas": _sub(fechas_str),
        "media_posterior_pct": _sub(np.round(100.0 * p_post, 2).tolist()),
        "ic95_inf_pct": _sub(np.round(100.0 * ci_lo, 2).tolist()),
        "ic95_sup_pct": _sub(np.round(100.0 * ci_hi, 2).tolist()),
        "pred_1ra_mitad_pct": round(100.0 * p1, 2),
        "obs_2da_mitad_pct": round(100.0 * p2, 2),
        "ic_pred95_2da_pct": [round(100.0 * pred_lo, 2), round(100.0 * pred_hi, 2)],
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": []}
