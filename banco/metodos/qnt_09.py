"""QNT-09 · Factores y PCA: selección por análisis paralelo de Horn y estabilidad temporal."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.gridspec as gridspec
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "QNT-09", "Factores y PCA"
ORIGEN = "notebook 09_Factor_PCA/1_Finance_PCA"
PREGUNTA = "¿Cuántos factores comunes reales gobiernan el panel macro y se mantienen estables en el tiempo?"

ETIQUETAS_CORTAS = {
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


def _estandarizar(X: np.ndarray) -> np.ndarray:
    mu = np.mean(X, axis=0)
    sd = np.std(X, axis=0, ddof=1)
    if np.any(sd <= 1e-12):
        raise NoAplica("Al menos una serie del panel tiene varianza nula en los retornos.")
    return (X - mu) / sd


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    if ds.id != "pbi_mensual":
        raise NoAplica(
            "Método de panel: se corre una vez con las 7 series mensuales; ver la celda PBI mensual."
        )

    mensuales = [d for d in panel.values() if d.frecuencia == "MS"]
    if len(mensuales) < 3:
        raise NoAplica(f"Solo {len(mensuales)} series mensuales en el panel; requiere al menos 3.")

    df = pd.concat({d.id: d.retornos() for d in mensuales}, axis=1).dropna()
    n, p = df.shape
    if n < 48:
        raise NoAplica(f"{n} meses alineados entre las {p} series; requiere al menos 48 para PCA y estabilidad.")

    ids = list(df.columns)
    nombres = [ETIQUETAS_CORTAS.get(i, panel[i].nombre[:16]) for i in ids]
    X = df.to_numpy(dtype=float)
    Z = _estandarizar(X)

    # Corrección sobre el notebook: en vez de elegir K por un umbral arbitrario de 80% de varianza
    # (que retiene componentes de ruido), se usa análisis paralelo de Horn al percentil 95.
    corr_real = np.corrcoef(Z, rowvar=False)
    eig_real = np.linalg.eigvalsh(corr_real)[::-1]

    b_sim = 500
    rng = np.random.default_rng(42)
    eigs_sim = np.empty((b_sim, p), dtype=float)
    for b in range(b_sim):
        ruido = rng.standard_normal((n, p))
        eigs_sim[b] = np.linalg.eigvalsh(np.corrcoef(ruido, rowvar=False))[::-1]
    eig_horn95 = np.percentile(eigs_sim, 95, axis=0)

    k_horn = 0
    for r_val, h_val in zip(eig_real, eig_horn95):
        if r_val > h_val:
            k_horn += 1
        else:
            break

    if k_horn == 0:
        raise NoAplica(
            f"El análisis paralelo de Horn (95%, B={b_sim}) no detecta factores reales sobre el ruido: "
            f"λ₁ = {eig_real[0]:.2f} <= umbral Horn = {eig_horn95[0]:.2f}."
        )

    # PCA sobre muestra completa con signo orientado al PBI mensual para lectura consistente.
    pca_full = PCA(n_components=p).fit(Z)
    v_full = pca_full.components_[0].copy()
    idx_pbi = ids.index("pbi_mensual") if "pbi_mensual" in ids else 0
    if v_full[idx_pbi] < 0.0:
        v_full = -v_full
    score_f1 = Z @ v_full
    score_f1 = score_f1 / max(float(np.std(score_f1, ddof=1)), 1e-12)

    var_k = float(np.sum(pca_full.explained_variance_ratio_[:k_horn]) * 100.0)
    var_1 = float(pca_full.explained_variance_ratio_[0] * 100.0)

    # Estabilidad: compara el primer factor del periodo previo (1.ª mitad) contra el reciente (2.ª mitad).
    mitad = n // 2
    Z_prev = _estandarizar(X[:mitad])
    Z_rec = _estandarizar(X[mitad:])

    v_prev = PCA(n_components=1).fit(Z_prev).components_[0].copy()
    v_rec = PCA(n_components=1).fit(Z_rec).components_[0].copy()
    if float(np.dot(v_prev, v_full)) < 0.0:
        v_prev = -v_prev
    if float(np.dot(v_rec, v_prev)) < 0.0:
        v_rec = -v_rec

    sim_cos = float(abs(np.dot(v_prev, v_rec)))
    f1_proy = Z_rec @ v_prev
    f1_rec = Z_rec @ v_rec
    corr_oos = float(abs(np.corrcoef(f1_proy, f1_rec)[0, 1]))

    if not (np.isfinite(sim_cos) and np.isfinite(corr_oos)):
        raise Falla("Métricas de estabilidad del factor resultaron no finitas.")
    if sim_cos < 0.70:
        raise Falla(
            f"El primer factor no es estable entre el periodo previo y el reciente: "
            f"similitud coseno = {sim_cos:.2f} (< 0.70), correlación de puntajes OOS = {corr_oos:.2f}."
        )

    fecha_corte = df.index[mitad]
    fecha_ini = df.index[0]
    fecha_fin = df.index[-1]

    fig = plt.figure(figsize=(9.2, 5.8))
    gs = gridspec.GridSpec(2, 2, figure=fig, height_ratios=[1.15, 1.0])
    ax_top = fig.add_subplot(gs[0, :])
    ax_bl = fig.add_subplot(gs[1, 0])
    ax_br = fig.add_subplot(gs[1, 1])

    ax_top.plot(df.index, score_f1, color=SERIES[0], lw=1.6, label=f"Factor 1 ({var_1:.1f}% de varianza)")
    ax_top.axhline(0.0, color=BORDE, lw=0.9)
    ax_top.axvline(fecha_corte, color=SERIES[3], lw=1.1, ls="--", label="Corte previo / reciente")
    ax_top.set_ylabel("Factor 1 (z)")
    ax_top.set_title(
        f"Panel macro ({p} series): Horn retiene {k_horn} factor(es) ({var_k:.0f}% var.) "
        f"con estabilidad {sim_cos:.2f}"
    )
    ax_top.legend(loc="upper left", ncol=2)
    ax_top.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    comps = np.arange(1, p + 1)
    ax_bl.bar(comps, eig_real, color=SERIES[1], alpha=0.85, width=0.55, label="λ real")
    ax_bl.plot(comps, eig_horn95, color=SERIES[3], lw=1.6, marker="o", ms=4, ls="--", label="Horn 95%")
    ax_bl.set_xticks(comps)
    ax_bl.set_xticklabels([f"F{i}" for i in comps])
    ax_bl.set_ylabel("Valor propio (λ)")
    ax_bl.legend(loc="upper right")

    y_pos = np.arange(p)
    h_bar = 0.36
    ax_br.barh(y_pos - h_bar / 2, v_prev, height=h_bar, color=SUAVE, alpha=0.85, label="Periodo previo")
    ax_br.barh(y_pos + h_bar / 2, v_rec, height=h_bar, color=SERIES[2], alpha=0.9, label="Periodo reciente")
    ax_br.axvline(0.0, color=BORDE, lw=0.8)
    ax_br.set_yticks(y_pos)
    ax_br.set_yticklabels(nombres, fontsize=8)
    ax_br.set_xlabel("Carga en Factor 1")
    ax_br.legend(loc="lower right", fontsize=7.5)

    avisos = [
        f"Estabilidad medida entre {fecha_ini:%Y-%m}–{df.index[mitad - 1]:%Y-%m} ({mitad} meses) "
        f"y {fecha_corte:%Y-%m}–{fecha_fin:%Y-%m} ({n - mitad} meses).",
    ]
    if sim_cos < 0.85:
        avisos.append(
            f"Estabilidad moderada del Factor 1 (congruencia = {sim_cos:.2f}, entre 0.70 y 0.85): "
            "algunas cargas cambiaron de peso entre periodos."
        )

    orden_cargas = np.argsort(np.abs(v_full))[::-1]
    lideres = ", ".join(nombres[i] for i in orden_cargas[:2])
    plural = "factor común real" if k_horn == 1 else "factores comunes reales"
    titular = (
        f"Horn identifica {k_horn} {plural} que explica {var_k:.1f}% de las {p} series mensuales "
        f"(liderado por {lideres}; estabilidad entre periodos = {sim_cos:.2f})."
    )
    return {
        "titular": titular,
        "metricas": {
            "Factores reales (Horn 95%)": k_horn,
            "Varianza explicada K factores (%)": round(var_k, 1),
            "Varianza Factor 1 (%)": round(var_1, 1),
            "λ₁ real vs umbral Horn 95%": f"{eig_real[0]:.2f} vs {eig_horn95[0]:.2f}",
            "Estabilidad PC1 (coseno)": round(sim_cos, 3),
            "Correlación Factor 1 OOS": round(corr_oos, 3),
            "Meses alineados": n,
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(df.index),
            "factor_1": _sub(score_f1),
            "fecha_corte": fecha_corte,
            "valores_propios_reales": [round(float(x), 4) for x in eig_real],
            "umbral_horn_95": [round(float(x), 4) for x in eig_horn95],
            "series": nombres,
            "cargas_previo": [round(float(x), 4) for x in v_prev],
            "cargas_reciente": [round(float(x), 4) for x in v_rec],
            "k_horn": k_horn,
            "similitud_coseno": round(sim_cos, 4),
        },
        "avisos": avisos,
    }
