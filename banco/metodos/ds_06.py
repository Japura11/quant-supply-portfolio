"""DS-06 · Modelo bayesiano jerárquico normal-normal (Empirical Bayes)."""
from __future__ import annotations

import math

import matplotlib.pyplot as plt
import numpy as np

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE, NoAporta

ID, NOMBRE = "DS-06", "Bayesiano jerárquico"
ORIGEN = "Empirical Bayes normal-normal (numpy/scipy)"
PREGUNTA = "¿Cuánto conviene encoger la variación de cada período del calendario hacia la media global?"

MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
TRIMESTRES = ["T1", "T2", "T3", "T4"]


def _grupos_calendario(indice, frecuencia: str) -> tuple[np.ndarray, dict[int, str], str]:
    if frecuencia == "MS":
        return indice.month.to_numpy(dtype=int), {i + 1: m for i, m in enumerate(MESES)}, "mes"
    if frecuencia == "QS":
        return indice.quarter.to_numpy(dtype=int), {i + 1: t for i, t in enumerate(TRIMESTRES)}, "trimestre"
    return indice.dayofweek.to_numpy(dtype=int), {i: d for i, d in enumerate(DIAS)}, "día"


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    ret = ds.retornos()
    if len(ret) < 24:
        raise NoAplica(f"Solo hay {len(ret)} variaciones (mínimo 24) para dividir en dos mitades por grupo.")

    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    y_all = ret.to_numpy(dtype=float)
    g_all, mapa_nombres, etiq_grupo = _grupos_calendario(ret.index, ds.frecuencia)

    mid = len(y_all) // 2
    y_tr, g_tr = y_all[:mid], g_all[:mid]
    y_te, g_te = y_all[mid:], g_all[mid:]

    grupos = sorted(int(g) for g in np.unique(g_tr))
    if len(grupos) < 3:
        raise NoAplica(f"Solo hay {len(grupos)} grupos de calendario (mínimo 3) para estimar varianza entre grupos.")

    # Verificar que todos los grupos de prueba existen en entrenamiento con >= 2 datos
    faltantes = [g for g in np.unique(g_te) if g not in grupos]
    conteos_tr = {g: int(np.sum(g_tr == g)) for g in grupos}
    if faltantes or min(conteos_tr.values()) < 2:
        raise NoAplica(
            f"Hay grupos de calendario con menos de 2 observaciones en la primera mitad "
            f"(mínimo = {min(conteos_tr.values())}, faltantes en prueba = {len(faltantes)})."
        )

    # Estimación Empirical Bayes normal-normal en la primera mitad (solución cerrada ANOVA)
    k = len(grupos)
    n_tr = len(y_tr)
    n_j = np.array([conteos_tr[g] for g in grupos], dtype=float)
    ybar_j = np.array([float(np.mean(y_tr[g_tr == g])) for g in grupos], dtype=float)
    ss_dentro = sum(float(np.sum((y_tr[g_tr == g] - ybar_j[i]) ** 2)) for i, g in enumerate(grupos))
    sigma2 = ss_dentro / (n_tr - k)
    if sigma2 <= 1e-12:
        raise NoAplica("Varianza dentro de cada grupo es cero: no hay ruido que encoger.")

    mu_0 = float(np.sum(n_j * ybar_j) / n_tr)
    ms_entre = float(np.sum(n_j * (ybar_j - mu_0) ** 2)) / (k - 1)
    n_0 = (n_tr - float(np.sum(n_j ** 2)) / n_tr) / (k - 1)
    tau2 = max(0.0, (ms_entre - sigma2) / n_0)

    # Media global ponderada por precisión (converge en un paso para tau2 >= 0)
    pesos_mu = 1.0 / (tau2 + sigma2 / n_j)
    mu = float(np.sum(pesos_mu * ybar_j) / np.sum(pesos_mu))

    # Contracción B_j = sigma2 / (n_j * tau2 + sigma2) hacia la media global
    encogimiento = sigma2 / (n_j * tau2 + sigma2)
    theta_hat = (1.0 - encogimiento) * ybar_j + encogimiento * mu
    encog_medio_pct = 100.0 * float(np.mean(encogimiento))

    mapa_eb = {g: float(theta_hat[i]) for i, g in enumerate(grupos)}
    mapa_suelta = {g: float(ybar_j[i]) for i, g in enumerate(grupos)}

    # Evaluación fuera de muestra en la segunda mitad
    pred_eb = np.array([mapa_eb[int(g)] for g in g_te], dtype=float)
    pred_suelta = np.array([mapa_suelta[int(g)] for g in g_te], dtype=float)
    rmse_obs_eb = float(np.sqrt(np.mean((y_te - pred_eb) ** 2)))
    rmse_obs_suelta = float(np.sqrt(np.mean((y_te - pred_suelta) ** 2)))

    # También RMSE ponderado entre medias reales de la segunda mitad (equivalente al orden anterior)
    ybar_te = np.array([float(np.mean(y_te[g_te == g])) if np.any(g_te == g) else np.nan for g in grupos], dtype=float)
    n_te_j = np.array([float(np.sum(g_te == g)) for g in grupos], dtype=float)
    valid = n_te_j > 0
    rmse_grp_eb = float(np.sqrt(np.sum(n_te_j[valid] * (ybar_te[valid] - theta_hat[valid]) ** 2) / np.sum(n_te_j[valid])))
    rmse_grp_suelta = float(np.sqrt(np.sum(n_te_j[valid] * (ybar_te[valid] - ybar_j[valid]) ** 2) / np.sum(n_te_j[valid])))

    if not (math.isfinite(rmse_obs_eb) and math.isfinite(rmse_obs_suelta)):
        raise Falla("El modelo jerárquico produjo errores fuera de muestra no finitos.")
    if rmse_obs_eb < rmse_obs_suelta and rmse_grp_eb > 0.98 * rmse_grp_suelta:
        raise NoAporta(f"Empate: encoger los grupos baja el error solo {100 * (1 - rmse_grp_eb / rmse_grp_suelta):.1f}% (pide 2%). Las medias sueltas bastan.")
    if rmse_obs_eb >= rmse_obs_suelta:
        raise NoAporta(
            f"La contracción ({encog_medio_pct:.0f}%) no mejoró a las medias sueltas en la segunda mitad: "
            f"RMSE por grupo {rmse_grp_eb:.3f} vs {rmse_grp_suelta:.3f} {unidad_ret} "
            f"(obs. {rmse_obs_eb:.3f} vs {rmse_obs_suelta:.3f})."
        )

    mejora_grp = 100.0 * (1.0 - rmse_grp_eb / rmse_grp_suelta) if rmse_grp_suelta > 0 else 0.0
    titular = (
        f"Encoge cada {etiq_grupo} {encog_medio_pct:.0f}% hacia la media ({mu:+.2f} {unidad_ret}) "
        f"y recorta {mejora_grp:.1f}% el error entre grupos en la segunda mitad."
    )

    etiquetas = [mapa_nombres.get(g, str(g)) for g in grupos]
    x = np.arange(k)

    # Figura: gráfico de contracción (medias sueltas -> jerárquicas vs realidad 2da mitad)
    fig, ax = plt.subplots(figsize=(9.5, 4.2))
    ax.axhline(mu, color=SUAVE, ls="--", lw=1.1, label=f"Media global ({mu:+.2f} {unidad_ret})")
    for i in range(k):
        ax.plot([x[i], x[i]], [ybar_j[i], theta_hat[i]], color=SERIES[2], lw=1.6, alpha=0.8, zorder=2)
    ax.scatter(x, ybar_j, color=SERIES[1], s=48, facecolors="none", linewidths=1.8, label="Media suelta (1ra mitad)", zorder=3)
    ax.scatter(x, theta_hat, color=SERIES[0], s=55, label=f"Jerárquica (encoge {encog_medio_pct:.0f}%)", zorder=4)
    ax.scatter(x[valid], ybar_te[valid], color=SERIES[4], marker="D", s=34, label="Real (2da mitad)", zorder=5)
    ax.set_xticks(x)
    ax.set_xticklabels(etiquetas)
    ax.set_ylabel(f"Variación media ({unidad_ret})")
    ax.set_title(f"Encogimiento de {encog_medio_pct:.0f}% reduce el error por {etiq_grupo} de {rmse_grp_suelta:.2f} a {rmse_grp_eb:.2f} {unidad_ret}")
    ax.legend(loc="best", ncol=2)

    metricas = {
        "Encogimiento medio (%)": round(encog_medio_pct, 1),
        f"Media global ({unidad_ret})": round(mu, 3),
        f"Desv. entre grupos τ ({unidad_ret})": round(math.sqrt(tau2), 3),
        f"Desv. interna σ ({unidad_ret})": round(math.sqrt(sigma2), 3),
        f"RMSE grupos jerárquico ({unidad_ret})": round(rmse_grp_eb, 3),
        f"RMSE grupos sueltos ({unidad_ret})": round(rmse_grp_suelta, 3),
        "Mejora fuera de muestra (%)": round(mejora_grp, 1),
    }
    datos = {
        "grupos": etiquetas,
        "media_suelta_1ra": np.round(ybar_j, 4).tolist(),
        "media_jerarquica": np.round(theta_hat, 4).tolist(),
        "media_real_2da": [round(float(v), 4) if math.isfinite(v) else None for v in ybar_te],
        "encogimiento_pct": np.round(100.0 * encogimiento, 1).tolist(),
        "media_global": round(mu, 4),
    }
    avisos = []
    if tau2 == 0.0:
        avisos.append("La varianza estimada entre grupos (τ²) es 0: el modelo colapsa todos los grupos a la media global.")
    elif encog_medio_pct < 5.0:
        avisos.append("La señal estacional es muy fuerte respecto al ruido: el encogimiento aplicado es mínimo.")
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
