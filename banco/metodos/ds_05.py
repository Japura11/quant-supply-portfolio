"""DS-05 · Gradient Boosting sobre variaciones con validación walk-forward."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.inspection import permutation_importance

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE, NoAporta

ID, NOMBRE = "DS-05", "Gradient Boosting"
ORIGEN = "scikit-learn GradientBoostingRegressor"
PREGUNTA = "¿Rezagos y calendario predicen mejor la próxima variación que repetir el último ciclo?"


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def _construir_features(y_ret: pd.Series, frecuencia: str, periodo: int) -> tuple[pd.DataFrame, pd.Series, pd.Series]:
    """Variables rezagadas (estrictamente pasadas) y calendario conocido sin fuga de información."""
    idx = y_ret.index
    cols: dict[str, pd.Series | np.ndarray] = {}
    if frecuencia == "MS":
        for k in (1, 2, 3, 6, 12):
            cols[f"rezago_{k}"] = y_ret.shift(k)
        cols["media_3m"] = y_ret.shift(1).rolling(3).mean()
        cols["desv_6m"] = y_ret.shift(1).rolling(6).std(ddof=1)
        mes = idx.month.to_numpy(dtype=float)
        cols["mes"] = mes
        cols["mes_sen"] = np.sin(2.0 * np.pi * mes / 12.0)
        cols["mes_cos"] = np.cos(2.0 * np.pi * mes / 12.0)
    elif frecuencia == "D":
        for k in (1, 2, 3, 5, 10, 21):
            cols[f"rezago_{k}"] = y_ret.shift(k)
        cols["media_5d"] = y_ret.shift(1).rolling(5).mean()
        cols["desv_21d"] = y_ret.shift(1).rolling(21).std(ddof=1)
        cols["dia_semana"] = idx.dayofweek.to_numpy(dtype=float)
        mes = idx.month.to_numpy(dtype=float)
        cols["mes_sen"] = np.sin(2.0 * np.pi * mes / 12.0)
        cols["mes_cos"] = np.cos(2.0 * np.pi * mes / 12.0)
    else:
        for k in (1, 2, max(3, periodo)):
            cols[f"rezago_{k}"] = y_ret.shift(k)
        cols["media_ciclo"] = y_ret.shift(1).rolling(max(2, periodo)).mean()
        cols["desv_ciclo"] = y_ret.shift(1).rolling(max(2, periodo)).std(ddof=1)
        cols["trimestre"] = idx.quarter.to_numpy(dtype=float)

    df_x = pd.DataFrame(cols, index=idx)
    sn = y_ret.shift(periodo)
    valido = df_x.notna().all(axis=1) & y_ret.notna() & sn.notna()
    return df_x.loc[valido], y_ret.loc[valido], sn.loc[valido]


def _nuevo_modelo() -> GradientBoostingRegressor:
    return GradientBoostingRegressor(
        n_estimators=80,
        max_depth=3,
        learning_rate=0.05,
        subsample=0.8,
        min_samples_leaf=6,
        random_state=42,
    )


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    n_total = len(ds.serie)
    if n_total < 100:
        raise NoAplica(f"{n_total} datos, pide mínimo 100 para entrenar Gradient Boosting con validación walk-forward.")

    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    y_ret = ds.retornos()
    df_x, y_s, sn_s = _construir_features(y_ret, ds.frecuencia, ds.periodo)
    n_ef = len(y_s)
    if n_ef < 50:
        raise NoAplica(f"Solo quedan {n_ef} filas completas tras crear rezagos (mínimo 50).")

    x_all = df_x.to_numpy(dtype=float)
    y_all = y_s.to_numpy(dtype=float)
    sn_all = sn_s.to_numpy(dtype=float)
    fechas = y_s.index
    nombres_x = list(df_x.columns)

    n_test = max(12, int(round(0.20 * n_ef)))
    split0 = n_ef - n_test
    y_tr0 = y_all[:split0]
    sd_tr0 = float(np.std(y_tr0, ddof=1))
    if sd_tr0 <= 1e-12:
        raise NoAplica("Las variaciones de entrenamiento son constantes (desviación = 0).")

    # Escala MASE: MAE in-sample del ingenuo estacional en el primer 80%
    p = ds.periodo
    escala = float(np.mean(np.abs(y_tr0[p:] - y_tr0[:-p]))) if len(y_tr0) > p else float(np.mean(np.abs(np.diff(y_tr0))))
    if escala <= 1e-12:
        escala = float(np.mean(np.abs(np.diff(y_tr0)))) or sd_tr0

    # Walk-forward expansivo sobre el último 20% (~10 reajustes para mantener < 30 s)
    paso = max(1, n_test // 10)
    pred_gb = np.empty(n_test, dtype=float)
    pred_media = np.empty(n_test, dtype=float)
    modelo_base = None
    mu_base, sd_base = 0.0, 1.0

    for offset in range(0, n_test, paso):
        ini = split0 + offset
        fin = min(n_ef, ini + paso)
        y_fit = y_all[:ini]
        mu_f = float(np.mean(y_fit))
        sd_f = float(np.std(y_fit, ddof=1)) or 1.0
        y_fit_std = (y_fit - mu_f) / sd_f

        modelo = _nuevo_modelo()
        modelo.fit(x_all[:ini], y_fit_std)
        pred_gb[offset : fin - split0] = modelo.predict(x_all[ini:fin]) * sd_f + mu_f
        pred_media[offset : fin - split0] = mu_f
        if offset == 0:
            modelo_base, mu_base, sd_base = modelo, mu_f, sd_f

    y_test = y_all[split0:]
    sn_test = sn_all[split0:]
    fechas_test = fechas[split0:]

    if not np.all(np.isfinite(pred_gb)) or float(np.std(pred_gb)) < 1e-6 * sd_tr0:
        raise Falla("Gradient Boosting colapsó a una predicción casi constante y no aprendió señal.")

    mae_gb = float(np.mean(np.abs(y_test - pred_gb)))
    mae_sn = float(np.mean(np.abs(y_test - sn_test)))
    mae_media = float(np.mean(np.abs(y_test - pred_media)))
    mase_gb = mae_gb / escala
    mase_sn = mae_sn / escala

    if mase_gb >= mase_sn:
        raise NoAporta(
            f"Gradient Boosting no vence al ingenuo estacional fuera de muestra: "
            f"MASE {mase_gb:.2f} vs {mase_sn:.2f} (MAE {mae_gb:.2f} vs {mae_sn:.2f} {unidad_ret})."
        )
    if mae_gb >= mae_media:
        raise NoAporta(
            f"Gradient Boosting no mejora a predecir la media histórica de variaciones: "
            f"MAE {mae_gb:.2f} vs {mae_media:.2f} {unidad_ret} (MASE {mase_gb:.2f} vs ingenuo estacional {mase_sn:.2f})."
        )

    # Importancia por permutación estrictamente en prueba (usando el modelo entrenado en el primer 80%)
    y_test_std = (y_test - mu_base) / sd_base
    perm = permutation_importance(
        modelo_base, x_all[split0:], y_test_std,
        n_repeats=15, scoring="neg_mean_absolute_error", random_state=42,
    )
    imp_mae = perm.importances_mean * sd_base
    orden = np.argsort(imp_mae)[::-1]
    top_n = min(6, len(nombres_x))
    top_vars = [nombres_x[i] for i in orden[:top_n]]
    top_vals = [float(imp_mae[i]) for i in orden[:top_n]]

    mejora_sn = 100.0 * (1.0 - mase_gb / mase_sn)
    mejora_media = 100.0 * (1.0 - mae_gb / mae_media)
    titular = (
        f"Reduce el error {mejora_sn:.1f}% frente al ingenuo estacional en walk-forward "
        f"(MASE {mase_gb:.2f} vs {mase_sn:.2f}); pesa más '{top_vars[0]}'."
    )

    # Figura: walk-forward en prueba (fechas reales) + importancia por permutación
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.2), gridspec_kw={"width_ratios": [1.45, 1.0]})
    ax1.plot(fechas_test, y_test, color=SUAVE, lw=1.1, alpha=0.8, label="Real")
    ax1.plot(fechas_test, pred_gb, color=SERIES[0], lw=1.9, label=f"Boosting (MASE {mase_gb:.2f})")
    ax1.plot(fechas_test, sn_test, color=SERIES[3], lw=1.0, ls="--", alpha=0.75, label=f"Ingenuo est. ({mase_sn:.2f})")
    ax1.axhline(0.0, color=BORDE, lw=0.8)
    loc = mdates.AutoDateLocator(minticks=4, maxticks=6)
    ax1.xaxis.set_major_locator(loc)
    ax1.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))
    ax1.set_ylabel(f"Variación ({unidad_ret})")
    ax1.set_title(f"Walk-forward (último 20%): baja el MAE {mejora_sn:.0f}% vs ingenuo est.")
    ax1.legend(loc="best")

    pos = np.arange(top_n)
    colores_bar = [SERIES[0] if v > 0 else SUAVE for v in top_vals]
    ax2.barh(pos, top_vals, color=colores_bar)
    ax2.axvline(0.0, color=BORDE, lw=0.8)
    ax2.set_yticks(pos)
    ax2.set_yticklabels(top_vars)
    ax2.invert_yaxis()
    ax2.set_xlabel(f"Aumento de MAE al permutar ({unidad_ret})")
    ax2.set_title("Variables que más aportaron en prueba")

    metricas = {
        "MASE Boosting": round(mase_gb, 3),
        "MASE ingenuo estacional": round(mase_sn, 3),
        "Mejora vs ingenuo est. (%)": round(mejora_sn, 1),
        "Mejora vs media histórica (%)": round(mejora_media, 1),
        f"MAE prueba ({unidad_ret})": round(mae_gb, 3),
        "Variable más influyente": top_vars[0],
        "Períodos en prueba": int(n_test),
    }
    datos = {
        "fechas_prueba": _sub([d.strftime("%Y-%m-%d") for d in fechas_test]),
        "real": _sub(np.round(y_test, 4).tolist()),
        "prediccion_gb": _sub(np.round(pred_gb, 4).tolist()),
        "ingenuo_estacional": _sub(np.round(sn_test, 4).tolist()),
        "importancia_variables": top_vars,
        "importancia_mae": [round(v, 4) for v in top_vals],
    }
    avisos = []
    if top_vals[0] <= 0.0:
        avisos.append("Ninguna variable mostró ganancia positiva clara al permutarla en la partición inicial.")
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
