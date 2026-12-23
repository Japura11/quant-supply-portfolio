"""QNT-06 · Exponente de Hurst por DFA con banda nula por barajado."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter, NullFormatter
import numpy as np
import pandas as pd
from scipy import stats

from nucleo import BORDE, Dataset, FONDO, Falla, NoAplica, SERIES, SUAVE, TEXTO, sin_calendario

ID, NOMBRE = "QNT-06", "Hurst · memoria"
ORIGEN = "notebook 06_Hurst_Exponent/1_Finance_Concept_Hurst_Exponent"
PREGUNTA = "¿Los movimientos se sostienen, se corrigen o no tienen memoria?"

REMEDIO = ("el patrón de calendario se quita con medianas y los meses extremos se recortan a 5 desviaciones robustas, "
           "para que 2020 no domine la escala")
MIN_OBS = 100
N_PERM = 200
R2_MIN = 0.95


def _unidad_tiempo(freq: str) -> str:
    return {"D": "días", "MS": "meses", "QS": "trimestres"}.get(freq, "periodos")


def _escalas_dfa(n: int) -> np.ndarray:
    min_n = 8 if n < 250 else 10
    max_n = n // 4
    ns = np.unique(np.round(np.logspace(np.log10(min_n), np.log10(max_n), 16)).astype(int))
    return ns[(ns >= min_n) & (ns <= max_n)]


def _precomputar_dfa(ns: np.ndarray) -> list[tuple[int, np.ndarray, float]]:
    salida = []
    for w in ns:
        wi = int(w)
        t = np.arange(wi, dtype=float) - 0.5 * (wi - 1)
        salida.append((wi, t, float(np.dot(t, t))))
    return salida


def _fluctuaciones_dfa(x: np.ndarray, precomp: list[tuple[int, np.ndarray, float]]) -> np.ndarray:
    """DFA orden 1 vectorizado (pasada adelante y atrás para no perder la cola)."""
    y = np.cumsum(x - float(np.mean(x)))
    n = len(y)
    f_vals = np.empty(len(precomp), dtype=float)
    for i, (w, t, denom) in enumerate(precomp):
        segs = n // w
        if segs < 2:
            f_vals[i] = np.nan
            continue
        bf = y[: segs * w].reshape(segs, w)
        if n % w != 0:
            bb = y[n - segs * w :].reshape(segs, w)
            bloques = np.vstack((bf, bb))
        else:
            bloques = bf
        medias = bloques.mean(axis=1, keepdims=True)
        pend = (bloques @ t)[:, None] / denom
        res = bloques - medias - pend * t[None, :]
        f_vals[i] = float(np.sqrt(np.mean(res * res)))
    return f_vals


def _ajustar_dfa(x: np.ndarray, ns: np.ndarray, precomp: list[tuple[int, np.ndarray, float]]):
    """Ajuste log-log DFA.

    Corrección al notebook: filtra ns y F con la misma máscara booleana (el notebook
    recortaba ns[:len(F)] y desalineaba escalas si había valores no positivos).
    """
    f_vals = _fluctuaciones_dfa(x, precomp)
    mask = np.isfinite(f_vals) & (f_vals > 0.0)
    ns_c, f_c = ns[mask], f_vals[mask]
    if len(ns_c) < 4:
        return np.nan, np.nan, np.nan, ns_c, f_c
    reg = stats.linregress(np.log(ns_c), np.log(f_c))
    return float(reg.slope), float(reg.intercept), float(reg.rvalue ** 2), ns_c, f_c


def _submuestrear(n: int, maximo: int = 250) -> np.ndarray:
    if n <= maximo:
        return np.arange(n, dtype=int)
    return np.unique(np.linspace(0, n - 1, maximo, dtype=int))


def _formatear_fechas(ax) -> None:
    loc = mdates.AutoDateLocator(minticks=4, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    r = ds.retornos()
    n = len(r)
    if n < MIN_OBS:
        raise NoAplica(f"{n} retornos, pide al menos {MIN_OBS} datos para DFA.")

    desestac = ds.periodo in (4, 12)
    if ds.periodo == 12:
        x = r - r.groupby(r.index.month).transform("mean")
    elif ds.periodo == 4:
        x = r - r.groupby(r.index.quarter).transform("mean")
    else:
        x = r.copy()

    if corregido:
        x = sin_calendario(r, ds.periodo)
        centro = float(x.median())
        tope = 5.0 * 1.4826 * float((x - centro).abs().median())
        x = x.clip(centro - tope, centro + tope)

    x_arr = x.to_numpy(dtype=float)
    std_x = float(np.std(x_arr, ddof=0))
    if not np.isfinite(std_x) or std_x <= 0:
        raise NoAplica("Serie constante tras quitar el ciclo estacional.")

    ns = _escalas_dfa(n)
    precomp = _precomputar_dfa(ns)
    H, intercepto, r2, ns_c, f_c = _ajustar_dfa(x_arr, ns, precomp)
    if not np.isfinite(H) or not np.isfinite(r2):
        raise Falla("No se pudo estimar la pendiente log-log del DFA.")
    if r2 <= R2_MIN:
        raise Falla(
            f"Ajuste log-log DFA poco lineal: R² = {r2:.3f} (se exige > {R2_MIN:.2f}); H = {H:.3f} no es confiable."
        )

    # Intervalo de confianza nulo por barajado (200 permutaciones)
    rng = np.random.default_rng(42)
    precomp_c = _precomputar_dfa(ns_c)
    log_n = np.log(ns_c.astype(float))
    ln_c = log_n - float(np.mean(log_n))
    ln_den = float(np.dot(ln_c, ln_c))

    h_perms = np.empty(N_PERM, dtype=float)
    for i in range(N_PERM):
        x_p = rng.permutation(x_arr)
        f_p = _fluctuaciones_dfa(x_p, precomp_c)
        if np.all(f_p > 0.0) and np.all(np.isfinite(f_p)):
            h_perms[i] = float(np.dot(ln_c, np.log(f_p)) / ln_den)
        else:
            hp, _, _, _, _ = _ajustar_dfa(x_p, ns_c, precomp_c)
            h_perms[i] = hp

    h_perms = h_perms[np.isfinite(h_perms)]
    if len(h_perms) < N_PERM // 2:
        raise Falla("Fallaron demasiadas permutaciones del barajado DFA.")

    ic_lo, ic_hi = [float(v) for v in np.percentile(h_perms, [2.5, 97.5])]
    h_nulo = float(np.mean(h_perms))
    p_val = float((np.sum(np.abs(h_perms - h_nulo) >= abs(H - h_nulo)) + 1) / (len(h_perms) + 1))

    if H > ic_hi:
        tipo_mem = "persistente"
        titular = (
            f"{ds.nombre}: serie persistente (H = {H:.2f}, sobre el azar [{ic_lo:.2f}–{ic_hi:.2f}]); "
            "los movimientos tienden a sostenerse."
        )
        titulo_fig = f"{ds.nombre}: persistente (H = {H:.2f} > banda de azar [{ic_lo:.2f}, {ic_hi:.2f}])"
    elif H < ic_lo:
        tipo_mem = "reversión"
        titular = (
            f"{ds.nombre}: reversión a la media (H = {H:.2f}, bajo el azar [{ic_lo:.2f}–{ic_hi:.2f}]); "
            "los picos tienden a corregirse."
        )
        titulo_fig = f"{ds.nombre}: reversión a la media (H = {H:.2f} < azar [{ic_lo:.2f}, {ic_hi:.2f}])"
    else:
        tipo_mem = "sin memoria"
        titular = (
            f"{ds.nombre}: sin memoria (H = {H:.2f}, dentro del azar [{ic_lo:.2f}–{ic_hi:.2f}]); "
            "los cambios pasados no anticipan dirección."
        )
        titulo_fig = f"{ds.nombre}: sin memoria (H = {H:.2f}, dentro del azar [{ic_lo:.2f}, {ic_hi:.2f}])"

    avisos: list[str] = []
    if H > 1:
        avisos.append(f"H = {H:.2f} supera 1: además de memoria, la serie tiene tramos de tendencia (no es estacionaria).")
    if n < 250:
        avisos.append(f"Muestra moderada ({n} datos): el intervalo de barajado es más amplio.")

    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    u_tiempo = _unidad_tiempo(ds.frecuencia)
    etq_y = f"Variación desestac. ({unidad_ret})" if desestac else f"Variación ({unidad_ret})"

    # Figura: serie analizada con fechas reales + escalamiento log-log DFA frente a banda de barajado
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2), gridspec_kw={"height_ratios": [1.1, 1.6]})
    ax1.plot(x.index, x_arr, color=SERIES[1], lw=0.95)
    ax1.axhline(0.0, color=BORDE, lw=0.8)
    ax1.set_title(titulo_fig)
    ax1.set_ylabel(etq_y)
    _formatear_fechas(ax1)

    f_fit = np.exp(intercepto + H * log_n)
    ln_mid = float(np.mean(log_n))
    lf_mid = intercepto + H * ln_mid
    f_lo = np.exp(lf_mid + ic_lo * (log_n - ln_mid))
    f_hi = np.exp(lf_mid + ic_hi * (log_n - ln_mid))

    ax2.fill_between(
        ns_c, np.minimum(f_lo, f_hi), np.maximum(f_lo, f_hi),
        color=SUAVE, alpha=0.22, label=f"Azar 95% (200 barajados): [{ic_lo:.2f}, {ic_hi:.2f}]",
    )
    ax2.plot(ns_c, f_fit, color=SERIES[0], lw=2.0, label=f"Ajuste DFA: H = {H:.3f} (R² = {r2:.3f})")
    ax2.scatter(ns_c, f_c, color=SERIES[2], s=32, zorder=4, label="Fluctuación F(n)")
    ax2.set_xscale("log")
    ax2.set_yscale("log")
    ticks_x = np.unique(ns_c[np.linspace(0, len(ns_c) - 1, min(6, len(ns_c)), dtype=int)])
    ax2.set_xticks(ticks_x)
    ax2.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{int(round(v))}"))
    ax2.xaxis.set_minor_formatter(NullFormatter())
    y_min_p = float(min(np.min(f_c), np.min(f_lo), np.min(f_hi)))
    y_max_p = float(max(np.max(f_c), np.max(f_lo), np.max(f_hi)))
    if y_max_p > y_min_p > 0:
        ax2.set_yticks(np.geomspace(y_min_p, y_max_p, 5))
    ax2.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.3g}"))
    ax2.yaxis.set_minor_formatter(NullFormatter())
    ax2.set_xlabel(f"Escala n ({u_tiempo})")
    ax2.set_ylabel(f"Fluctuación F(n) ({unidad_ret})")
    ax2.set_title("Escalamiento DFA frente a permutaciones aleatorias", fontsize=9.5, color=SUAVE)
    ax2.legend(loc="upper left")

    idx_sub = _submuestrear(n, 250)
    metricas = {
        "Hurst (DFA)": round(H, 3),
        "IC 95% barajado": f"[{ic_lo:.3f}, {ic_hi:.3f}]",
        "R² log-log": round(r2, 4),
        "Diagnóstico": tipo_mem.capitalize(),
        "p-valor barajado": round(p_val, 3),
        "Observaciones": n,
    }
    datos = {
        "escalas": [int(v) for v in ns_c],
        "fluctuaciones": [round(float(v), 5) for v in f_c],
        "pendiente": round(H, 4),
        "intercepto": round(intercepto, 4),
        "r2": round(r2, 4),
        "intervalo_barajado": [round(ic_lo, 4), round(ic_hi, 4)],
        "media_barajado": round(h_nulo, 4),
        "p_valor": round(p_val, 4),
        "clasificacion": tipo_mem,
        "desestacionalizado": desestac,
        "fechas": [str(pd.Timestamp(x.index[i]).date()) for i in idx_sub],
        "serie": [round(float(x_arr[i]), 4) for i in idx_sub],
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
