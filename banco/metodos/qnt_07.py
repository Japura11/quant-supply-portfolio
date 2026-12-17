"""QNT-07 · Riesgo de cola · cuantílica y EVT (GPD sobre umbral 95% + Kupiec OOS)."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import statsmodels.api as sm
from scipy import optimize, stats
from statsmodels.regression.quantile_regression import QuantReg

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "QNT-07", "Riesgo de cola · cuantílica y EVT"
ORIGEN = "notebook 07_Quantile_EVT/1_Finance_Concept_EVT"
PREGUNTA = "¿Qué pérdida extrema al 99% (VaR y ES) podemos esperar y cumple la prueba fuera de muestra?"


def _sub(arr, max_n: int = 250) -> list:
    arr = list(arr)
    if len(arr) <= max_n:
        return arr
    idx = np.linspace(0, len(arr) - 1, max_n, dtype=int)
    return [arr[i] for i in idx]


def _ajustar_gpd(exc: np.ndarray) -> tuple[float, float, bool, float]:
    """Ajusta GPD(xi, sigma) por MLE en escala estandarizada y devuelve (xi, sigma, convergio, paso)."""
    escala = float(np.std(exc, ddof=1))
    if not np.isfinite(escala) or escala <= 1e-12:
        raise NoAplica("Excesos sobre el umbral sin dispersión; no es posible ajustar GPD.")
    z = exc / escala
    n_u = len(z)

    def nll(theta: np.ndarray) -> float:
        xi, log_s = float(theta[0]), float(theta[1])
        if xi < -0.49 or xi > 0.99 or log_s < -8.0 or log_s > 8.0:
            return 1e12
        s = float(np.exp(log_s))
        if abs(xi) < 1e-6:
            return n_u * log_s + float(np.sum(z)) / s
        t = 1.0 + xi * z / s
        if np.any(t <= 1e-12):
            return 1e12
        return n_u * log_s + (1.0 + 1.0 / xi) * float(np.sum(np.log(t)))

    x0 = np.array([0.05, float(np.log(max(float(np.mean(z)), 0.1)))], dtype=float)
    res = optimize.minimize(nll, x0, method="L-BFGS-B", bounds=[(-0.49, 0.95), (-6.0, 6.0)])
    if not res.success:
        res = optimize.minimize(nll, x0, method="Nelder-Mead", options={"maxiter": 4000})

    paso = float(np.linalg.norm(res.x - x0))
    xi = float(res.x[0])
    sigma = float(np.exp(res.x[1]) * escala)
    return xi, sigma, bool(res.success), paso


def _kupiec_pof(quiebres: int, total: int, alpha: float = 0.01) -> tuple[float, float]:
    """Prueba de proporción de fallos de Kupiec (POF) bajo H0: p = alpha."""
    p0 = float(alpha)
    l0 = quiebres * np.log(p0) + (total - quiebres) * np.log(1.0 - p0)
    if quiebres == 0 or quiebres == total:
        l1 = 0.0
    else:
        ph = quiebres / total
        l1 = quiebres * np.log(ph) + (total - quiebres) * np.log(1.0 - ph)
    lr = max(0.0, 2.0 * (l1 - l0))
    pval = float(1.0 - stats.chi2.cdf(lr, df=1))
    return float(lr), pval


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    r = ds.retornos()
    n = len(r)
    if n < 250:
        raise NoAplica(
            f"{n} retornos disponibles; EVT con GPD sobre umbral del 95% exige al menos 250 retornos."
        )

    unidad_r = "puntos porcentuales" if ds.tipo == "tasa" else (
        "% diario" if ds.frecuencia == "D" else ("% mensual" if ds.frecuencia == "MS" else "% trimestral")
    )

    perdidas = -r
    corte = int(0.6 * n) if n >= 400 else int(0.7 * n)
    perd_tr = perdidas.iloc[:corte]
    perd_te = perdidas.iloc[corte:]
    r_te = r.iloc[corte:]
    n_tr, n_te = len(perd_tr), len(perd_te)
    if n_te < 50:
        raise NoAplica(f"Solo {n_te} observaciones fuera de muestra; requiere al menos 50 para Kupiec al 99%.")

    u = float(np.quantile(perd_tr.to_numpy(dtype=float), 0.95))
    exc = perd_tr.to_numpy(dtype=float)
    exc = exc[exc > u] - u
    n_u = len(exc)
    if n_u < 10:
        raise NoAplica(f"Solo {n_u} excesos sobre el percentil 95 ({u:.2f}); requiere al menos 10 para GPD.")

    xi, sigma, conv, paso = _ajustar_gpd(exc)
    if not conv or paso <= 1e-5 or not (np.isfinite(xi) and np.isfinite(sigma)):
        raise Falla(
            f"La estimación MLE de la cola GPD no convergió o no avanzó desde el punto inicial (paso = {paso:.2e})."
        )
    if xi >= 0.94:
        raise Falla(f"Parámetro de cola ξ = {xi:.2f} demasiado cercano o superior a 1: Expected Shortfall inestable.")

    # Corrección crítica sobre el notebook: en POT la razón es (n_u / (n_tr * alpha)), NO (n_tr / (n_u * alpha)).
    alpha = 0.01
    razon = n_u / (n_tr * alpha)
    if abs(xi) < 1e-6:
        var_evt = u + sigma * float(np.log(razon))
    else:
        var_evt = u + (sigma / xi) * (razon ** xi - 1.0)
    es_evt = (var_evt + sigma - xi * u) / (1.0 - xi)

    if not (np.isfinite(var_evt) and np.isfinite(es_evt) and es_evt >= var_evt):
        raise Falla("VaR o ES al 99% de EVT resultaron no finitos o inconsistentes.")

    # Ajuste KS de la GPD sobre los excesos de entrenamiento.
    _, p_ks = stats.kstest(exc, "genpareto", args=(xi, 0.0, sigma))
    p_ks = float(p_ks)
    if p_ks < 0.01:
        raise Falla(f"La GPD no ajusta los excesos sobre el umbral del 95% (KS p = {p_ks:.4f} < 0.01).")

    # Benchmark Normal y regresión cuantílica condicional al 99% con volatilidad rezagada estandarizada.
    mu_tr = float(perd_tr.mean())
    sd_tr = float(perd_tr.std(ddof=1))
    z99 = float(stats.norm.ppf(0.99))
    var_norm = mu_tr + sd_tr * z99
    es_norm = mu_tr + sd_tr * float(stats.norm.pdf(z99)) / alpha

    vol_lag = r.abs().shift(1)
    v_tr = vol_lag.iloc[1:corte]
    v_mu, v_sd = float(v_tr.mean()), float(v_tr.std(ddof=1))
    v_sd = v_sd if v_sd > 1e-12 else 1.0
    X_qr_tr = sm.add_constant(((v_tr - v_mu) / v_sd).to_numpy(dtype=float), has_constant="add")
    qr_fit = QuantReg(perd_tr.iloc[1:].to_numpy(dtype=float), X_qr_tr).fit(q=0.99, max_iter=2000)
    X_qr_te = sm.add_constant(((vol_lag.iloc[corte:] - v_mu) / v_sd).to_numpy(dtype=float), has_constant="add")
    var_qr_te = pd.Series(qr_fit.predict(X_qr_te), index=perd_te.index)
    quiebres_qr = int((perd_te > var_qr_te).sum())

    # Prueba de Kupiec fuera de muestra al 99%.
    quiebres_evt = int((perd_te > var_evt).sum())
    quiebres_norm = int((perd_te > var_norm).sum())
    tasa_obs = quiebres_evt / n_te
    lr_kup, p_kup = _kupiec_pof(quiebres_evt, n_te, alpha=alpha)

    if p_kup < 0.05:
        raise Falla(
            f"Cobertura al 99% fuera de muestra rechazada por Kupiec (LR = {lr_kup:.2f}, p = {p_kup:.4f}): "
            f"{quiebres_evt} quiebres en {n_te} periodos ({tasa_obs * 100:.2f}% vs 1.00% esperado; "
            f"VaR EVT = {var_evt:.2f} {unidad_r})."
        )

    # Curva de supervivencia de la cola en entrenamiento para diagnóstico visual.
    exc_ord = np.sort(perd_tr.to_numpy(dtype=float)[perd_tr.to_numpy(dtype=float) > u])
    p_u = n_u / n_tr
    surv_emp = p_u * (1.0 - (np.arange(1, n_u + 1) - 0.5) / n_u)
    x_grid = np.linspace(u, max(float(exc_ord.max()), var_evt * 1.15), 150)
    surv_gpd = p_u * stats.genpareto.sf(x_grid - u, c=xi, loc=0.0, scale=sigma)
    surv_norm = stats.norm.sf(x_grid, loc=mu_tr, scale=sd_tr)

    mask_q = perd_te > var_evt

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.5), gridspec_kw={"height_ratios": [1.35, 1.0]})
    ax1.plot(r_te.index, r_te.values, color=SUAVE, lw=0.8, alpha=0.65, label="Retorno observado")
    ax1.axhline(-var_evt, color=SERIES[3], lw=1.6, ls="--", label=f"VaR 99% EVT (-{var_evt:.2f})")
    ax1.axhline(-var_norm, color=SERIES[2], lw=1.2, ls=":", label=f"VaR 99% Normal (-{var_norm:.2f})")
    ax1.plot(var_qr_te.index, -var_qr_te.values, color=SERIES[4], lw=1.1, alpha=0.85, label="Cuantílica 99% cond.")
    if bool(mask_q.any()):
        ax1.scatter(r_te.index[mask_q], r_te.values[mask_q], color=SERIES[3], s=32, zorder=5,
                    label=f"Quiebres EVT ({quiebres_evt})")
    ax1.set_ylabel(f"Retorno ({unidad_r})")
    ax1.set_title(
        f"{ds.nombre}: VaR 99% de {var_evt:.2f} y ES de {es_evt:.2f} {unidad_r} pasan Kupiec (p={p_kup:.2f})"
    )
    ax1.legend(loc="lower left", ncol=2)
    ax1.xaxis.set_major_locator(mdates.AutoDateLocator(minticks=4, maxticks=7))

    ax2.scatter(exc_ord, surv_emp, color=TEXTO, s=16, alpha=0.8, label="Cola empírica (>P95)")
    ax2.plot(x_grid, np.maximum(surv_gpd, 1e-6), color=SERIES[0], lw=1.8, label=f"GPD (ξ={xi:.2f})")
    ax2.plot(x_grid, np.maximum(surv_norm, 1e-6), color=SERIES[2], lw=1.3, ls="--", label="Normal")
    ax2.axvline(var_evt, color=SERIES[3], lw=1.1, ls=":", label=f"VaR 99% ({var_evt:.2f})")
    ax2.set_yscale("log")
    ax2.set_ylim(max(1e-4, float(surv_emp.min()) * 0.3), p_u * 1.4)
    ax2.set_xlabel(f"Pérdida ({unidad_r})")
    ax2.set_ylabel("Probabilidad de cola (log)")
    ax2.legend(loc="upper right", ncol=2)

    avisos = []
    if quiebres_norm != quiebres_evt:
        avisos.append(
            f"Con supuesto Normal habría {quiebres_norm} quiebres OOS (vs {quiebres_evt} de EVT y {quiebres_qr} de cuantílica)."
        )
    if xi > 0.1:
        avisos.append(f"Cola pesada (ξ = {xi:.2f} > 0): los eventos extremos superan lo previsto por la campana Normal.")

    titular = (
        f"En el 1% peor de los periodos la caída supera {var_evt:.2f} {unidad_r} (promedio extremo ES {es_evt:.2f}); "
        f"cobertura OOS validada (Kupiec p={p_kup:.2f}, {quiebres_evt}/{n_te} quiebres)."
    )
    return {
        "titular": titular,
        "metricas": {
            f"VaR 99% EVT ({unidad_r})": round(var_evt, 2),
            f"ES 99% EVT ({unidad_r})": round(es_evt, 2),
            f"VaR 99% Normal ({unidad_r})": round(var_norm, 2),
            "Forma de cola GPD (ξ)": round(xi, 3),
            "Quiebres EVT OOS": f"{quiebres_evt}/{n_te} ({tasa_obs * 100:.2f}%)",
            "p-valor Kupiec (99%)": round(p_kup, 3),
            "p-valor KS (GPD)": round(p_ks, 3),
            "Quiebres cuantílica OOS": f"{quiebres_qr}/{n_te}",
        },
        "figura": fig,
        "datos": {
            "fechas_oos": _sub(r_te.index),
            "retornos_oos": _sub(r_te.values),
            "var_qr_oos": _sub(var_qr_te.values),
            "var_evt": round(var_evt, 4),
            "es_evt": round(es_evt, 4),
            "var_normal": round(var_norm, 4),
            "es_normal": round(es_norm, 4),
            "umbral_95": round(u, 4),
            "xi": round(xi, 4),
            "sigma": round(sigma, 4),
            "p_kupiec": round(p_kup, 4),
            "quiebres_evt": quiebres_evt,
            "n_oos": n_te,
        },
        "avisos": avisos,
    }
