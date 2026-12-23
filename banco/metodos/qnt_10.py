"""QNT-10 · Backtest walk-forward: ventana expansiva ETS contra ingenuo estacional + Diebold-Mariano."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from scipy import stats
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO, NoAporta

ID, NOMBRE = "QNT-10", "Backtest walk-forward"
ORIGEN = "notebook 10_Backtesting_Framework/1_Finance_Backtesting + 00_Diagnostico/diagnostico/backtest.py"
PREGUNTA = "¿Supera un pronóstico ETS sencillo al ingenuo estacional en múltiples cortes históricos?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _ingenuo(hist: np.ndarray, h: int) -> np.ndarray:
    return np.repeat(float(hist[-1]), h)


def _ingenuo_estacional(hist: np.ndarray, h: int, periodo: int) -> np.ndarray:
    if periodo < 2 or len(hist) < periodo:
        return _ingenuo(hist, h)
    ciclo = hist[-periodo:]
    return np.array([float(ciclo[i % periodo]) for i in range(h)], dtype=float)


def _ajustar_ets(hist: np.ndarray, h: int, periodo: int, estacional: bool) -> tuple[np.ndarray, float, bool]:
    """Ajusta ETS en escala estandarizada para estabilidad numérica y devuelve (pronostico, aic, ok)."""
    mu = float(np.mean(hist))
    sd = float(np.std(hist, ddof=1))
    if not np.isfinite(sd) or sd <= 1e-12:
        return _ingenuo(hist, h), np.inf, False
    z = (hist - mu) / sd
    usar_est = estacional and periodo >= 2 and len(z) >= 2 * periodo
    try:
        modelo = ExponentialSmoothing(
            z,
            trend="add",
            damped_trend=True,
            seasonal="add" if usar_est else None,
            seasonal_periods=periodo if usar_est else None,
            initialization_method="estimated",
        )
        ajuste = modelo.fit(optimized=True)
        pred_z = np.asarray(ajuste.forecast(h), dtype=float)
    except Exception:
        return _ingenuo(hist, h), np.inf, False
    pred = pred_z * sd + mu
    ok = bool(np.all(np.isfinite(pred)) and np.isfinite(ajuste.aic))
    return pred, float(ajuste.aic), ok


def _diebold_mariano(err_base: np.ndarray, err_mod: np.ndarray, h: int) -> tuple[float, float]:
    """Prueba de Diebold-Mariano con varianza de largo plazo Newey-West y corrección HLN (una cola: modelo < base)."""
    d = np.abs(err_base) - np.abs(err_mod)  # > 0 favorece al modelo
    n = len(d)
    d_bar = float(np.mean(d))
    dc = d - d_bar
    gamma0 = float(np.dot(dc, dc)) / n
    lrv = gamma0
    max_lag = max(0, h - 1)
    for lag in range(1, max_lag + 1):
        peso = 1.0 - lag / (max_lag + 1)
        gam = float(np.dot(dc[lag:], dc[:-lag])) / n
        lrv += 2.0 * peso * gam
    if lrv <= 1e-16:
        lrv = gamma0
    if lrv <= 1e-16:
        return 0.0, 1.0
    dm_raw = d_bar / np.sqrt(lrv / n)
    factor_hln = (n + 1.0 - 2.0 * h + (h * (h - 1.0)) / n) / n
    hln = np.sqrt(factor_hln) if factor_hln > 0.0 else 1.0
    dm = float(dm_raw * hln)
    pval = float(1.0 - stats.t.cdf(dm, df=n - 1))
    return dm, pval


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    # Corrección sobre el notebook: en vez de np.roll(sig, 1) (fuga circular), se usa walk-forward expansivo
    # sin fuga de datos evaluando pronósticos con MASE por origen y prueba de Diebold-Mariano.
    s = ds.serie
    datos = s.to_numpy(dtype=float)
    n = len(datos)

    if ds.frecuencia == "MS":
        h, k_obj, unidad_h = 6, 10, "meses"
    elif ds.frecuencia == "QS":
        h, k_obj, unidad_h = 4, 8, "trimestres"
    else:
        h, k_obj, unidad_h = 10, 12, "días"

    min_train = max(3 * ds.periodo, 24)
    k = k_obj
    while k > 4 and n - k * h < min_train:
        k -= 1
    if n - k * h < min_train:
        raise NoAplica(
            f"{n} datos insuficientes para backtest walk-forward "
            f"(requiere al menos {min_train + 4 * h} para 4 orígenes de horizonte {h})."
        )

    # Selección de estacionalidad ETS por AIC SOLO en el primer corte de entrenamiento (sin fuga).
    corte_ini = n - k * h
    hist_ini = datos[:corte_ini]
    puede_est = ds.periodo in (12, 4) and len(hist_ini) >= 3 * ds.periodo
    _, aic_no, ok_no = _ajustar_ets(hist_ini, h, ds.periodo, estacional=False)
    usar_est = False
    if puede_est:
        _, aic_si, ok_si = _ajustar_ets(hist_ini, h, ds.periodo, estacional=True)
        if not ok_no and not ok_si:
            raise Falla("ETS no logró converger en la ventana inicial de entrenamiento.")
        if ok_si and (not ok_no or aic_si + 2.0 < aic_no):
            usar_est = True
    elif not ok_no:
        raise Falla("ETS no logró converger en la ventana inicial de entrenamiento.")

    nombre_ets = "ETS(A,Ad,A)" if usar_est else "ETS(A,Ad,N)"
    desfase_mase = ds.periodo if ds.periodo in (12, 4) else 1

    mase_ets_v, mase_snaive_v, mase_naive_v = [], [], []
    fechas_origen = []
    idx_oos, y_oos_l, p_ets_l, p_sn_l, p_nv_l = [], [], [], [], []
    fallos_ets = 0

    for j in range(k, 0, -1):
        corte = n - j * h
        hist = datos[:corte]
        real = datos[corte: corte + h]
        fechas_origen.append(s.index[corte])

        escala = float(np.mean(np.abs(hist[desfase_mase:] - hist[:-desfase_mase])))
        if not np.isfinite(escala) or escala <= 1e-12:
            escala = float(np.std(hist, ddof=1)) or 1.0

        p_ets, _, ok = _ajustar_ets(hist, h, ds.periodo, estacional=usar_est)
        if not ok:
            fallos_ets += 1
            p_ets = _ingenuo(hist, h)
        p_sn = _ingenuo_estacional(hist, h, ds.periodo)
        p_nv = _ingenuo(hist, h)

        mase_ets_v.append(float(np.mean(np.abs(real - p_ets)) / escala))
        mase_snaive_v.append(float(np.mean(np.abs(real - p_sn)) / escala))
        mase_naive_v.append(float(np.mean(np.abs(real - p_nv)) / escala))

        idx_oos.extend(s.index[corte: corte + h])
        y_oos_l.append(real)
        p_ets_l.append(p_ets)
        p_sn_l.append(p_sn)
        p_nv_l.append(p_nv)

    if fallos_ets > 0:
        raise Falla(f"{nombre_ets} falló o produjo valores no finitos en {fallos_ets} de {k} orígenes.")

    y_oos = np.concatenate(y_oos_l)
    pred_ets = np.concatenate(p_ets_l)
    pred_sn = np.concatenate(p_sn_l)
    pred_nv = np.concatenate(p_nv_l)

    mase_ets = float(np.mean(mase_ets_v))
    mase_sn = float(np.mean(mase_snaive_v))
    mase_nv = float(np.mean(mase_naive_v))

    # Vara honesta: compara contra el mejor entre ingenuo estacional e ingenuo simple.
    if mase_sn <= mase_nv:
        nombre_base, mase_base, mase_base_v, pred_base = "ingenuo estacional", mase_sn, mase_snaive_v, pred_sn
    else:
        nombre_base, mase_base, mase_base_v, pred_base = "ingenuo", mase_nv, mase_naive_v, pred_nv

    dm_stat, p_dm = _diebold_mariano(y_oos - pred_base, y_oos - pred_ets, h=h)
    pct_ganadas = float(np.mean(np.array(mase_ets_v) < np.array(mase_base_v)) * 100.0)
    mejora_pct = (1.0 - mase_ets / mase_base) * 100.0 if mase_base > 0 else 0.0

    if mase_ets >= mase_base or p_dm >= 0.05:
        raise NoAporta(
            f"{nombre_ets} no supera de forma significativa al {nombre_base} en {k} orígenes (h={h} {unidad_h}): "
            f"MASE ETS = {mase_ets:.2f} vs {nombre_base} = {mase_base:.2f} "
            f"(ing. estacional = {mase_sn:.2f}, ingenuo = {mase_nv:.2f}); "
            f"DM = {dm_stat:.2f}, p = {p_dm:.3f}; gana en {pct_ganadas:.0f}% de orígenes."
        )

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.5), gridspec_kw={"height_ratios": [1.3, 1.0]})
    ax1.plot(idx_oos, y_oos, color=TEXTO, lw=1.4, label="Real")
    ax1.plot(idx_oos, pred_ets, color=SERIES[0], lw=1.6, label=f"{nombre_ets} (MASE {mase_ets:.2f})")
    ax1.plot(idx_oos, pred_base, color=SUAVE, lw=1.2, ls="--", label=f"{nombre_base.capitalize()} (MASE {mase_base:.2f})")
    for f_or in fechas_origen:
        ax1.axvline(f_or, color=BORDE, lw=0.7, ls=":")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(
        f"{ds.nombre}: {nombre_ets} baja el error {mejora_pct:.1f}% vs {nombre_base} "
        f"(MASE {mase_ets:.2f}, DM p={p_dm:.3f})"
    )
    ax1.legend(loc="upper left", ncol=2)
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    pos_x = np.arange(k)
    ancho = 0.38
    ax2.bar(pos_x - ancho / 2, mase_ets_v, width=ancho, color=SERIES[0], label=nombre_ets)
    ax2.bar(pos_x + ancho / 2, mase_base_v, width=ancho, color=SUAVE, alpha=0.8, label=nombre_base.capitalize())
    ax2.axhline(1.0, color=SERIES[3], lw=1.0, ls="--")
    etiq_or = [f"{f:%d/%m/%y}" if ds.frecuencia == "D" else f"{f:%Y-%m}" for f in fechas_origen]
    ax2.set_xticks(pos_x)
    ax2.set_xticklabels(etiq_or, rotation=30, ha="right", fontsize=8)
    ax2.set_ylabel("MASE por origen")
    ax2.legend(loc="upper right", ncol=2)

    avisos = [
        f"Ventana expansiva con {k} orígenes no traslapados de horizonte h = {h} {unidad_h} "
        f"(comparado contra el ingenuo más fuerte: {nombre_base}).",
    ]
    if pct_ganadas < 60.0:
        avisos.append(
            f"Aunque el error promedio mejora significativamente (DM p = {p_dm:.3f}), "
            f"ETS solo gana en {pct_ganadas:.0f}% de los orígenes individuales."
        )

    titular = (
        f"{nombre_ets} reduce el error en {mejora_pct:.1f}% frente al {nombre_base} en {k} cortes históricos "
        f"(MASE {mase_ets:.2f} vs {mase_base:.2f}; Diebold-Mariano p={p_dm:.3f})."
    )
    return {
        "titular": titular,
        "metricas": {
            f"MASE {nombre_ets}": round(mase_ets, 3),
            "MASE ingenuo estacional": round(mase_sn, 3),
            "MASE ingenuo simple": round(mase_nv, 3),
            f"Mejora vs {nombre_base} (%)": round(mejora_pct, 1),
            "Diebold-Mariano (p-valor)": f"{dm_stat:.2f} (p={p_dm:.3f})",
            "Orígenes ganados (%)": round(pct_ganadas, 1),
            "Orígenes × horizonte": f"{k} × {h} {unidad_h}",
        },
        "figura": fig,
        "datos": {
            "fechas_oos": _sub(idx_oos),
            "real_oos": _sub(y_oos),
            "pred_ets": _sub(pred_ets),
            "pred_base": _sub(pred_base),
            "fechas_origen": fechas_origen,
            "mase_ets_origen": [round(x, 4) for x in mase_ets_v],
            "mase_base_origen": [round(x, 4) for x in mase_base_v],
            "modelo": nombre_ets,
            "baseline": nombre_base,
            "dm_stat": round(dm_stat, 4),
            "p_dm": round(p_dm, 5),
        },
        "avisos": avisos,
    }
