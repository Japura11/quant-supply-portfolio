"""FND-03 · Entropía de Shannon e información mutua (corrección de Miller-Madow)."""
from __future__ import annotations

import math

import matplotlib.pyplot as plt
import numpy as np
from scipy import stats

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE, NoAporta

ID, NOMBRE = "FND-03", "Shannon · entropía"
ORIGEN = "entropía discreta Miller-Madow en numpy"
PREGUNTA = "¿Cuánto ayuda saber cómo se movió el período anterior para anticipar el siguiente?"

ETIQUETAS = ["Baja fuerte", "Baja", "Sube", "Sube fuerte"]
ETIQUETAS_X = ["Baja\nfuerte", "Baja", "Sube", "Sube\nfuerte"]
LN2 = math.log(2.0)


def _entropia_mm(conteos: np.ndarray) -> tuple[float, float]:
    """Devuelve (entropía plug-in, entropía Miller-Madow) en bits."""
    n = float(np.sum(conteos))
    nz = conteos[conteos > 0].astype(float)
    p = nz / n
    h_plug = float(-np.sum(p * np.log2(p)))
    h_mm = h_plug + (len(nz) - 1.0) / (2.0 * n * LN2)
    return h_plug, h_mm


def _mi_plugin(x: np.ndarray, y: np.ndarray) -> float:
    n = float(len(y))
    cx = np.bincount(x, minlength=4)
    cy = np.bincount(y, minlength=4)
    cxy = np.bincount(x * 4 + y, minlength=16)
    hx = float(-np.sum((cx[cx > 0] / n) * np.log2(cx[cx > 0] / n)))
    hy = float(-np.sum((cy[cy > 0] / n) * np.log2(cy[cy > 0] / n)))
    hxy = float(-np.sum((cxy[cxy > 0] / n) * np.log2(cxy[cxy > 0] / n)))
    return max(0.0, hx + hy - hxy)


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    n_total = len(ds.serie)
    if n_total < 100:
        raise NoAplica(f"{n_total} datos, pide mínimo 100 para estimar entropía condicional en 4×4 símbolos.")

    ret = ds.retornos().to_numpy(dtype=float)
    if len(np.unique(ret)) < 4:
        raise NoAplica("Hay menos de 4 valores distintos de retorno: no se pueden formar 4 símbolos por cuartiles.")

    unidad_s = {"D": "día", "MS": "mes", "QS": "trimestre"}.get(ds.frecuencia, "período")
    avisos = []
    q25, q50, q75 = np.quantile(ret, [0.25, 0.50, 0.75])
    if q25 < q50 < q75:
        simb = np.digitize(ret, [q25, q50, q75], right=False)
    else:
        # Si hay empates en los cuartiles, repartir por rangos ordinales para mantener 4 estados poblados
        simb = np.floor(4.0 * (stats.rankdata(ret, method="ordinal") - 1.0) / len(ret)).astype(int)
        avisos.append("Empates en cuartiles resueltos por rangos para conservar los 4 símbolos.")

    x = simb[:-1]
    y = simb[1:]
    n_trans = len(y)

    cx = np.bincount(x, minlength=4)
    cy = np.bincount(y, minlength=4)
    cxy = np.bincount(x * 4 + y, minlength=16)

    hx_plug, hx_mm = _entropia_mm(cx)
    hy_plug, hy_mm = _entropia_mm(cy)
    hxy_plug, hxy_mm = _entropia_mm(cxy)

    h_cond_mm = max(0.0, hxy_mm - hx_mm)
    mi_plug = max(0.0, hx_plug + hy_plug - hxy_plug)
    mi_mm = max(0.0, hx_mm + hy_mm - hxy_mm)
    ayuda_pct = 100.0 * mi_mm / hy_mm if hy_mm > 0 else 0.0

    # Contraste contra 500 permutaciones aleatorias de la secuencia de símbolos
    rng = np.random.default_rng(42)
    n_perm = 500
    mi_perms = np.empty(n_perm, dtype=float)
    for i in range(n_perm):
        perm = rng.permutation(simb)
        mi_perms[i] = _mi_plugin(perm[:-1], perm[1:])
    p_perm = float((1 + np.sum(mi_perms >= mi_plug)) / (n_perm + 1))

    if p_perm >= 0.05 or mi_mm <= 0.0:
        raise NoAporta(
            f"El {unidad_s} anterior no ayuda a predecir el siguiente más que el azar: "
            f"reducción de incertidumbre = {ayuda_pct:.1f}% (MI = {mi_mm:.4f} bits, p = {p_perm:.3f} en 500 permutaciones)."
        )

    # Matriz de transición P(siguiente | anterior) en %
    matriz = cxy.reshape(4, 4).astype(float)
    filas = matriz.sum(axis=1, keepdims=True)
    prob_trans = np.where(filas > 0, 100.0 * matriz / filas, 0.0)

    titular = (
        f"Saber cómo fue el {unidad_s} anterior reduce {ayuda_pct:.1f}% la incertidumbre del siguiente "
        f"(MI = {mi_mm:.3f} bits, p = {p_perm:.3f})."
    )

    # Figura: matriz de transición + distribución nula de 500 permutaciones
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    ax1.imshow(prob_trans, cmap="magma", vmin=0.0, vmax=max(50.0, float(prob_trans.max())))
    ax1.grid(False)
    ax1.set_xticks(range(4))
    ax1.set_xticklabels(ETIQUETAS_X)
    ax1.set_yticks(range(4))
    ax1.set_yticklabels(ETIQUETAS)
    ax1.set_xlabel(f"Siguiente {unidad_s}")
    ax1.set_ylabel(f"{unidad_s.capitalize()} anterior")
    ax1.set_title(f"El pasado recorta {ayuda_pct:.1f}% la incertidumbre del próximo paso")
    umbral_txt = 0.55 * max(50.0, float(prob_trans.max()))
    for r in range(4):
        for c in range(4):
            val = prob_trans[r, c]
            ax1.text(
                c, r, f"{val:.0f}%",
                ha="center", va="center", fontsize=9, fontweight="bold",
                color=FONDO if val >= umbral_txt else TEXTO,
            )

    ax2.hist(mi_perms, bins=24, color=SERIES[1], alpha=0.75, label="500 permutaciones (azar)")
    ax2.axvline(mi_plug, color=SERIES[3], lw=2.2, label=f"Observada ({mi_plug:.3f} bits)")
    ax2.set_xlabel("Información mutua plug-in (bits)")
    ax2.set_ylabel("Frecuencia (permutaciones)")
    ax2.set_title(f"Señal real vs azar (p = {p_perm:.3f} · MI MM = {mi_mm:.3f} bits)")
    ax2.legend(loc="upper right")

    metricas = {
        "Ayuda del período anterior (%)": round(ayuda_pct, 1),
        "Entropía H(Y) Miller-Madow (bits)": round(hy_mm, 3),
        "Entropía condicional H(Y|X) (bits)": round(h_cond_mm, 3),
        "Información mutua MM (bits)": round(mi_mm, 4),
        "p-valor (500 permutaciones)": round(p_perm, 4),
        "Transiciones analizadas": int(n_trans),
    }
    datos = {
        "etiquetas": ETIQUETAS,
        "matriz_transicion_pct": np.round(prob_trans, 1).tolist(),
        "entropia_bits": round(hy_mm, 4),
        "entropia_condicional_bits": round(h_cond_mm, 4),
        "mi_mm_bits": round(mi_mm, 4),
        "mi_plugin_bits": round(mi_plug, 4),
        "ayuda_pct": round(ayuda_pct, 2),
        "p_permutacion": round(p_perm, 4),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}
