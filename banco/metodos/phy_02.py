"""PHY-02 · Péndulos acoplados (PCA): modos normales de las 7 series mensuales BCRP."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "PHY-02", "Péndulos acoplados · PCA"
ORIGEN = "notebook 02_PENDULUM (modos normales / PCA sobre retornos mensuales)"
PREGUNTA = "¿Cuántos modos colectivos independientes explican el movimiento conjunto del panel mensual?"

ETIQUETAS = {
    "pbi_mensual": "PBI mensual",
    "produccion_manufacturera": "Manufactura",
    "tipo_cambio": "Tipo cambio",
    "ipc_lima": "IPC Lima",
    "tasa_interbancaria": "Tasa interb.",
    "cobre_lme": "Cobre LME",
    "importaciones_fob": "Importaciones",
}


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    if ds.id != "pbi_mensual":
        raise NoAplica("Método de panel: se corre una vez con las 7 series mensuales; ver la celda PBI mensual")

    mensuales = [d for d in panel.values() if d.frecuencia == "MS"]
    if len(mensuales) < 3:
        raise NoAplica(f"Solo {len(mensuales)} series mensuales en el panel; pide al menos 3.")

    df_ret = pd.DataFrame({d.id: d.retornos() for d in mensuales}).dropna()
    n, p = df_ret.shape
    if n < 36:
        raise NoAplica(f"Solo {n} meses alineados entre las {p} series mensuales; pide mínimo 36.")

    # Prueba de esfericidad de Bartlett: confirma si existe acoplamiento real
    corr = df_ret.corr().to_numpy(dtype=float)
    tri_sup = corr[np.triu_indices(p, k=1)]
    corr_abs_media = float(np.mean(np.abs(tri_sup)))
    det_corr = float(np.linalg.det(corr))
    if det_corr > 1e-15:
        chi2_stat = -(n - 1.0 - (2.0 * p + 5.0) / 6.0) * np.log(det_corr)
        gl = p * (p - 1) // 2
        p_bartlett = float(1.0 - stats.chi2.cdf(chi2_stat, gl))
    else:
        p_bartlett = 0.0

    if p_bartlett >= 0.05:
        raise NoAplica(
            f"Sin acoplamiento significativo entre las {p} series mensuales "
            f"(Bartlett p = {p_bartlett:.3f}, |r| medio = {corr_abs_media:.2f})."
        )

    # Estandarización para igualar escalas (índices, precios, tasas y flujos)
    X = StandardScaler().fit_transform(df_ret.to_numpy(dtype=float))
    pca = PCA().fit(X)
    scores = pca.transform(X)
    cargas = pca.components_.copy()  # (p, p)
    autovalores = pca.explained_variance_.copy()
    var_exp = pca.explained_variance_ratio_.copy()

    # Signo determinista: la carga mayor en magnitud apunta en positivo
    for k in range(p):
        if cargas[k, int(np.argmax(np.abs(cargas[k])))] < 0:
            cargas[k] *= -1.0
            scores[:, k] *= -1.0

    # Chequeos posteriores al ajuste: ortogonalidad y energía del primer modo normal
    err_orto = float(np.max(np.abs(cargas @ cargas.T - np.eye(p))))
    if not np.all(np.isfinite(scores)) or err_orto > 1e-5:
        raise Falla(f"Descomposición PCA inestable (error de ortogonalidad = {err_orto:.2e}).")

    umbral_modo1 = 1.5 / p
    if var_exp[0] <= umbral_modo1:
        raise Falla(
            f"El primer modo solo explica {var_exp[0]*100:.1f}% de la varianza "
            f"(apenas sobre el reparto uniforme {100/p:.1f}%): no emerge un modo colectivo dominante."
        )

    k_80 = int(np.argmax(np.cumsum(var_exp) >= 0.80) + 1)
    k_kaiser = int(np.sum(autovalores > 1.0))
    nombres = [ETIQUETAS.get(col, col) for col in df_ret.columns]
    dom_idx = int(np.argmax(np.abs(cargas[0])))
    serie_lider = nombres[dom_idx]

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2))
    ax1.plot(df_ret.index, scores[:, 0], color=SERIES[0], lw=1.3, label=f"Modo normal 1 ({var_exp[0]*100:.1f}%)")
    ax1.axhline(0.0, color=BORDE, lw=0.9, ls="--")
    ax1.set_ylabel("Desviaciones estándar (z)")
    ax1.set_title(
        f"Dos modos normales explican {(var_exp[0]+var_exp[1])*100:.1f}% del movimiento de las {p} series mensuales"
    )
    ax1.legend(loc="upper left")
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    pos = np.arange(p)
    ancho = 0.36
    ax2.bar(pos - ancho / 2, cargas[0], width=ancho, color=SERIES[0], label=f"Modo 1 ({var_exp[0]*100:.1f}%)")
    ax2.bar(pos + ancho / 2, cargas[1], width=ancho, color=SERIES[2], label=f"Modo 2 ({var_exp[1]*100:.1f}%)")
    ax2.axhline(0.0, color=BORDE, lw=0.9)
    ax2.set_xticks(pos)
    ax2.set_xticklabels(nombres, fontsize=8, rotation=15, ha="right")
    ax2.set_ylabel("Peso en el modo")
    ax2.legend(loc="upper right", ncol=2)

    titular = (
        f"El primer modo colectivo explica {var_exp[0]*100:.1f}% de las {p} series mensuales "
        f"(liderado por {serie_lider}); hacen falta {k_80} modos para cubrir 80%."
    )
    return {
        "titular": titular,
        "metricas": {
            "Series mensuales": p,
            "Meses alineados": n,
            "Varianza modo 1 (%)": round(float(var_exp[0] * 100), 1),
            "Varianza modos 1+2 (%)": round(float((var_exp[0] + var_exp[1]) * 100), 1),
            "Modos para 80%": k_80,
            "Modos autovalor > 1": k_kaiser,
            "Correlación |r| media": round(corr_abs_media, 3),
            "Test Bartlett p": round(p_bartlett, 4),
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(df_ret.index),
            "modo_1": _sub(scores[:, 0]),
            "modo_2": _sub(scores[:, 1]),
            "series": nombres,
            "varianza_pct": [round(float(v * 100), 2) for v in var_exp],
            "autovalores": [round(float(v), 4) for v in autovalores],
            "cargas_modo_1": [round(float(v), 4) for v in cargas[0]],
            "cargas_modo_2": [round(float(v), 4) for v in cargas[1]],
        },
        "avisos": ["PCA captura acoplamiento lineal contemporáneo; todas las series se estandarizaron antes de ajustar."],
    }
