"""DS-04 · Intervalos de predicción Split Conformal al 90%."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

from nucleo import BORDE, Dataset, FONDO, Falla, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "DS-04", "Conformal · intervalos con garantía"
ORIGEN = "notebook 04_DS04_Conformal_Prediction/1_Finance_Concept"
PREGUNTA = "¿Qué banda cubre el 90% de los errores futuros sin asumir normalidad?"

REMEDIO = ("el error se mide en % del pronóstico y la calibración avanza con cada dato nuevo (ventana móvil), "
           "para seguir a una serie que cambia de escala")
MIN_OBS = 60
ALPHA = 0.10  # cobertura objetivo 90%


def _elegir_modelo(y_train: pd.Series, periodo: int) -> tuple[bool, float]:
    """Decide en entrenamiento si conviene estacional ingenuo con deriva o ingenuo."""
    n_tr = len(y_train)
    vals = y_train.to_numpy(dtype=float)
    if periodo not in (4, 12) or n_tr < 2 * periodo + 2:
        return False, 0.0

    d_tr = y_train.diff().dropna()
    acf_p = float(d_tr.autocorr(lag=periodo))
    if not np.isfinite(acf_p) or acf_p <= 1.96 / np.sqrt(len(d_tr)):
        return False, 0.0

    deriva = float(np.mean(vals[periodo:] - vals[:-periodo]))
    err_est = np.abs(vals[periodo:] - (vals[:-periodo] + deriva))
    err_ing = np.abs(vals[periodo:] - vals[periodo - 1 : -1])
    if float(np.mean(err_est)) < float(np.mean(err_ing)):
        return True, deriva
    return False, 0.0


def _submuestrear(n: int, maximo: int = 250) -> np.ndarray:
    if n <= maximo:
        return np.arange(n, dtype=int)
    return np.unique(np.linspace(0, n - 1, maximo, dtype=int))


def _formatear_fechas(ax) -> None:
    loc = mdates.AutoDateLocator(minticks=4, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    y = ds.serie.dropna()
    n = len(y)
    if n < MIN_OBS:
        raise NoAplica(f"{n} observaciones, se requieren al menos {MIN_OBS} para split conformal 50/25/25.")

    vals = y.to_numpy(dtype=float)
    if not np.isfinite(float(np.std(vals))) or float(np.std(vals)) <= 0:
        raise NoAplica("Serie constante: sin incertidumbre de pronóstico que calibrar.")

    # División estrictamente temporal: 50% entrenamiento, 25% calibración, 25% prueba
    n_train = int(0.50 * n)
    n_cal = int(0.25 * n)
    n_test = n - n_train - n_cal

    es_estacional, deriva = _elegir_modelo(y.iloc[:n_train], ds.periodo)
    if es_estacional:
        p = ds.periodo
        modelo_txt = "Estacional ingenuo + deriva"
        pred_cal = vals[n_train - p : n_train + n_cal - p] + deriva
        pred_test = vals[n_train + n_cal - p : n - p] + deriva
    else:
        modelo_txt = "Ingenuo (1 paso)"
        pred_cal = vals[n_train - 1 : n_train + n_cal - 1]
        pred_test = vals[n_train + n_cal - 1 : n - 1]

    y_cal = vals[n_train : n_train + n_cal]
    y_test = vals[n_train + n_cal :]
    fechas_test = y.index[n_train + n_cal :]

    # Puntajes de no-conformidad y cuantil finito exacto (Vovk)
    # Corrección al notebook: estadístico de orden ceil((n+1)(1-alpha)) sin interpolación lineal
    puntajes = np.abs(y_cal - pred_cal)
    puntajes_ord = np.sort(puntajes)
    k_orden = int(np.ceil((n_cal + 1) * (1.0 - ALPHA)))
    q_hat = float(puntajes_ord[min(k_orden, n_cal) - 1])

    margen = np.full(n_test, q_hat)
    if corregido:
        rel = np.abs(np.concatenate((y_cal, y_test)) - np.concatenate((pred_cal, pred_test))) / np.abs(np.concatenate((pred_cal, pred_test)))
        # para el día t solo se usan los n_cal errores anteriores a t
        margen = np.array([np.sort(rel[t : t + n_cal])[min(k_orden, n_cal) - 1] for t in range(n_test)]) * np.abs(pred_test)
        q_hat = float(np.median(margen))
    lb = pred_test - margen
    ub = pred_test + margen
    dentro = (y_test >= lb) & (y_test <= ub)
    aciertos = int(np.sum(dentro))
    cobertura = aciertos / n_test
    ancho_medio = 2.0 * float(np.mean(margen))

    # Banda binomial al 95% para cobertura objetivo 0.90 en n_test ensayos
    k_lo = int(stats.binom.ppf(0.025, n_test, 1.0 - ALPHA))
    k_hi = int(stats.binom.ppf(0.975, n_test, 1.0 - ALPHA))
    banda_lo = k_lo / n_test
    banda_hi = k_hi / n_test

    if aciertos < k_lo:
        raise Falla(
            f"Cobertura en prueba {cobertura * 100:.1f}% ({aciertos}/{n_test}) cae por debajo de la banda "
            f"binomial 95% (≥{banda_lo * 100:.1f}% para objetivo 90%): la serie cambió de comportamiento "
            "y se rompe la intercambiabilidad."
        )

    avisos: list[str] = []
    if aciertos > k_hi:
        avisos.append(
            f"Cobertura conservadora ({cobertura * 100:.1f}% > {banda_hi * 100:.1f}%): "
            "el tramo de calibración fue más volátil que el de prueba."
        )
    if q_hat == 0.0:
        avisos.append("Margen q̂ = 0 por tramos constantes en calibración.")

    escala_ref = max(abs(float(np.mean(y_test))), 1e-9)
    ancho_rel = (ancho_medio / escala_ref) * 100.0

    titular = (
        f"{ds.nombre}: banda al 90% (±{q_hat:.2f} {ds.unidad}) cubrió {cobertura * 100:.1f}% "
        f"de los {n_test} periodos de prueba" + (": más ancha de lo necesario." if aciertos > k_hi else ".")
    )
    titulo_fig = f"{ds.nombre}: cobertura real {cobertura * 100:.1f}% en prueba con margen ±{q_hat:.2f} {ds.unidad}"

    # Figura: tramo de prueba con banda conformal + puntajes de calibración ordenados
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2), gridspec_kw={"height_ratios": [1.9, 1.0]})
    ax1.fill_between(fechas_test, lb, ub, color=SERIES[0], alpha=0.22, label=f"Banda 90% (±{q_hat:.2f})")
    ax1.plot(fechas_test, pred_test, color=SERIES[1], lw=1.2, ls="--", label=modelo_txt)
    ax1.plot(fechas_test, y_test, color=SERIES[2], lw=1.3, label="Valor real")
    fuera = ~dentro
    if np.any(fuera):
        ax1.scatter(
            fechas_test[fuera], y_test[fuera],
            color=SERIES[3], s=26, zorder=5, label=f"Fuera de banda ({int(np.sum(fuera))})",
        )
    ax1.set_title(titulo_fig)
    ax1.set_ylabel(ds.unidad)
    ax1.legend(loc="upper left", ncol=2)
    _formatear_fechas(ax1)

    pct_cal = np.linspace(100.0 / n_cal, 100.0, n_cal)
    ax2.plot(pct_cal, puntajes_ord, color=SERIES[0], lw=1.6, label="Errores absolutos ordenados")
    ax2.axhline(q_hat, color=SERIES[3], lw=1.2, ls="--", label=f"q̂ (90%) = {q_hat:.2f}")
    ax2.axvline(90.0, color=SUAVE, lw=0.9, ls=":")
    ax2.set_xlabel("Percentil de calibración (%)")
    ax2.set_ylabel(f"Error |y - ŷ| ({ds.unidad})")
    ax2.set_title(f"Puntajes de calibración ordenados (n={n_cal})", fontsize=9.5, color=SUAVE)
    ax2.legend(loc="upper left")

    idx_cal = _submuestrear(n_cal, 250)
    idx_test = _submuestrear(n_test, 250)
    metricas = {
        "Cobertura en prueba (%)": round(cobertura * 100.0, 1),
        "Objetivo (%)": 90.0,
        "Banda binomial 95% (%)": f"[{banda_lo * 100:.1f}%, {banda_hi * 100:.1f}%]",
        f"Margen q̂ ({ds.unidad})": round(q_hat, 3),
        f"Ancho medio ({ds.unidad})": round(ancho_medio, 3),
        "Ancho relativo (%)": round(ancho_rel, 1),
        "Modelo base": modelo_txt,
    }
    datos = {
        "puntajes_calibracion": [round(float(puntajes_ord[i]), 4) for i in idx_cal],
        "q": round(q_hat, 4),
        "fechas_prueba": [str(pd.Timestamp(fechas_test[i]).date()) for i in idx_test],
        "prueba_real": [round(float(y_test[i]), 4) for i in idx_test],
        "pronostico": [round(float(pred_test[i]), 4) for i in idx_test],
        "limite_inferior": [round(float(lb[i]), 4) for i in idx_test],
        "limite_superior": [round(float(ub[i]), 4) for i in idx_test],
        "cobertura": round(cobertura, 4),
        "ancho_medio": round(ancho_medio, 4),
        "banda_binomial_95": [round(banda_lo, 4), round(banda_hi, 4)],
        "modelo_base": modelo_txt,
        "n_train": n_train,
        "n_cal": n_cal,
        "n_test": n_test,
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
