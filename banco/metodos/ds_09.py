"""DS-09 · Detección de anomalías con Isolation Forest sobre retornos y volatilidad."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from sklearn.ensemble import IsolationForest

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-09", "Detección de anomalías · Isolation Forest"
ORIGEN = "scikit-learn IsolationForest (referencia 08_DS08_Autoencoder_Anomaly)"
PREGUNTA = "¿Qué fechas rompen el ritmo normal en magnitud de salto y turbulencia local?"


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def _escala_robusta(x: np.ndarray) -> tuple[float, float]:
    med = float(np.median(x))
    mad = float(np.median(np.abs(x - med)))
    escala = 1.4826 * mad
    if escala <= 1e-12:
        q75, q25 = np.quantile(x, [0.75, 0.25])
        escala = float((q75 - q25) / 1.349)
    return med, escala


REMEDIO = ("en vez de marcar siempre el 2.5% de las fechas, marca solo los puntajes que se separan del resto "
           "(mediana + 5 desviaciones robustas)")


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    n_total = len(ds.serie)
    if n_total < 100:
        raise NoAplica(f"{n_total} datos, pide mínimo 100 para estimar Isolation Forest y volatilidad local.")

    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    ret = ds.retornos()

    # Desestacionalización robusta por mediana del período calendario (no distorsionada por shocks extremos)
    if ds.frecuencia == "MS":
        clave = ret.index.month
    elif ds.frecuencia == "QS":
        clave = ret.index.quarter
    else:
        clave = ret.index.dayofweek
    ret_des = ret - ret.groupby(clave).transform("median")

    ventana = max(5, min(ds.periodo, 12))
    vol_local = ret_des.rolling(ventana, min_periods=max(3, ventana // 2)).std(ddof=1).bfill()

    r_vals = ret_des.to_numpy(dtype=float)
    v_vals = vol_local.to_numpy(dtype=float)

    med_r, esc_r = _escala_robusta(r_vals)
    if esc_r <= 1e-12:
        raise NoAplica("Más de la mitad de las variaciones desestacionalizadas son idénticas (escala robusta = 0).")
    z_rob = (r_vals - med_r) / esc_r

    med_v, esc_v = _escala_robusta(v_vals)
    if esc_v <= 1e-12:
        esc_v = float(np.std(v_vals, ddof=1)) or 1.0
    z_vol = (v_vals - med_v) / esc_v

    # Ajuste en escala robusta estandarizada
    x_mat = np.column_stack([z_rob, z_vol])
    iso = IsolationForest(n_estimators=200, contamination=0.025, random_state=42)
    iso.fit(x_mat)
    puntaje = -iso.score_samples(x_mat)  # mayor puntaje = más anómalo
    umbral = float(-iso.offset_)
    es_anom = iso.predict(x_mat) == -1
    if corregido:
        med_p, esc_p = _escala_robusta(puntaje)
        umbral = med_p + 5.0 * esc_p
        es_anom = puntaje > umbral

    n_anom = int(np.sum(es_anom))
    if n_anom == 0:
        raise Falla("Isolation Forest no marcó ninguna fecha anómala.")

    es_extremo_z = np.abs(z_rob) > 3.0
    n_z3 = int(np.sum(es_extremo_z))
    n_coincide = int(np.sum(es_anom & es_extremo_z))
    coincidencia = n_coincide / n_anom

    if coincidencia < 0.5:
        raise Falla(
            f"Solo {n_coincide} de {n_anom} anomalías ({100*coincidencia:.0f}%) coinciden con |z| robusto > 3 "
            f"(pide al menos 50%; la serie tiene {n_z3} fechas con |z| > 3): el modelo marca ruido común."
        )

    fechas = ret.index
    idx_max = int(np.argmax(puntaje))
    fecha_max = fechas[idx_max].strftime("%Y-%m-%d")
    z_max = float(z_rob[idx_max])

    titular = (
        f"Detectó {n_anom} shock{'s' if n_anom > 1 else ''} atípico{'s' if n_anom > 1 else ''} ({100*coincidencia:.0f}% con |z| > 3); "
        f"el mayor ocurrió el {fecha_max} (z = {z_max:+.1f})."
    )

    # Figura: retornos desestacionalizados con anomalías + puntaje en el tiempo (fechas reales)
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9.6, 5.0), sharex=True)
    ax1.plot(fechas, r_vals, color=SUAVE, lw=0.9, alpha=0.85, label="Retorno desestacionalizado")
    ax1.scatter(fechas[es_anom], r_vals[es_anom], color=SERIES[3], s=36, zorder=4, label=f"Anomalías ({n_anom})")
    ax1.axhline(0.0, color=BORDE, lw=0.7)
    dx_texto = -62 if idx_max > int(0.8 * len(fechas)) else 8
    ax1.annotate(
        f"{fecha_max}\nz={z_max:+.1f}",
        xy=(fechas[idx_max], r_vals[idx_max]),
        xytext=(dx_texto, 4 if r_vals[idx_max] >= 0 else -18),
        textcoords="offset points",
        color=SERIES[3],
        fontsize=8,
    )
    ax1.set_ylabel(f"Retorno desest. ({unidad_ret})")
    ax1.set_title(f"{n_anom} fechas atípicas ({n_coincide} con |z| > 3); pico el {fecha_max}")
    ax1.legend(loc="best")

    ax2.plot(fechas, puntaje, color=SERIES[0], lw=1.2, label="Puntaje de anomalía")
    ax2.axhline(umbral, color=SERIES[3], ls="--", lw=1.2, label=f"Umbral ({umbral:.2f})")
    loc = mdates.AutoDateLocator(minticks=5, maxticks=7)
    ax2.xaxis.set_major_locator(loc)
    ax2.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax2.set_ylabel("Puntaje (mayor = más raro)")
    ax2.set_title("Puntaje conjunto de salto y volatilidad local")
    ax2.legend(loc="upper left")

    fechas_str = [d.strftime("%Y-%m-%d") for d in fechas]
    fechas_anom = [fechas_str[i] for i in np.flatnonzero(es_anom)]
    puntajes_anom = [round(float(puntaje[i]), 4) for i in np.flatnonzero(es_anom)]

    metricas = {
        "Anomalías detectadas": n_anom,
        "Coincidencia con |z| > 3 (%)": round(100.0 * coincidencia, 1),
        "Fechas con |z| > 3 en la serie": n_z3,
        "Fecha más anómala": fecha_max,
        "Puntaje máximo": round(float(puntaje[idx_max]), 3),
        "Máximo |z| robusto": round(float(np.max(np.abs(z_rob))), 2),
    }
    datos = {
        "fechas": _sub(fechas_str),
        "puntajes": _sub(np.round(puntaje, 4).tolist()),
        "z_robusto": _sub(np.round(z_rob, 3).tolist()),
        "fechas_anomalas": fechas_anom,
        "puntajes_anomalos": puntajes_anom,
        "umbral_puntaje": round(umbral, 4),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": []}
