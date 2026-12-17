"""DS-07 · Supervivencia (Kaplan-Meier) sobre rachas de caída."""
from __future__ import annotations

import math

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from statsmodels.duration.survfunc import SurvfuncRight

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-07", "Supervivencia"
ORIGEN = "statsmodels.duration.survfunc.SurvfuncRight"
PREGUNTA = "¿Cuánto dura una racha de caída antes de que la serie vuelva a subir?"


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def _extraer_rachas(cae: np.ndarray) -> tuple[np.ndarray, np.ndarray, list[tuple[int, int]]]:
    """Duración, indicador de evento (1=recupera, 0=censurada) y tramos [ini, fin] de cada racha de caída."""
    duraciones, eventos, tramos = [], [], []
    n = len(cae)
    i = 0
    while i < n:
        if not cae[i]:
            i += 1
            continue
        j = i
        while j < n and cae[j]:
            j += 1
        duraciones.append(j - i)
        eventos.append(0 if j == n else 1)  # última racha en curso entra censurada por la derecha
        tramos.append((i, j - 1))
        i = j
    return np.asarray(duraciones, dtype=float), np.asarray(eventos, dtype=int), tramos


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    ret = ds.retornos()
    cae = ret.to_numpy(dtype=float) < 0.0
    unidad_t = {"D": "días", "MS": "meses", "QS": "trimestres"}.get(ds.frecuencia, "períodos")
    unidad_s = {"D": "día", "MS": "mes", "QS": "trimestre"}.get(ds.frecuencia, "período")

    duraciones, eventos, tramos = _extraer_rachas(cae)
    n_rachas = len(duraciones)
    if n_rachas < 15:
        raise NoAplica(
            f"Solo hay {n_rachas} rachas de caída (mínimo 15) en {len(ret)} variaciones de '{ds.nombre}'."
        )

    p_caida = float(cae.mean())
    if not (0.0 < p_caida < 1.0):
        raise NoAplica(f"Proporción de caídas degenerada (p = {p_caida:.3f}): no hay rachas comparables.")

    sf = SurvfuncRight(duraciones, eventos)
    tiempos = np.asarray(sf.surv_times, dtype=float)
    prob = np.asarray(sf.surv_prob, dtype=float)
    se = np.nan_to_num(np.asarray(sf.surv_prob_se, dtype=float))  # con 0 sobrevivientes el error es indefinido

    if len(tiempos) < 2 or not (np.all(np.isfinite(prob)) and np.all(np.isfinite(se))):
        raise Falla(
            f"Curva Kaplan-Meier degenerada ({len(tiempos)} tiempos de evento en {n_rachas} rachas): "
            "casi todas las caídas duran exactamente lo mismo."
        )

    mediana_km = float(sf.quantile(0.5))
    if not math.isfinite(mediana_km):
        raise Falla(f"La supervivencia no cruza 50% (mínimo S(t) = {prob.min():.2f}): no hay mediana estimable.")

    # Media restringida de duración entera T >= 1: E[T] = 1 + sum_{k=1}^{t_max} S(k)
    t_max = int(np.max(duraciones))
    grilla = np.arange(0, t_max + 1, dtype=float)
    s_km_grilla = np.ones_like(grilla)
    lo_grilla = np.ones_like(grilla)
    hi_grilla = np.ones_like(grilla)
    lo_ev = np.clip(prob - 1.96 * se, 0.0, 1.0)
    hi_ev = np.clip(prob + 1.96 * se, 0.0, 1.0)
    for k in range(1, t_max + 1):
        mask = tiempos <= k
        if np.any(mask):
            idx_u = int(np.flatnonzero(mask)[-1])
            s_km_grilla[k] = float(prob[idx_u])
            lo_grilla[k] = float(lo_ev[idx_u])
            hi_grilla[k] = float(hi_ev[idx_u])
    media_km = float(1.0 + np.sum(s_km_grilla[1:]))

    # Curva geométrica de rachas independientes al azar: P(T > t) = p^t
    s_geom_grilla = p_caida ** grilla
    s_geom_ev = p_caida ** tiempos
    media_geom = 1.0 / (1.0 - p_caida)
    brecha_max = float(np.max(np.abs(prob - s_geom_ev)))
    censurada = bool(eventos[-1] == 0)

    # Curva escalonada desde t=0
    t_plot = np.concatenate([[0.0], tiempos])
    s_plot = np.concatenate([[1.0], prob])
    lo_plot = np.concatenate([[1.0], lo_ev])
    hi_plot = np.concatenate([[1.0], hi_ev])

    ratio = media_km / media_geom
    if ratio > 1.15:
        comp = "duran más que"
    elif ratio < 0.85:
        comp = "terminan antes que"
    else:
        comp = "duran casi lo mismo que"

    titular = (
        f"Las rachas de caída duran {media_km:.1f} {unidad_t} en promedio (mediana {mediana_km:.0f}) "
        f"y {comp} el azar ({media_geom:.1f} {unidad_t})."
    )

    avisos = [
        "El evento (fin de una racha de caídas) es una definición del banco sobre retornos, no una variable nativa de la serie."
    ]
    if censurada:
        avisos.append(
            f"La última racha ({int(duraciones[-1])} {unidad_t}) seguía abierta al cierre y entró censurada por la derecha."
        )

    # Figura: serie con peor racha (fechas reales) + curva KM vs geométrica
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.2, 4.1))
    s = ds.serie
    ax1.plot(s.index, s.to_numpy(dtype=float), color=SERIES[1], lw=1.3, label=ds.nombre)
    idx_peor = int(np.argmax(duraciones))
    ini_r, fin_r = tramos[idx_peor]
    f_ini, f_fin = ret.index[ini_r], ret.index[fin_r]
    ax1.axvspan(f_ini, f_fin, color=SERIES[3], alpha=0.25, label=f"Peor racha ({int(duraciones[idx_peor])} {unidad_t})")
    loc = mdates.AutoDateLocator(minticks=4, maxticks=6)
    ax1.xaxis.set_major_locator(loc)
    ax1.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(f"{n_rachas} rachas de caída; la más larga duró {int(duraciones[idx_peor])} {unidad_t}")
    ax1.legend(loc="best")

    ax2.step(t_plot, s_plot, where="post", color=SERIES[0], lw=2.0, label="Kaplan-Meier (datos)")
    ax2.fill_between(t_plot, lo_plot, hi_plot, step="post", color=SERIES[0], alpha=0.2, label="IC 95%")
    ax2.step(grilla, s_geom_grilla, where="post", color=SERIES[3], ls="--", lw=1.6, label=f"Azar geométrico (p={p_caida:.2f})")
    ax2.axhline(0.5, color=SUAVE, ls=":", lw=0.9)
    ax2.set_xlim(0, max(t_max, 2))
    ax2.set_ylim(-0.03, 1.05)
    ax2.set_xlabel(f"Duración de la racha ({unidad_t})")
    ax2.set_ylabel("Probabilidad de seguir cayendo")
    ax2.set_title(f"Mediana de {mediana_km:.0f} {unidad_s if mediana_km == 1 else unidad_t} · brecha máx. {100*brecha_max:.0f} pp")
    ax2.legend(loc="upper right")

    metricas = {
        "Rachas analizadas": int(n_rachas),
        "Última racha censurada": "sí" if censurada else "no",
        f"Mediana KM ({unidad_t})": round(mediana_km, 2),
        f"Duración media KM ({unidad_t})": round(media_km, 2),
        f"Media azar geométrico ({unidad_t})": round(media_geom, 2),
        "Proporción de caídas (%)": round(100.0 * p_caida, 1),
        "Brecha máxima vs azar (pp)": round(100.0 * brecha_max, 1),
    }
    datos = {
        "tiempos": _sub(grilla.tolist()),
        "supervivencia_km": _sub(np.round(s_km_grilla, 4).tolist()),
        "supervivencia_azar": _sub(np.round(s_geom_grilla, 4).tolist()),
        "ic95_inf": _sub(np.round(lo_grilla, 4).tolist()),
        "ic95_sup": _sub(np.round(hi_grilla, 4).tolist()),
        "duraciones": _sub(duraciones.astype(int).tolist()),
        "p_caida": round(p_caida, 4),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
