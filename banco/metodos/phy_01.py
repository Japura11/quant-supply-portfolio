"""PHY-01 · Fourier y STL: detección de ciclos reales frente a ruido rojo AR(1)."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from statsmodels.tsa.seasonal import STL

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO, NoAporta

ID, NOMBRE = "PHY-01", "Fourier y STL · ciclos"
ORIGEN = "notebook 01_FOURIER (FFT + STL + prueba contra ruido rojo AR(1))"
PREGUNTA = "¿Tiene la serie ciclos reales por encima del ruido de fondo y cuánto pesan?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    s = ds.serie
    n = len(s)
    if ds.periodo not in (12, 4):
        raise NoAplica(
            f"Frecuencia {ds.frecuencia} (periodo {ds.periodo}): requiere serie mensual (12) o trimestral (4)."
        )
    min_n = 3 * ds.periodo
    if n < min_n:
        raise NoAplica(f"{n} datos, requiere al menos {min_n} (3 ciclos de {ds.periodo}).")

    unidad_t = "meses" if ds.periodo == 12 else "trimestres"

    # Detrend lineal (en log si es serie positiva no tasa para quitar crecimiento exponencial)
    usar_log = ds.tipo != "tasa" and bool((s > 0).all())
    y_base = np.log(s.to_numpy(dtype=float)) if usar_log else s.to_numpy(dtype=float)
    t = np.arange(n, dtype=float)
    coef = np.polyfit(t, y_base, 1)
    y_det = y_base - np.polyval(coef, t)
    std_det = float(np.std(y_det, ddof=1))
    if std_det <= 1e-12:
        raise NoAplica("Serie prácticamente constante tras quitar la tendencia lineal: sin ciclos que medir.")
    z = (y_det - float(np.mean(y_det))) / std_det

    # Prueba espectral contra ruido rojo AR(1) (Gilman et al. 1963 / Torrence & Compo)
    alpha_raw = float(np.corrcoef(z[:-1], z[1:])[0, 1])
    alpha = float(np.clip(alpha_raw, 0.0, 0.98))

    fft_vals = np.fft.rfft(z)
    freqs = np.fft.rfftfreq(n, d=1.0)
    # Solo frecuencias interiores con al menos 3 ciclos completos dentro de la muestra
    mascara = (freqs >= 3.0 / n) & (freqs < 0.5)
    f_cand = freqs[mascara]
    if len(f_cand) == 0:
        raise NoAplica(f"{n} datos insuficientes para evaluar frecuencias con 3 ciclos completos.")

    potencia = (2.0 / n) * (np.abs(fft_vals[mascara]) ** 2)
    rojo = (1.0 - alpha ** 2) / (1.0 + alpha ** 2 - 2.0 * alpha * np.cos(2.0 * np.pi * f_cand))
    razon = potencia / rojo  # bajo H0 AR(1), cada punto sigue chi2(2)

    idx_max = int(np.argmax(razon))
    q_max = float(razon[idx_max])
    f_dom = float(f_cand[idx_max])
    periodo_dom = 1.0 / f_dom
    k_tests = len(f_cand)

    # p-valor corregido por buscar el máximo entre k_tests frecuencias
    p_puntual = float(np.exp(-0.5 * q_max))
    p_pico = float(-np.expm1(k_tests * np.log1p(-min(p_puntual, 1.0 - 1e-15))))
    p_pico = float(np.clip(p_pico, 0.0, 1.0))

    if p_pico >= 0.05:
        raise NoAplica(
            f"Sin ciclo significativo contra ruido rojo AR(1) (φ = {alpha:.2f}): "
            f"pico en {periodo_dom:.1f} {unidad_t}, razón = {q_max:.2f}, p = {p_pico:.3f} (umbral 0.05)."
        )

    # Descomposición STL robusta sobre el nivel real
    stl = STL(s, period=ds.periodo, robust=True).fit()
    tendencia = stl.trend
    estacional = stl.seasonal
    residuo = stl.resid
    if not (np.all(np.isfinite(tendencia)) and np.all(np.isfinite(estacional)) and np.all(np.isfinite(residuo))):
        raise Falla("STL produjo valores no finitos al descomponer la serie.")

    var_r = float(np.var(residuo, ddof=1))
    var_sr = float(np.var(estacional + residuo, ddof=1))
    var_tr = float(np.var(tendencia + residuo, ddof=1))
    fs = max(0.0, 1.0 - var_r / var_sr) if var_sr > 0 else 0.0
    ft = max(0.0, 1.0 - var_r / var_tr) if var_tr > 0 else 0.0
    amp_est = float(estacional.max() - estacional.min())

    # Verificar que el ciclo encontrado por FFT se sostenga en la descomposición STL
    armonicos = [ds.periodo / k for k in (1, 2, 3, 4) if ds.periodo / k >= 2.0]
    es_armonico = any(abs(periodo_dom - a) <= max(1.0, 0.15 * a) for a in armonicos)
    if fs < 0.15:
        raise NoAporta(
            f"Pico espectral en {periodo_dom:.1f} {unidad_t} (p = {p_pico:.4f}) "
            f"no se traduce en estacionalidad estable en STL (Fs = {fs:.2f} < 0.15)."
        )

    umbral_95 = rojo * (-2.0 * np.log(1.0 - (1.0 - 0.05) ** (1.0 / k_tests)))
    periodos = 1.0 / f_cand

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2))
    ax1.plot(s.index, s.values, color=SUAVE, lw=1.1, alpha=0.85, label="Serie observada")
    ax1.plot(tendencia.index, tendencia.values, color=SERIES[0], lw=1.8, label="Tendencia STL")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(
        f"{ds.nombre}: ciclo de {periodo_dom:.1f} {unidad_t} significativo (p={p_pico:.4f}) y Fs={fs:.2f}"
    )
    ax1.legend(loc="upper left", ncol=2)
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    orden = np.argsort(periodos)
    ax2.plot(periodos[orden], potencia[orden], color=SERIES[1], lw=1.4, label="Espectro FFT")
    ax2.plot(periodos[orden], umbral_95[orden], color=SERIES[3], lw=1.2, ls="--", label="Umbral 95% ruido rojo AR(1)")
    ax2.scatter([periodo_dom], [potencia[idx_max]], color=SERIES[4], s=45, zorder=5)
    x_lim_sup = max(min(float(periodos.max()), 3.0 * ds.periodo), periodo_dom * 1.18)
    en_borde_der = periodo_dom > 0.72 * x_lim_sup
    ax2.annotate(
        f"Pico: {periodo_dom:.1f} {unidad_t}",
        xy=(periodo_dom, potencia[idx_max]),
        xytext=(-8, -4) if en_borde_der else (8, -4),
        textcoords="offset points",
        ha="right" if en_borde_der else "left",
        color=TEXTO,
        fontsize=8,
    )
    ax2.set_xlabel(f"Periodo ({unidad_t})")
    ax2.set_ylabel("Potencia espectral")
    ax2.legend(loc="upper right")
    ax2.set_xlim(2.0, x_lim_sup)

    avisos = []
    if fs < 0.30:
        avisos.append(f"Ciclo significativo en FFT (p = {p_pico:.4f}), pero fuerza estacional STL baja (Fs = {fs:.2f}).")
    if usar_log:
        avisos.append("FFT calculada sobre el logaritmo sin tendencia lineal; STL en escala original.")

    fuerza_txt = "fuerte" if fs >= 0.60 else ("moderada" if fs >= 0.30 else "débil")
    titular = (
        f"Ciclo real cada {periodo_dom:.1f} {unidad_t} (p={p_pico:.4f}) con estacionalidad {fuerza_txt} "
        f"(Fs={fs:.2f}, amplitud {amp_est:.1f} {ds.unidad})."
    )
    return {
        "titular": titular,
        "metricas": {
            "Ciclo dominante": f"{periodo_dom:.1f} {unidad_t}",
            "p-valor vs ruido rojo": round(p_pico, 4),
            "Fuerza estacional (Fs)": round(fs, 3),
            "Fuerza de tendencia (Ft)": round(ft, 3),
            f"Amplitud estacional ({ds.unidad})": round(amp_est, 2),
            "AR(1) ruido rojo (φ)": round(alpha, 3),
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(s.index),
            "serie": _sub(s.values),
            "tendencia": _sub(tendencia.values),
            "estacional": _sub(estacional.values),
            "residuo": _sub(residuo.values),
            "periodos_fft": _sub(periodos[orden]),
            "potencia_fft": _sub(potencia[orden]),
            "umbral_rojo_95": _sub(umbral_95[orden]),
            "periodo_dominante": round(periodo_dom, 2),
            "p_valor": round(p_pico, 6),
            "fs": round(fs, 4),
            "ft": round(ft, 4),
        },
        "avisos": avisos,
    }
