"""PHY-04 · Bass: difusión de innovaciones y validación de curva S de adopción."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import curve_fit

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "PHY-04", "Bass · adopción"
ORIGEN = "notebook 04_BASS (difusión de innovaciones, curva S acumulada)"
PREGUNTA = "¿Sigue la serie una curva de adopción en S con punto de inflexión y saturación?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _bass_acum(t: np.ndarray, p: float, q: float, m: float) -> np.ndarray:
    e = np.exp(-(p + q) * t)
    return m * (1.0 - e) / (1.0 + (q / p) * e)


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    s = ds.serie
    n = len(s)
    if n < 20:
        raise NoAplica(f"{n} datos, pide mínimo 20 periodos para identificar una curva S de adopción.")

    y = s.to_numpy(dtype=float)
    if np.any(y <= 0):
        raise NoAplica("Contiene valores no positivos: Bass exige adopciones o ventas positivas por periodo.")

    # Evidencia numérica de curva S sobre el acumulado normalizado F(t) en [0, 1]
    acum = np.cumsum(y)
    f_norm = acum / float(acum[-1])
    ventana = max(3, min(12, n // 10))
    kernel = np.ones(ventana) / ventana
    suave = np.convolve(y, kernel, mode="same")
    # Corregir extremos de la media móvil
    k_borde = ventana // 2
    if k_borde > 0:
        suave[:k_borde] = float(np.mean(y[:ventana]))
        suave[-k_borde:] = float(np.mean(y[-ventana:]))

    idx_pico = int(np.argmax(suave))
    pos_pico = idx_pico / float(n - 1)
    tramo = max(3, n // 5)
    tasa_inicio = float(np.mean(y[:tramo]))
    tasa_pico = float(suave[idx_pico])
    tasa_final = float(np.mean(y[-tramo:]))
    razon_despegue = tasa_pico / tasa_inicio if tasa_inicio > 0 else 0.0
    razon_saturacion = tasa_final / tasa_pico if tasa_pico > 0 else 1.0

    # 1) Tipo de serie: precios, tasas e índices macro no son adopciones acumulables
    if ds.tipo != "flujo":
        raise NoAplica(
            f"Serie macro de tipo '{ds.tipo}' ({ds.nombre}), no adopciones acumuladas; "
            f"además el acumulado normalizado no satura (pico en {pos_pico*100:.0f}% de la muestra, "
            f"ritmo final/pico = {razon_saturacion:.2f})."
        )

    # 2) Comprobación geométrica de punto de inflexión interior y saturación real
    sin_inflexion = not (0.15 <= pos_pico <= 0.85) or razon_despegue < 1.30
    sin_saturacion = razon_saturacion > 0.70
    if sin_inflexion or sin_saturacion:
        raise NoAplica(
            f"El acumulado normalizado no forma una curva S de adopción: "
            f"pico de ritmo en {pos_pico*100:.0f}% del periodo, despegue pico/inicio = {razon_despegue:.2f}x "
            f"(pide ≥1.30x) y cierre final/pico = {razon_saturacion:.2f} (pide ≤0.70 para saturación)."
        )

    # Ajuste Bass sobre el acumulado normalizado (escala [0, 1] para que el optimizador avance bien)
    t_norm = np.linspace(1.0 / n, 1.0, n)
    p0 = [0.05, 3.0, 1.15]
    try:
        params, _ = curve_fit(
            _bass_acum,
            t_norm,
            f_norm,
            p0=p0,
            bounds=([1e-4, 1e-4, 0.95], [10.0, 40.0, 5.0]),
            maxfev=10000,
        )
    except Exception as exc:
        raise Falla(f"El ajuste no lineal de Bass no convergió: {exc}") from exc

    p_hat, q_hat, m_norm = [float(v) for v in params]
    mov = float(np.max(np.abs(params - np.array(p0))))
    if mov < 1e-4 or not np.all(np.isfinite(params)):
        raise Falla("El optimizador de Bass no se movió del punto de partida.")

    f_pred = _bass_acum(t_norm, p_hat, q_hat, m_norm)
    ss_res = float(np.sum((f_norm - f_pred) ** 2))
    ss_tot = float(np.sum((f_norm - np.mean(f_norm)) ** 2))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0
    if r2 < 0.90 or q_hat <= p_hat:
        raise Falla(
            f"Ajuste Bass insuficiente: R² = {r2:.3f} (pide ≥0.90), p = {p_hat/n:.4f}, q = {q_hat/n:.4f}."
        )

    # Escalar parámetros de vuelta a periodos originales
    p_per = p_hat / n
    q_per = q_hat / n
    m_total = m_norm * float(acum[-1])
    t_pico_est = float(np.log(q_per / p_per) / (p_per + q_per))
    saturacion_pct = 100.0 * float(acum[-1]) / m_total
    acum_pred = f_pred * float(acum[-1])

    fig, ax = plt.subplots(figsize=(9, 4.2))
    ax.plot(s.index, acum, color=SERIES[0], lw=1.6, label="Acumulado observado")
    ax.plot(s.index, acum_pred, color=SERIES[3], lw=1.6, ls="--", label=f"Curva Bass (R²={r2:.3f})")
    ax.axhline(m_total, color=SERIES[4], lw=1.1, ls=":", label=f"Techo M = {m_total:,.0f}")
    ax.set_ylabel(f"Acumulado ({ds.unidad})")
    ax.set_title(f"{ds.nombre}: adopción al {saturacion_pct:.0f}% del techo M (pico en periodo {t_pico_est:.1f})")
    ax.legend(loc="upper left")
    ax.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    titular = (
        f"Curva S ajustada (R²={r2:.3f}): mercado al {saturacion_pct:.0f}% del potencial M={m_total:,.0f} "
        f"y razón imitación/innovación q/p={q_per/p_per:.1f}."
    )
    return {
        "titular": titular,
        "metricas": {
            "Innovación (p)": round(p_per, 5),
            "Imitación (q)": round(q_per, 4),
            "Razón q/p": round(q_per / p_per, 2),
            "Saturación actual (%)": round(saturacion_pct, 1),
            "Periodo de pico t*": round(t_pico_est, 1),
            "R² acumulado": round(r2, 4),
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(s.index),
            "acumulado": _sub(acum),
            "ajuste_bass": _sub(acum_pred),
            "p": round(p_per, 6),
            "q": round(q_per, 5),
            "M": round(m_total, 2),
            "r2": round(r2, 4),
        },
        "avisos": [],
    }
