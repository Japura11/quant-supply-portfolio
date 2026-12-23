"""DS-02 · Cambio de régimen con PELT (costo gaussiano de media y varianza)."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

from nucleo import BORDE, Dataset, FONDO, Falla, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "DS-02", "Cambio de régimen · PELT"
ORIGEN = "notebook 02_DS02_Changepoint_Detection/1_Finance_Concept"
PREGUNTA = "¿Cuándo cambió de verdad el comportamiento de la serie?"

EPS_VAR = 1e-4  # piso aditivo en varianza estandarizada: preserva desigualdad de poda PELT (K=0)
FACTORES_PEN = (0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0)


def _elegir_serie(ds: Dataset) -> tuple[pd.Series, str, str]:
    """Selecciona nivel (tasas), variación interanual (series estacionales) o retornos."""
    if ds.tipo == "tasa":
        return ds.serie.dropna(), ds.unidad, "nivel"

    r = ds.retornos()
    p = ds.periodo
    if ds.tipo in ("indice", "flujo") and p in (4, 12) and len(ds.serie) >= 3 * p:
        acf_p = float(r.autocorr(lag=p))
        clave = r.index.month if p == 12 else r.index.quarter
        grupos = [g.to_numpy(dtype=float) for _, g in r.groupby(clave) if len(g) >= 2]
        p_anova = float(stats.f_oneway(*grupos).pvalue) if len(grupos) >= 2 else 1.0
        es_estacional = (np.isfinite(acf_p) and acf_p > 1.96 / np.sqrt(len(r))) or (
            np.isfinite(p_anova) and p_anova < 0.01
        )
        if es_estacional:
            if (ds.serie > 0).all():
                yoy = ((ds.serie / ds.serie.shift(p)) - 1.0) * 100.0
                return yoy.dropna(), "Var. interanual (%)", "interanual"
            return ds.serie.diff(p).dropna(), f"Cambio anual ({ds.unidad})", "interanual"

    unidad_ret = "Variación (%)" if (ds.serie > 0).all() else f"Cambio ({ds.unidad})"
    return r, unidad_ret, "retornos"


REMEDIO = ("se quita la inercia antes de buscar quiebres: autocorrelación estimada con diferencias, que un salto de nivel no "
           "distorsiona (Chakar y otros, 2017)")


def _inercia(x: np.ndarray) -> float:
    d1, d2 = np.abs(np.diff(x)), np.abs(x[2:] - x[:-2])
    return float(np.clip(np.median(d2) ** 2 / max(np.median(d1) ** 2, 1e-12) - 1.0, -0.95, 0.99))


def _precomputar(z: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    cs = np.concatenate(([0.0], np.cumsum(z)))
    cs2 = np.concatenate(([0.0], np.cumsum(z * z)))
    return cs, cs2


def _costo_uno(cs: np.ndarray, cs2: np.ndarray, s: int, t: int) -> float:
    m = float(t - s)
    sy = float(cs[t] - cs[s])
    sy2 = float(cs2[t] - cs2[s])
    rss = max(0.0, sy2 - (sy * sy) / m)
    return float(m * np.log(rss / m + EPS_VAR))


def _pelt(z: np.ndarray, pen: float, min_size: int) -> tuple[list[int], float]:
    """PELT exacto (Killick et al., 2012) con costo gaussiano de media y varianza.

    Correcciones al notebook:
    1) La condición de poda es F[s] + C(s,t) <= F[t] (sin +pen; el notebook sumaba +pen
       y podaba todos los candidatos salvo el último).
    2) Se estima en escala estandarizada con piso aditivo EPS_VAR para estabilidad numérica.
    """
    n = len(z)
    cs, cs2 = _precomputar(z)
    F = np.full(n + 1, np.inf)
    F[0] = -pen
    prev = np.full(n + 1, -1, dtype=int)
    activos = np.array([0], dtype=int)

    for t in range(min_size, n + 1):
        validos = activos[t - activos >= min_size]
        m = (t - validos).astype(float)
        sy = cs[t] - cs[validos]
        sy2 = cs2[t] - cs2[validos]
        rss = np.maximum(0.0, sy2 - (sy * sy) / m)
        costos = m * np.log(rss / m + EPS_VAR)
        totales = F[validos] + costos + pen

        mejor = int(np.argmin(totales))
        best_cost = float(totales[mejor])
        F[t] = best_cost
        prev[t] = int(validos[mejor])

        if t < n:
            mantener = validos[F[validos] + costos <= best_cost + 1e-12]
            recientes = activos[t - activos < min_size]
            activos = np.concatenate((mantener, recientes, np.array([t], dtype=int)))

    quiebres: list[int] = []
    t = n
    while t > 0 and prev[t] > 0:
        quiebres.append(int(prev[t]))
        t = int(prev[t])
    quiebres.reverse()
    return quiebres, float(F[n])


def _similitud(base: list[int], otro: list[int], tol: int) -> float:
    if not base and not otro:
        return 1.0
    if not base or not otro:
        return 0.0
    usados: set[int] = set()
    aciertos = 0
    for b in base:
        cand = [(abs(b - o), i) for i, o in enumerate(otro) if i not in usados and abs(b - o) <= tol]
        if cand:
            _, idx = min(cand)
            usados.add(idx)
            aciertos += 1
    return 2.0 * aciertos / (len(base) + len(otro))


def _submuestrear(n: int, maximo: int = 250) -> np.ndarray:
    if n <= maximo:
        return np.arange(n, dtype=int)
    return np.unique(np.linspace(0, n - 1, maximo, dtype=int))


def _formatear_fechas(ax) -> None:
    loc = mdates.AutoDateLocator(minticks=4, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    y, unidad_y, transformacion = _elegir_serie(ds)
    n = len(y)
    min_size = 21 if ds.frecuencia == "D" else (4 if ds.frecuencia == "QS" else 6)
    min_obs = max(24, 2 * min_size)
    if n < min_obs:
        raise NoAplica(f"{n} observaciones útiles, se requieren al menos {min_obs} para PELT.")

    vals = y.to_numpy(dtype=float)
    std_y = float(np.std(vals, ddof=0))
    if not np.isfinite(std_y) or std_y <= 0:
        raise NoAplica("Serie constante: sin variación para detectar cambios de régimen.")

    phi = _inercia(vals) if corregido else 0.0
    if corregido:   # se segmenta la parte nueva de cada dato; los tramos se describen con la serie original
        nuevo = vals[1:] - phi * vals[:-1]
        y, vals, n = y.iloc[1:], vals[1:], n - 1
        z = (nuevo - float(np.mean(nuevo))) / float(np.std(nuevo, ddof=0))
    else:
        z = (vals - float(np.mean(vals))) / std_y
    # Corrección al notebook: BIC para media + varianza + ubicación del quiebre usa p=3
    pen_bic = 3.0 * float(np.log(n))

    curva = []
    por_factor: dict[float, list[int]] = {}
    for factor in FACTORES_PEN:
        pen = pen_bic * factor
        cps, costo_tot = _pelt(z, pen=pen, min_size=min_size)
        por_factor[factor] = cps
        curva.append({
            "factor": factor,
            "penalidad": round(pen, 2),
            "n_quiebres": len(cps),
            "costo": round(costo_tot, 2),
            "costo_ajuste": round(costo_tot - len(cps) * pen, 2),
        })

    cp_bic = por_factor[1.0]
    cp_baja = por_factor[0.75]
    cp_alta = por_factor[1.25]

    # Chequeo 1: cada quiebre mejora el costo en más que la penalidad BIC
    cs, cs2 = _precomputar(z)
    bordes = [0] + cp_bic + [n]
    mejoras = [
        _costo_uno(cs, cs2, bordes[i], bordes[i + 2])
        - (_costo_uno(cs, cs2, bordes[i], bordes[i + 1]) + _costo_uno(cs, cs2, bordes[i + 1], bordes[i + 2]))
        for i in range(len(cp_bic))
    ]
    if mejoras and min(mejoras) <= pen_bic - 1e-9:
        raise Falla(
            f"Un quiebre solo reduce el costo en {min(mejoras):.2f}, por debajo de la penalidad BIC ({pen_bic:.2f})."
        )

    # Chequeo 2: estabilidad ante ±25% de penalidad
    # PELT supone datos independientes: en series con inercia corta de más y los tramos se pegan al mínimo
    largo_medio = n / (len(cp_bic) + 1)
    if cp_bic and largo_medio < 2.5 * min_size:
        raise Falla(f"Corta de más: {len(cp_bic)} quiebres, un tramo cada {largo_medio:.0f} datos (el mínimo permitido es {min_size}). "
                    "La serie tiene inercia y PELT confunde tendencia con cambio de régimen.")
    tol = max(2, min_size // 2)
    sim_baja = _similitud(cp_bic, cp_baja, tol)
    sim_alta = _similitud(cp_bic, cp_alta, tol)
    estabilidad = 0.5 * (sim_baja + sim_alta)
    if estabilidad < 0.50 or (cp_bic and min(sim_baja, sim_alta) == 0.0):
        raise Falla(
            f"Quiebres inestables al mover la penalidad ±25%: estabilidad {estabilidad * 100:.0f}% "
            f"({len(cp_baja)} / {len(cp_bic)} / {len(cp_alta)} quiebres)."
        )

    avisos: list[str] = []
    if estabilidad < 0.75:
        avisos.append(
            f"Estabilidad moderada ({estabilidad * 100:.0f}%) al mover la penalidad ±25% "
            f"({len(cp_baja)}/{len(cp_bic)}/{len(cp_alta)} quiebres)."
        )

    fechas_quiebre = [str(pd.Timestamp(y.index[i]).date()) for i in cp_bic]
    tramos = []
    for i in range(len(bordes) - 1):
        s, e = bordes[i], bordes[i + 1]
        seg = vals[s:e]
        tramos.append({
            "inicio": str(pd.Timestamp(y.index[s]).date()),
            "fin": str(pd.Timestamp(y.index[e - 1]).date()),
            "n": int(e - s),
            "media": round(float(np.mean(seg)), 3),
            "volatilidad": round(float(np.std(seg, ddof=1)) if len(seg) > 1 else 0.0, 3),
        })

    ult = tramos[-1]
    if not cp_bic:
        titular = (
            f"{ds.nombre}: sin cambios de régimen en {n} periodos "
            f"(media {ult['media']:.2f}, σ={ult['volatilidad']:.2f}; estabilidad {estabilidad * 100:.0f}%)."
        )
        titulo_fig = f"{ds.nombre}: régimen estable sin quiebres estructurales"
    else:
        titular = (
            f"{ds.nombre}: {len(cp_bic)} cambios de régimen. El último fue en {fechas_quiebre[-1][:7]}; desde entonces "
            f"promedia {ult['media']:.2f} con desvío {ult['volatilidad']:.2f} ({unidad_y[0].lower() + unidad_y[1:]})."
        )
        titulo_fig = f"{ds.nombre}: {len(cp_bic)} cambios de régimen (último en {fechas_quiebre[-1][:7]})"

    # Figura: serie con tramos + curva de sensibilidad a la penalidad
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2), gridspec_kw={"height_ratios": [2.2, 1.0]})
    ax1.plot(y.index, vals, color=SUAVE, lw=0.9, alpha=0.8)
    for i, (s, e) in enumerate(zip(bordes[:-1], bordes[1:])):
        col = SERIES[i % len(SERIES)]
        m_seg = float(np.mean(vals[s:e]))
        sd_seg = float(np.std(vals[s:e], ddof=0))
        idx_seg = y.index[s:e]
        ax1.fill_between(idx_seg, m_seg - sd_seg, m_seg + sd_seg, color=col, alpha=0.14)
        ax1.plot([idx_seg[0], idx_seg[-1]], [m_seg, m_seg], color=col, lw=2.2)

    ymin, ymax = ax1.get_ylim()
    for j, idx_q in enumerate(cp_bic):
        fecha_q = y.index[idx_q]
        ax1.axvline(fecha_q, color=SERIES[3], lw=1.3, ls="--", alpha=0.9)
        if len(cp_bic) <= 6:
            y_txt = ymax - (0.05, 0.15, 0.25)[j % 3] * (ymax - ymin)
            ax1.text(
                fecha_q, y_txt, pd.Timestamp(fecha_q).strftime("%Y-%m"),
                color=TEXTO, fontsize=7.5, ha="center", va="top",
                bbox={"facecolor": FONDO, "edgecolor": BORDE, "pad": 1.5, "alpha": 0.85},
            )
    ax1.set_title(titulo_fig)
    ax1.set_ylabel(unidad_y)
    _formatear_fechas(ax1)

    pens = [c["penalidad"] for c in curva]
    ncps = [c["n_quiebres"] for c in curva]
    ax2.plot(pens, ncps, "o-", color=SERIES[1], lw=1.6, ms=4.5)
    ax2.axvspan(pen_bic * 0.75, pen_bic * 1.25, color=SERIES[0], alpha=0.18, label="Banda ±25% BIC")
    ax2.axvline(pen_bic, color=SERIES[3], lw=1.3, ls="--", label=f"BIC = {pen_bic:.1f}")
    ax2.set_xlabel("Penalidad")
    ax2.set_ylabel("N° quiebres")
    ax2.set_title(f"Sensibilidad a la penalidad (estabilidad ±25%: {estabilidad * 100:.0f}%)", fontsize=9.5, color=SUAVE)
    ax2.legend(loc="upper right")

    idx_sub = _submuestrear(n, 250)
    metricas = {
        "Quiebres detectados": len(cp_bic),
        "Tramos": len(tramos),
        "Penalidad BIC": round(pen_bic, 2),
        "Estabilidad ±25% (%)": round(estabilidad * 100.0, 1),
        "Mejora mínima / BIC": round(min(mejoras) / pen_bic, 2) if mejoras else "Sin quiebres",
        "Último quiebre": fechas_quiebre[-1] if fechas_quiebre else "Ninguno",
    }
    datos = {
        "fechas": [str(pd.Timestamp(y.index[i]).date()) for i in idx_sub],
        "serie": [round(float(vals[i]), 4) for i in idx_sub],
        "unidad": unidad_y,
        "transformacion": transformacion,
        "fechas_quiebre": fechas_quiebre,
        "tramos": tramos,
        "curva_penalidad": curva,
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
