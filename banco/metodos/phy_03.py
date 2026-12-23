"""PHY-03 · Resorte de Hooke: reversión a la media AR(1) / Ornstein-Uhlenbeck."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import statsmodels.api as sm
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.stattools import adfuller

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO, sin_calendario

ID, NOMBRE = "PHY-03", "Resorte de Hooke · reversión a la media"
ORIGEN = "notebook 03_HOOKE (AR(1) / Ornstein-Uhlenbeck + prueba ADF)"
PREGUNTA = "¿Vuelve la serie a un equilibrio fijo tras un desvío y cuánto tarda en cerrar la mitad?"


REMEDIO = "se quita el patrón de calendario y la inercia puede venir de varios períodos atrás: AR(p) con p elegido por BIC (hasta 12)"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _ajustar_ar(z: np.ndarray, p: int, desde: int):
    X = np.column_stack([np.ones(len(z) - desde)] + [z[desde - i : len(z) - i] for i in range(1, p + 1)])
    m = sm.OLS(z[desde:], X).fit()
    return m


def _respuesta(phis: np.ndarray, pasos: int) -> np.ndarray:
    """Cuánto queda de un choque de 1 tras h períodos."""
    h = np.zeros(pasos + 1)
    h[0] = 1.0
    for t in range(1, pasos + 1):
        h[t] = sum(phis[i] * h[t - 1 - i] for i in range(min(len(phis), t)))
    return h


def _media_vida(h: np.ndarray) -> float:
    """Primer momento desde el cual el choque queda por debajo de 50% y ya no vuelve a subir."""
    arriba = np.flatnonzero(np.abs(h) >= 0.5)
    i = int(arriba[-1])
    if i + 1 >= len(h):
        return float("inf")
    return i + (abs(h[i]) - 0.5) / (abs(h[i]) - abs(h[i + 1]))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    s = ds.serie
    n = len(s)
    if n < 30:
        raise NoAplica(f"{n} datos, pide mínimo 30 para probar raíz unitaria y estimar reversión a la media.")

    # Log en series positivas que no son tasas (en tasas se usa nivel lineal tipo Vasicek)
    usar_log = ds.tipo != "tasa" and bool((s > 0).all())
    y = np.log(s.to_numpy(dtype=float)) if usar_log else s.to_numpy(dtype=float)

    if corregido:
        y = sin_calendario(pd.Series(y, index=s.index), ds.periodo).to_numpy(dtype=float)

    # Prueba ADF previa sobre el nivel con constante (equilibrio fijo de Hooke / OU)
    adf_stat, p_adf, lags_adf, _, _, _ = adfuller(y, regression="c", autolag="AIC")
    if p_adf >= 0.05:
        raise NoAplica(
            f"No rechaza raíz unitaria (ADF = {adf_stat:.2f}, p = {p_adf:.3f} ≥ 0.05): "
            f"no hay reversión a un equilibrio fijo."
        )

    # Ajuste AR(1) en escala estandarizada para estabilidad numérica
    mu_y = float(np.mean(y))
    sd_y = float(np.std(y, ddof=1))
    if sd_y <= 1e-12:
        raise NoAplica("Serie constante: no hay desvíos respecto al equilibrio.")
    z = (y - mu_y) / sd_y

    modelo = sm.OLS(z[1:], sm.add_constant(z[:-1], has_constant="add")).fit()
    c_z = float(modelo.params[0])
    phi = float(modelo.params[1])
    se_phi = float(modelo.bse[1])
    residuos = modelo.resid

    if not np.isfinite(phi) or not (0.0 < phi < 1.0):
        raise Falla(
            f"Persistencia AR(1) fuera de (0, 1) (φ = {phi:.3f}): no corresponde a reversión Ornstein-Uhlenbeck."
        )

    p_ar, PASOS = 1, 240
    if corregido:
        orden = min(range(1, 13), key=lambda q: _ajustar_ar(z, q, 12).bic)
        modelo = _ajustar_ar(z, orden, orden)
        p_ar, residuos, phis = orden, modelo.resid, np.asarray(modelo.params[1:], dtype=float)
        if np.max(np.abs(np.roots(np.r_[1.0, -phis]))) >= 1.0:
            raise Falla(f"El AR({p_ar}) no es estable: un choque no se apaga.")
        c_z, phi = float(modelo.params[0]), float(phis.sum())
        curva = _respuesta(phis, PASOS)

    theta = -float(np.log(phi)) if not corregido else float(np.log(2.0) / _media_vida(curva))
    vida_media = float(np.log(2.0) / theta)

    # Intervalo de confianza al 95% de la vida media a partir del IC de phi
    phi_lo = phi - 1.96 * se_phi
    phi_hi = phi + 1.96 * se_phi
    vm_lo = float(np.log(2.0) / (-np.log(phi_lo))) if phi_lo > 0.0 else 0.0
    vm_hi = float(np.log(2.0) / (-np.log(phi_hi))) if phi_hi < 1.0 else np.inf

    if corregido:   # con varios rezagos no hay fórmula: se remuestrean los residuos y se vuelve a estimar
        rng, vidas, curvas = np.random.default_rng(42), [], []
        for _ in range(300):
            zb = list(z[:p_ar])
            for e in rng.choice(residuos, len(z) - p_ar):
                zb.append(c_z + float(np.dot(phis, zb[-1 : -p_ar - 1 : -1])) + e)
            hb = _respuesta(np.asarray(_ajustar_ar(np.asarray(zb), p_ar, p_ar).params[1:], dtype=float), PASOS)
            curvas.append(hb)
            vidas.append(_media_vida(hb))
        vm_lo, vm_hi = (float(v) for v in np.quantile(vidas, [0.025, 0.975], method="nearest"))

    # Chequeo posterior: residuos sin estructura (Ljung-Box) y vida media identificable
    lag_lb = max(2, min(10, len(residuos) // 5))
    p_lb = float(acorr_ljungbox(residuos, lags=[lag_lb], return_df=True)["lb_pvalue"].iloc[0])
    if p_lb < 0.05:
        raise Falla(
            f"Residuos del AR({p_ar}) conservan autocorrelación (Ljung-Box lag {lag_lb}: p = {p_lb:.4f} < 0.05); "
            f"un resorte AR({p_ar}) no captura toda la dinámica."
        )
    if vida_media > n:
        raise Falla(
            f"Vida media estimada ({vida_media:.1f} periodos) supera el largo de la serie ({n}): reversión no identificable."
        )

    eq_y = mu_y + sd_y * (c_z / (1.0 - phi))
    eq_nivel = float(np.exp(eq_y)) if usar_log else float(eq_y)
    inflado = float(np.sum(curva ** 2)) if corregido else 1.0 / (1.0 - phi ** 2)
    sd_est_y = float(np.std(residuos, ddof=1) * sd_y * np.sqrt(inflado))
    banda_sup = float(np.exp(eq_y + sd_est_y)) if usar_log else float(eq_y + sd_est_y)
    banda_inf = float(np.exp(eq_y - sd_est_y)) if usar_log else float(eq_y - sd_est_y)

    unidad_t = {"D": "días", "MS": "meses", "QS": "trimestres"}.get(ds.frecuencia, "periodos")
    vm_hi_txt = f"{vm_hi:.1f}" if np.isfinite(vm_hi) else "∞"

    h_max = max(12, int(np.ceil(min(max(4.0 * vida_media, vida_media * 1.25), min(120, n)))))
    h_grid = np.arange(0, h_max + 1, dtype=float)
    dec_med = 100.0 * np.exp(-theta * h_grid)
    dec_lo = 100.0 * np.power(max(phi_lo, 1e-6), h_grid)
    dec_hi = 100.0 * np.power(min(phi_hi, 0.9999), h_grid)
    if corregido:
        dec_med = 100.0 * curva[: h_max + 1]
        dec_lo, dec_hi = 100.0 * np.quantile(np.asarray(curvas)[:, : h_max + 1], [0.025, 0.975], axis=0)

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2))
    ax1.plot(s.index, s.values, color=SERIES[0], lw=1.3, label="Serie observada")
    ax1.axhline(eq_nivel, color=SERIES[2], lw=1.5, ls="--", label=f"Equilibrio ({eq_nivel:.2f})")
    ax1.axhspan(banda_inf, banda_sup, color=SERIES[2], alpha=0.12, label="Banda ±1σ estacionaria")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(
        f"{ds.nombre}: revierte a {eq_nivel:.2f} {ds.unidad} con vida media de {vida_media:.1f} {unidad_t}"
    )
    ax1.legend(loc="upper left", ncol=2)
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    ax2.plot(h_grid, dec_med, color=SERIES[1], lw=1.8, label="Shock remanente (%)")
    ax2.fill_between(h_grid, dec_lo, dec_hi, color=SERIES[1], alpha=0.18, label="IC 95%")
    ax2.axhline(50.0, color=SERIES[4], lw=1.1, ls=":", label=f"Vida media = {vida_media:.1f} {unidad_t}")
    ax2.axvline(vida_media, color=SERIES[4], lw=1.1, ls=":")
    ax2.set_xlabel(f"Horizonte tras el desvío ({unidad_t})")
    ax2.set_ylabel("% del shock vigente")
    ax2.set_ylim(min(0.0, float(np.min(dec_lo)) * 1.05), max(105.0, float(np.max(dec_hi)) * 1.05))
    ax2.legend(loc="upper right")

    avisos = []
    if not np.isfinite(vm_hi):
        avisos.append("El extremo superior del IC 95% de φ toca 1: la vida media tiene cota superior abierta.")
    if corregido and curva.max() > 1.05:
        avisos.append(f"Antes de volver, el desvío crece: llega a {100 * curva.max():.0f}% del inicial a los {int(curva.argmax())} {unidad_t} y recién después baja.")
    if usar_log:
        avisos.append("Estimación en log-nivel; equilibrio y banda expresados en la unidad original.")

    titular = (
        f"Revierte al equilibrio ({eq_nivel:.2f} {ds.unidad}) con vida media de {vida_media:.1f} {unidad_t} "
        f"(IC 95%: {vm_lo:.1f}–{vm_hi_txt}; ADF p={p_adf:.3f})."
    )
    return {
        "titular": titular,
        "metricas": {
            "ADF p-valor": round(float(p_adf), 4),
            "Persistencia (φ)" if p_ar == 1 else f"Persistencia (suma de φ, AR{p_ar})": round(phi, 3),
            "Velocidad OU (θ)": round(theta, 4),
            "Vida media": f"{vida_media:.1f} {unidad_t}",
            "IC 95% vida media": f"[{vm_lo:.1f}, {vm_hi_txt}] {unidad_t}",
            f"Equilibrio ({ds.unidad})": round(eq_nivel, 2),
            "Ljung-Box residuos p": round(p_lb, 4),
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(s.index),
            "serie": _sub(s.values),
            "equilibrio": round(eq_nivel, 4),
            "phi": round(phi, 4),
            "theta": round(theta, 4),
            "vida_media": round(vida_media, 2),
            "ic_vida_media": [round(vm_lo, 2), round(vm_hi, 2) if np.isfinite(vm_hi) else None],
            "adf_p": round(float(p_adf), 5),
            "ljung_box_p": round(p_lb, 5),
            "horizonte": h_grid.tolist(),
            "decaimiento_pct": [round(float(v), 2) for v in dec_med],
        },
        "avisos": avisos,
    }
