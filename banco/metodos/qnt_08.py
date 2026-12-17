"""QNT-08 · Cointegración: pares por Engle-Granger con corrección Holm-Bonferroni y ECM."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
from statsmodels.tsa.seasonal import STL
import pandas as pd
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller, coint

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "QNT-08", "Cointegración"
ORIGEN = "notebook 08_Cointegration_Spread/1_Finance_Concept_Cointegration_Spread"
PREGUNTA = "¿Mantiene la serie un equilibrio de largo plazo estable con otra serie económica?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _a_mensual(ds: Dataset) -> pd.Series:
    """Agrega una serie diaria a promedio mensual conservando meses con al menos 10 días."""
    s = ds.serie
    conteo = s.resample("MS").count()
    prom = s.resample("MS").mean()
    return prom[conteo >= 10].dropna()


def _a_trimestral(ds: Dataset) -> pd.Series:
    """Agrega una serie mensual a trimestral (suma en flujos, promedio en índices/precios/tasas), solo trimestres completos."""
    s = ds.serie
    conteo = s.resample("QS").count()
    agg = s.resample("QS").sum() if ds.tipo == "flujo" else s.resample("QS").mean()
    return agg[conteo == 3].dropna()


def _transformar(s: pd.Series, tipo: str) -> tuple[pd.Series, bool]:
    usar_log = tipo != "tasa" and bool((s > 0).all())
    return (np.log(s) if usar_log else s.astype(float)), usar_log


def _es_i1(s: pd.Series) -> tuple[bool, float, float]:
    """Verifica orden I(1): no estacionaria en nivel (ADF p >= 0.05) y estacionaria en Δ (p < 0.05)."""
    vals = s.to_numpy(dtype=float)
    difs = np.diff(vals)
    if float(np.std(vals)) <= 1e-12 or float(np.std(difs)) <= 1e-12:
        return False, 1.0, 1.0
    p_lvl = float(adfuller(vals, regression="c", autolag="AIC")[1])
    p_dif = float(adfuller(difs, regression="c", autolag="AIC")[1])
    return (p_lvl >= 0.05 and p_dif < 0.05), p_lvl, p_dif


def _holm(pvals: list[float]) -> list[float]:
    """Corrección de Holm-Bonferroni por pruebas múltiples."""
    m = len(pvals)
    orden = np.argsort(pvals)
    ajust = np.empty(m, dtype=float)
    acum = 0.0
    for k, idx in enumerate(orden):
        val = min(1.0, (m - k) * pvals[idx])
        acum = max(acum, val)
        ajust[idx] = acum
    return ajust.tolist()


def _sin_estacionalidad(s: pd.Series, tipo: str, frecuencia: str) -> pd.Series:
    """Un ciclo anual fuerte hace pasar por "equilibrio" lo que es solo estacionalidad: se quita antes de probar."""
    s = s.dropna()
    periodo = 4 if frecuencia == "QS" else 12
    if tipo not in ("indice", "flujo") or len(s) < 3 * periodo:
        return s
    return s - STL(s.to_numpy(dtype=float), period=periodo, robust=True).fit().seasonal


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    mensuales = [d for d in panel.values() if d.frecuencia == "MS"]
    avisos: list[str] = []

    if ds.frecuencia == "MS":
        serie_y = ds.serie
        candidatos = [(o.id, o.nombre, o.tipo, o.serie) for o in mensuales if o.id != ds.id]
        unidad_t = "meses"
    elif ds.frecuencia == "D":
        serie_y = _a_mensual(ds)
        if len(serie_y) < 48:
            raise NoAplica(
                f"Agregada a mensual solo reúne {len(serie_y)} meses (requiere al menos 48 para cointegración)."
            )
        candidatos = [(o.id, o.nombre, o.tipo, o.serie) for o in mensuales]
        unidad_t = "meses"
        avisos.append(
            f"Serie diaria agregada a promedio mensual ({len(serie_y)} meses) para emparejar con el panel BCRP."
        )
    elif ds.frecuencia == "QS":
        serie_y = ds.serie
        # Excluye pbi_mensual al analizar pbi_trimestral para evitar cointegración tautológica consigo mismo.
        candidatos = []
        for o in mensuales:
            if ds.id == "pbi_trimestral" and o.id == "pbi_mensual":
                continue
            candidatos.append((o.id, o.nombre, o.tipo, _a_trimestral(o)))
        unidad_t = "trimestres"
        avisos.append(
            "Series mensuales BCRP agregadas a trimestres completos (suma en flujos, promedio en índices/precios/tasas); "
            "se excluyó PBI mensual para evitar redundancia."
        )
    else:
        raise NoAplica(f"Frecuencia '{ds.frecuencia}' no compatible con el panel mensual/trimestral.")

    if not candidatos:
        raise NoAplica("No hay series compañeras disponibles en el panel para probar cointegración.")

    y_tr, usar_log_y = _transformar(serie_y, ds.tipo)
    y_tr = _sin_estacionalidad(y_tr, ds.tipo, ds.frecuencia)
    es_i1_y, p_lvl_y, p_dif_y = _es_i1(y_tr)
    if not es_i1_y:
        if p_lvl_y < 0.05:
            raise NoAplica(
                f"{ds.nombre} ya es estacionaria en nivel (ADF p = {p_lvl_y:.3f} < 0.05): "
                "la cointegración requiere series I(1) no estacionarias."
            )
        raise NoAplica(
            f"{ds.nombre} no es estacionaria en primera diferencia (ADF Δ p = {p_dif_y:.3f} >= 0.05): posible orden I(2)."
        )

    # Corrección sobre el notebook: usar coint() con valores críticos de MacKinnon (no adfuller sobre el spread)
    # y ajustar todos los pares por pruebas múltiples de Holm-Bonferroni.
    pruebas = []
    descartados = 0
    for oid, onombre, otipo, oserie in candidatos:
        x_tr, usar_log_x = _transformar(oserie, otipo)
        x_tr = _sin_estacionalidad(x_tr, otipo, "QS" if ds.frecuencia == "QS" else "MS")
        df_par = pd.DataFrame({"y": y_tr, "x": x_tr, "y_orig": serie_y}).dropna()
        if len(df_par) < 48:
            descartados += 1
            continue
        es_i1_x, _, _ = _es_i1(df_par["x"])
        if not es_i1_x:
            descartados += 1
            continue
        t_stat, p_eg, _ = coint(
            df_par["y"].to_numpy(dtype=float),
            df_par["x"].to_numpy(dtype=float),
            trend="c",
            autolag="AIC",
        )
        # Dos series que solo crecen parecen en equilibrio: el par debe pasar también con tendencia propia.
        _, p_tend, _ = coint(
            df_par["y"].to_numpy(dtype=float), df_par["x"].to_numpy(dtype=float), trend="ct", autolag="AIC"
        )
        p_eg = max(float(p_eg), float(p_tend))
        pruebas.append({
            "id": oid,
            "nombre": onombre,
            "tipo": otipo,
            "usar_log_x": usar_log_x,
            "n": len(df_par),
            "t_eg": float(t_stat),
            "p_eg": float(p_eg),
            "df": df_par,
        })

    if not pruebas:
        raise NoAplica(
            f"Ninguna compañera del panel cumple orden I(1) con al menos 48 {unidad_t} alineados "
            f"({descartados} series descartadas)."
        )

    p_holms = _holm([p["p_eg"] for p in pruebas])
    for fila, ph in zip(pruebas, p_holms):
        fila["p_holm"] = float(ph)
    pruebas.sort(key=lambda r: (r["p_holm"], r["p_eg"]))

    mejor = pruebas[0]
    n_pasan = sum(1 for r in pruebas if r["p_holm"] < 0.05)
    if mejor["p_holm"] >= 0.05:
        raise NoAplica(
            f"Ningún par pasa cointegración tras corrección Holm ({len(pruebas)} pares I(1)): "
            f"mejor par '{mejor['nombre']}' con p = {mejor['p_eg']:.4f} (p_Holm = {mejor['p_holm']:.4f} >= 0.05)."
        )

    df_m = mejor["df"]
    y_al = df_m["y"].to_numpy(dtype=float)
    x_al = df_m["x"].to_numpy(dtype=float)
    n_al = len(df_m)

    # Regresión de equilibrio de largo plazo y = alpha + beta * x + u (en escala estandarizada para estabilidad).
    x_mu, x_sd = float(np.mean(x_al)), float(np.std(x_al, ddof=1))
    y_mu, y_sd = float(np.mean(y_al)), float(np.std(y_al, ddof=1))
    if x_sd <= 1e-12 or y_sd <= 1e-12:
        raise Falla("Varianza nula en una de las series del par cointegrado.")
    z_x = (x_al - x_mu) / x_sd
    z_y = (y_al - y_mu) / y_sd
    ols_z = sm.OLS(z_y, sm.add_constant(z_x, has_constant="add")).fit()
    beta_z = float(ols_z.params[1])
    beta = beta_z * (y_sd / x_sd)
    alpha = y_mu - beta * x_mu
    u = y_al - (alpha + beta * x_al)

    if not (np.isfinite(beta) and np.isfinite(alpha) and abs(beta) > 1e-6):
        raise Falla("Coeficiente de cointegración degenerado o no finito.")

    # Velocidad de reversión del spread u_t = c + phi * u_{t-1} + e_t.
    u_sd = float(np.std(u, ddof=1))
    if u_sd <= 1e-12:
        raise Falla("Spread sin varianza: relación colineal degenerada.")
    u_z = (u - float(np.mean(u))) / u_sd
    ar_u = sm.OLS(u_z[1:], sm.add_constant(u_z[:-1], has_constant="add")).fit()
    phi = float(ar_u.params[1])
    if not (0.0 < phi < 1.0):
        raise Falla(
            f"Par '{mejor['nombre']}' pasa Engle-Granger (p_Holm = {mejor['p_holm']:.4f}), "
            f"pero el spread no revierte de forma estable (φ = {phi:.3f})."
        )
    vida_media = float(-np.log(2.0) / np.log(phi))
    if not np.isfinite(vida_media) or vida_media >= n_al:
        raise Falla(
            f"Vida media del spread demasiado lenta ({vida_media:.1f} {unidad_t} frente a {n_al} datos disponibles)."
        )

    # Modelo de corrección de error (ECM): al menos una serie debe corregir el desequilibrio u_{t-1}.
    dy = np.diff(y_al)
    dx = np.diff(x_al)
    X_ecm = sm.add_constant(np.column_stack([u_z[1:-1], dy[:-1], dx[:-1]]), has_constant="add")
    ecm_y = sm.OLS(dy[1:], X_ecm).fit()
    ecm_x = sm.OLS(dx[1:], X_ecm).fit()
    gam_y, p_ecm_y = float(ecm_y.params[1]), float(ecm_y.pvalues[1])
    gam_x, p_ecm_x = float(ecm_x.params[1]), float(ecm_x.pvalues[1])

    corrige_y = gam_y < 0.0 and p_ecm_y < 0.05
    corrige_x = (gam_x * beta > 0.0) and p_ecm_x < 0.05
    if not (corrige_y or corrige_x):
        raise Falla(
            f"Par '{mejor['nombre']}' (p_Holm = {mejor['p_holm']:.4f}) sin corrección de error significativa "
            f"en dirección estabilizadora (ECM p_y = {p_ecm_y:.3f}, p_x = {p_ecm_x:.3f})."
        )

    # Equilibrio implicado llevado de vuelta a la unidad original de ds (sin doble eje Y).
    y_eq = alpha + beta * x_al
    eq_orig = np.exp(y_eq) if usar_log_y else y_eq
    obs_orig = df_m["y_orig"].to_numpy(dtype=float)
    z_actual = float(u_z[-1])

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.4), sharex=True)
    ax1.plot(df_m.index, obs_orig, color=TEXTO, lw=1.4, label="Serie observada")
    ax1.plot(df_m.index, eq_orig, color=SERIES[0], lw=1.6, ls="--",
             label=f"Equilibrio con {mejor['nombre'][:30]}")
    ax1.set_ylabel(ds.unidad)
    ax1.set_title(
        f"{ds.nombre} cointegra con {mejor['nombre']} (p_Holm={mejor['p_holm']:.3f}, "
        f"vida media {vida_media:.1f} {unidad_t})"
    )
    ax1.legend(loc="upper left")

    ax2.plot(df_m.index, u_z, color=SERIES[2], lw=1.4, label="Spread estandarizado (z)")
    ax2.axhline(0.0, color=SUAVE, lw=0.9, ls=":")
    ax2.axhspan(-2.0, 2.0, color=SERIES[1], alpha=0.12, label="Banda ±2σ")
    ax2.axhline(2.0, color=SERIES[3], lw=0.9, ls="--")
    ax2.axhline(-2.0, color=SERIES[3], lw=0.9, ls="--")
    ax2.set_ylabel("Desequilibrio (z)")
    ax2.legend(loc="upper left", ncol=2)
    ax2.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    if usar_log_y and mejor["usar_log_x"]:
        etiq_beta = "Elasticidad largo plazo (β)"
    else:
        etiq_beta = "Pendiente largo plazo (β)"

    if corrige_y and corrige_x:
        quien_corrige = "ambas series"
    elif corrige_y:
        quien_corrige = ds.nombre
    else:
        quien_corrige = mejor["nombre"]

    titular = (
        f"Equilibrio de largo plazo con {mejor['nombre']} (p_Holm={mejor['p_holm']:.3f}): "
        f"las desviaciones se reducen a la mitad cada {vida_media:.1f} {unidad_t} (ajusta {quien_corrige})."
    )
    return {
        "titular": titular,
        "metricas": {
            "Mejor par cointegrado": mejor["nombre"],
            "p-valor Holm (Engle-Granger)": round(mejor["p_holm"], 4),
            "p-valor Engle-Granger bruto": round(mejor["p_eg"], 4),
            f"Vida media del spread ({unidad_t})": round(vida_media, 1),
            etiq_beta: round(beta, 3),
            "Pares que pasan Holm": f"{n_pasan}/{len(pruebas)}",
            "p-valor ECM (y / par)": f"{p_ecm_y:.3f} / {p_ecm_x:.3f}",
            "Spread actual (z)": round(z_actual, 2),
        },
        "figura": fig,
        "datos": {
            "fechas": _sub(df_m.index),
            "serie_observada": _sub(obs_orig),
            "equilibrio": _sub(eq_orig),
            "spread_z": _sub(u_z),
            "mejor_par": mejor["id"],
            "p_holm": round(mejor["p_holm"], 6),
            "vida_media": round(vida_media, 2),
            "beta": round(beta, 4),
            "pares_probados": [
                {"id": r["id"], "nombre": r["nombre"], "p_eg": round(r["p_eg"], 5), "p_holm": round(r["p_holm"], 5)}
                for r in pruebas
            ],
        },
        "avisos": avisos,
    }
