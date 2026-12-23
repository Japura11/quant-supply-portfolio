"""QNT-01 · RSI, MACD y Bollinger: estrategia técnica fuera de muestra con costo."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO, NoAporta

ID, NOMBRE = "QNT-01", "RSI, MACD y Bollinger"
ORIGEN = "notebook 01_RSI_MACD_Demand/1_Finance_Concept"
PREGUNTA = "¿Superan las señales técnicas clásicas a comprar y mantener tras pagar costos?"

COSTO_OP = 0.001  # 0.1% por operación


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _rsi(s: pd.Series, periodo: int = 14) -> pd.Series:
    # Corrección sobre el notebook: usar gan/(gan+per) evita NaN cuando pérdida media = 0.
    delta = s.diff()
    gan = delta.clip(lower=0.0).ewm(alpha=1.0 / periodo, adjust=False, min_periods=periodo).mean()
    per = (-delta.clip(upper=0.0)).ewm(alpha=1.0 / periodo, adjust=False, min_periods=periodo).mean()
    denom = gan + per
    val = np.where(denom == 0.0, 50.0, 100.0 * gan / denom)
    return pd.Series(val, index=s.index).where(gan.notna() & per.notna())


def _sharpe(ret: pd.Series, anual: int) -> float:
    sd = float(ret.std(ddof=1))
    if not np.isfinite(sd) or sd <= 1e-12:
        return 0.0
    return float((float(ret.mean()) / sd) * np.sqrt(anual))


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    if ds.tipo != "precio":
        raise NoAplica(
            f"Serie tipo '{ds.tipo}': RSI, MACD y Bollinger solo aplican a precios o índices de mercado (tipo 'precio')."
        )
    s = ds.serie
    n = len(s)
    if n < 80:
        raise NoAplica(f"{n} datos, requiere al menos 80 para indicadores técnicos y prueba fuera de muestra.")
    if bool((s <= 0).any()):
        raise NoAplica("La serie contiene valores no positivos; no admite retornos de precio.")

    # Corrección sobre el notebook: anualización según frecuencia real y evaluación OOS con costo 0.1%.
    anual = 252 if ds.frecuencia == "D" else (12 if ds.frecuencia == "MS" else 4)

    rsi = _rsi(s, 14)
    macd = s.ewm(span=12, adjust=False).mean() - s.ewm(span=26, adjust=False).mean()
    macd_sig = macd.ewm(span=9, adjust=False).mean()
    bb_med = s.rolling(20, min_periods=20).mean()
    bb_std = s.rolling(20, min_periods=20).std(ddof=1)
    bb_sup = bb_med + 2.0 * bb_std
    bb_inf = bb_med - 2.0 * bb_std

    # Regla combinada causal: tendencia por MACD con filtro de extremos RSI + Bollinger.
    pos = (macd > macd_sig).astype(float)
    sobrevendido = (rsi < 30.0) & (s <= bb_inf)
    sobrecomprado = (rsi > 70.0) & (s >= bb_sup)
    pos = pos.where(~sobrevendido, 1.0)
    pos = pos.where(~sobrecomprado, 0.0)

    # Ejecución al periodo siguiente para evitar sesgo de anticipación.
    pos_exec = pos.shift(1).fillna(0.0)
    ret_simple = s.pct_change().fillna(0.0)

    corte = max(40, int(0.6 * n))
    if n - corte < 30:
        raise NoAplica(f"Solo {n - corte} periodos fuera de muestra; requiere al menos 30.")

    ret_oos = ret_simple.iloc[corte:]
    pos_oos = pos_exec.iloc[corte:]
    diff_oos = pos_oos.diff().fillna(float(pos_oos.iloc[0]))
    cambios_oos = diff_oos.abs()

    n_ops = int((cambios_oos > 0.0).sum())
    if n_ops == 0:
        raise Falla(
            f"La estrategia no ejecutó operaciones fuera de muestra (0 cambios en {len(ret_oos)} periodos)."
        )

    ret_est = pos_oos * ret_oos - COSTO_OP * cambios_oos
    sharpe_est = _sharpe(ret_est, anual)
    sharpe_bh = _sharpe(ret_oos, anual)
    if not (np.isfinite(sharpe_est) and np.isfinite(sharpe_bh)):
        raise Falla("Sharpe no finito al evaluar la estrategia fuera de muestra.")

    eq_est = 100.0 * (1.0 + ret_est).cumprod()
    eq_bh = 100.0 * (1.0 + ret_oos).cumprod()
    ret_tot_est = float(eq_est.iloc[-1] - 100.0)
    ret_tot_bh = float(eq_bh.iloc[-1] - 100.0)
    dd_est = float(((eq_est / eq_est.cummax()) - 1.0).min() * 100.0)
    dd_bh = float(((eq_bh / eq_bh.cummax()) - 1.0).min() * 100.0)
    pct_invertido = float(pos_oos.mean() * 100.0)

    if sharpe_est <= sharpe_bh:
        raise NoAporta(
            f"No supera a comprar y mantener fuera de muestra (costo 0.1%): "
            f"Sharpe estrategia = {sharpe_est:.2f} vs B&H = {sharpe_bh:.2f}; "
            f"retorno {ret_tot_est:+.1f}% vs {ret_tot_bh:+.1f}% en {n_ops} operaciones."
        )

    ventaja = ret_est - ret_oos
    t_vent = float(ventaja.mean() / (ventaja.std(ddof=1) / np.sqrt(len(ventaja)))) if ventaja.std(ddof=1) > 0 else 0.0
    if t_vent < 1.65:
        raise NoAporta(
            f"Ventaja no distinguible del azar (t = {t_vent:.2f}, pide 1.65): Sharpe {sharpe_est:.2f} vs {sharpe_bh:.2f}, "
            f"retorno {ret_tot_est:+.1f}% vs {ret_tot_bh:+.1f}% de comprar y mantener, {n_ops} operaciones."
        )

    s_oos = s.iloc[corte:]
    sup_oos = bb_sup.iloc[corte:]
    inf_oos = bb_inf.iloc[corte:]
    compras = diff_oos > 0.0
    ventas = diff_oos < 0.0

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.4), sharex=True)
    ax1.plot(eq_est.index, eq_est.values, color=SERIES[0], lw=1.8, label=f"Estrategia neta (Sharpe {sharpe_est:.2f})")
    ax1.plot(eq_bh.index, eq_bh.values, color=SUAVE, lw=1.3, ls="--", label=f"Comprar y mantener (Sharpe {sharpe_bh:.2f})")
    ax1.set_ylabel("Capital (base 100)")
    ax1.set_title(
        f"{ds.nombre}: señales superan a comprar y mantener fuera de muestra "
        f"(Sharpe {sharpe_est:.2f} vs {sharpe_bh:.2f})"
    )
    ax1.legend(loc="upper left")

    ax2.plot(s_oos.index, s_oos.values, color=TEXTO, lw=1.2, label="Precio")
    ax2.fill_between(s_oos.index, inf_oos.values, sup_oos.values, color=SERIES[1], alpha=0.14, label="Bandas Bollinger (20, 2σ)")
    if bool(compras.any()):
        ax2.scatter(s_oos.index[compras], s_oos.values[compras], color=SERIES[2], marker="^", s=34, zorder=5, label="Entrada")
    if bool(ventas.any()):
        ax2.scatter(s_oos.index[ventas], s_oos.values[ventas], color=SERIES[3], marker="v", s=34, zorder=5, label="Salida")
    ax2.set_ylabel(ds.unidad)
    ax2.legend(loc="upper left", ncol=2)
    ax2.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    avisos = [
        f"Evaluado fuera de muestra en el último 40% ({len(ret_oos)} periodos) con costo de 0.1% por cambio de posición.",
    ]
    if n_ops < 5:
        avisos.append(f"Pocas operaciones fuera de muestra ({n_ops}): la ventaja en Sharpe puede depender de pocos eventos.")

    titular = (
        f"Las señales técnicas superan a comprar y mantener tras costos (0.1%): "
        f"Sharpe {sharpe_est:.2f} vs {sharpe_bh:.2f} ({ret_tot_est:+.1f}% vs {ret_tot_bh:+.1f}%)."
    )
    return {
        "titular": titular,
        "metricas": {
            "Sharpe estrategia (OOS)": round(sharpe_est, 2),
            "Sharpe comprar y mantener": round(sharpe_bh, 2),
            "Retorno estrategia (%)": round(ret_tot_est, 1),
            "Retorno B&H (%)": round(ret_tot_bh, 1),
            "Drawdown máx. estrategia (%)": round(dd_est, 1),
            "Drawdown máx. B&H (%)": round(dd_bh, 1),
            "Operaciones (OOS)": n_ops,
            "Tiempo invertido (%)": round(pct_invertido, 1),
        },
        "figura": fig,
        "datos": {
            "fechas_oos": _sub(s_oos.index),
            "capital_estrategia": _sub(eq_est.values),
            "capital_bh": _sub(eq_bh.values),
            "precio_oos": _sub(s_oos.values),
            "bb_superior": _sub(sup_oos.values),
            "bb_inferior": _sub(inf_oos.values),
            "sharpe_estrategia": round(sharpe_est, 4),
            "sharpe_bh": round(sharpe_bh, 4),
            "operaciones": n_ops,
        },
        "avisos": avisos,
    }
