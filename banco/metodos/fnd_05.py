"""FND-05 · Teorema del límite central por bootstrap de bloques sobre retornos."""
from __future__ import annotations

import math

import matplotlib.pyplot as plt
import numpy as np
from scipy import stats

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE, sin_calendario, NoAporta

ID, NOMBRE = "FND-05", "Laplace · teorema del límite"
ORIGEN = "bootstrap de bloques en numpy/scipy"
PREGUNTA = "¿Desde cuántos períodos agregados (lead time k) sirve la fórmula normal del stock de seguridad?"

REMEDIO = "se quita el patrón de calendario, que es previsible: el stock de seguridad solo debe cubrir la sorpresa"
KS = [1, 2, 5, 10, 30]
Z95 = 1.6448536269514722


def _bootstrap_medias(ret: np.ndarray, k: int, bloque: int, n_boot: int, rng: np.random.Generator) -> np.ndarray:
    """Media de k retornos reales usando bootstrap de bloques móviles para preservar autocorrelación local."""
    n = len(ret)
    blk = min(k, bloque)
    m = int(math.ceil(k / blk))
    starts = rng.integers(0, n - blk + 1, size=(n_boot, m))
    offsets = np.arange(blk)
    idx = (starts[:, :, None] + offsets[None, None, :]).reshape(n_boot, m * blk)[:, :k]
    return ret[idx].mean(axis=1)


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    n_total = len(ds.serie)
    if n_total < 100:
        raise NoAplica(f"{n_total} datos, pide mínimo 100 para evaluar agregaciones por bloques hasta k = 30.")

    ret = (sin_calendario(ds.retornos(), ds.periodo) if corregido else ds.retornos()).to_numpy(dtype=float)
    if float(np.std(ret, ddof=1)) <= 1e-12:
        raise NoAplica("Los retornos son constantes (desviación = 0): no hay distribución que converja.")

    unidad_t = {"D": "días", "MS": "meses", "QS": "trimestres"}.get(ds.frecuencia, "períodos")
    unidad_s = {"D": "día", "MS": "mes", "QS": "trimestre"}.get(ds.frecuencia, "período")

    rng = np.random.default_rng(42)
    bloque = max(3, min(10, int(round(len(ret) ** (1.0 / 3.0)))))
    n_boot = 1000

    asims, curts, errs_ss, oks = [], [], [], []
    z_k1, z_k30 = None, None

    for k in KS:
        medias = _bootstrap_medias(ret, k, bloque, n_boot, rng)
        sd_m = float(np.std(medias, ddof=1))
        if not math.isfinite(sd_m) or sd_m <= 1e-12:
            raise Falla(f"Distribución bootstrap colapsada en k = {k} (desviación = {sd_m:.2e}).")
        mu_m = float(np.mean(medias))
        asim = float(stats.skew(medias))
        curt = float(stats.kurtosis(medias, fisher=True))  # curtosis en exceso (Normal = 0)
        ss_emp = float(np.quantile(medias, 0.95) - mu_m)
        ss_norm = Z95 * sd_m
        err_ss = 100.0 * abs(ss_norm - ss_emp) / ss_emp if ss_emp > 1e-12 else 100.0

        # Criterio estricto para fórmula normal de stock de seguridad: |asim| <= 0.5, |curt exc.| <= 1.0, error SS <= 10%
        ok = (abs(asim) <= 0.5) and (abs(curt) <= 1.0) and (err_ss <= 10.0)
        asims.append(asim)
        curts.append(curt)
        errs_ss.append(err_ss)
        oks.append(ok)

        z_std = (medias - mu_m) / sd_m
        if k == 1:
            z_k1 = z_std
        elif k == 30:
            z_k30 = z_std

    # Menor k desde el cual el criterio normal se sostiene hasta k = 30
    k_normal = None
    idx_kn = None
    for i, k in enumerate(KS):
        if all(oks[i:]):
            k_normal = k
            idx_kn = i
            break

    if k_normal is None:
        raise (NoAporta if corregido else Falla)(
            f"Ni promediando k = 30 {unidad_t} sirve la fórmula normal de stock de seguridad "
            f"(asimetría = {asims[-1]:+.2f}, curtosis exc. = {curts[-1]:+.2f}, error SS normal = {errs_ss[-1]:.1f}%): "
            "usar cuantiles empíricos o EVT."
        )

    if k_normal == 1:
        titular = (
            f"La fórmula normal de stock de seguridad sirve desde k = 1 {unidad_s} "
            f"(curtosis exc. {curts[0]:+.2f}, error SS {errs_ss[0]:.1f}%)."
        )
    else:
        titular = (
            f"La fórmula normal de stock de seguridad recién sirve desde k = {k_normal} {unidad_t} "
            f"(curtosis cae de {curts[0]:+.1f} a {curts[idx_kn]:+.2f})."
        )

    # Figura: convergencia de curtosis/asimetría por k + densidades estandarizadas k=1 vs k=30
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    pos = np.arange(len(KS))
    ax1.plot(pos, [abs(c) for c in curts], marker="o", lw=2.0, color=SERIES[0], label="|Curtosis exceso| (umbral 1.0)")
    ax1.plot(pos, [abs(a) for a in asims], marker="s", lw=1.8, color=SERIES[2], label="|Asimetría| (umbral 0.5)")
    ax1.axhline(1.0, color=SERIES[0], ls=":", lw=1.0, alpha=0.8)
    ax1.axhline(0.5, color=SERIES[2], ls=":", lw=1.0, alpha=0.8)
    ax1.axvline(idx_kn, color=SERIES[4], ls="--", lw=1.6, label=f"Normal desde k = {k_normal}")
    ax1.set_xticks(pos)
    ax1.set_xticklabels([str(k) for k in KS])
    ax1.set_xlabel(f"Horizonte agregado k ({unidad_t})")
    ax1.set_ylabel("Desvío respecto a Normal (adimensional)")
    ax1.set_title(f"Convergencia hacia Normal desde k = {k_normal} {unidad_s if k_normal == 1 else unidad_t}")
    ax1.legend(loc="upper right")

    malla = np.linspace(-4.2, 4.2, 200)
    ax2.hist(np.clip(z_k1, -4.2, 4.2), bins=28, density=True, color=SERIES[3], alpha=0.38, label="k = 1 (original)")
    ax2.hist(np.clip(z_k30, -4.2, 4.2), bins=28, density=True, color=SERIES[0], alpha=0.50, label="k = 30 (agregado)")
    ax2.plot(malla, stats.norm.pdf(malla), color=TEXTO, ls="--", lw=1.8, label="Normal N(0,1)")
    ax2.set_xlim(-4.2, 4.2)
    ax2.set_xlabel("Retorno medio estandarizado (z)")
    ax2.set_ylabel("Densidad")
    ax2.set_title(f"Forma empírica vs campana (error SS95: {errs_ss[0]:.0f}% → {errs_ss[-1]:.0f}%)")
    ax2.legend(loc="upper right")

    metricas = {
        f"k mínimo para SS normal ({unidad_t})": int(k_normal),
        "Asimetría (k=1)": round(asims[0], 2),
        "Curtosis exceso (k=1)": round(curts[0], 2),
        "Curtosis exceso (k=30)": round(curts[-1], 2),
        "Error SS95 normal en k=1 (%)": round(errs_ss[0], 1),
        "Error SS95 normal en k=30 (%)": round(errs_ss[-1], 1),
        "Bloque bootstrap": int(bloque),
    }
    datos = {
        "k": KS,
        "asimetria": [round(a, 4) for a in asims],
        "curtosis_exceso": [round(c, 4) for c in curts],
        "error_ss95_normal_pct": [round(e, 2) for e in errs_ss],
        "cumple_normal": oks,
        "k_normal": int(k_normal),
        "bloque_bootstrap": int(bloque),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": []}
