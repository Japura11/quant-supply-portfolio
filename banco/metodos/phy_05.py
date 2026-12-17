"""PHY-05 · Difusión de calor en red: grafo de correlación y laplaciano sobre las 7 series BCRP."""
from __future__ import annotations

import matplotlib.pyplot as plt
import networkx as nx
import numpy as np
import pandas as pd
from scipy import linalg, stats

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "PHY-05", "Difusión de calor en red"
ORIGEN = "notebook 05_HEAT_DIFFUSION (grafo de correlación + laplaciano + exp(-tL))"
PREGUNTA = "¿Cómo se propaga un shock desde el PBI mensual hacia las demás series conectadas?"

ETIQUETAS = {
    "pbi_mensual": "PBI mensual",
    "produccion_manufacturera": "Manufactura",
    "tipo_cambio": "Tipo cambio",
    "ipc_lima": "IPC Lima",
    "tasa_interbancaria": "Tasa interb.",
    "cobre_lme": "Cobre LME",
    "importaciones_fob": "Importaciones",
}


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    if ds.id != "pbi_mensual":
        raise NoAplica("Método de panel: se corre una vez con las 7 series mensuales; ver la celda PBI mensual")

    mensuales = [d for d in panel.values() if d.frecuencia == "MS"]
    if len(mensuales) < 3:
        raise NoAplica(f"Solo {len(mensuales)} series mensuales; requiere al menos 3 para formar red.")

    df_ret = pd.DataFrame({d.id: d.retornos() for d in mensuales}).dropna()
    n, p = df_ret.shape
    if n < 36:
        raise NoAplica(f"Solo {n} meses alineados entre las {p} series; pide mínimo 36.")

    cols = list(df_ret.columns)
    nombres = [ETIQUETAS.get(c, c) for c in cols]

    # Correlaciones por pares con corrección por pruebas múltiples (Holm-Bonferroni)
    pares = []
    for i in range(p):
        for j in range(i + 1, p):
            r_val, p_val = stats.pearsonr(df_ret.iloc[:, i].to_numpy(), df_ret.iloc[:, j].to_numpy())
            pares.append((i, j, float(r_val), float(p_val)))

    pares.sort(key=lambda x: x[3])
    m = len(pares)
    aristas_sig = []
    max_adj = 0.0
    for rank, (i, j, r_val, p_val) in enumerate(pares):
        p_holm = min(1.0, p_val * (m - rank))
        max_adj = max(max_adj, p_holm)
        if max_adj < 0.05:
            aristas_sig.append((i, j, r_val, max_adj))

    if len(aristas_sig) < 2:
        raise NoAplica(
            f"Solo {len(aristas_sig)} correlación significativa tras corrección de Holm (p < 0.05): "
            f"la red no tiene suficientes enlaces para modelar difusión."
        )

    G = nx.Graph()
    for idx, nom in enumerate(nombres):
        G.add_node(idx, nombre=nom, id=cols[idx])

    W = np.zeros((p, p), dtype=float)
    for i, j, r_val, p_holm in aristas_sig:
        peso = abs(r_val)
        W[i, j] = peso
        W[j, i] = peso
        G.add_edge(i, j, weight=peso, r=r_val, p_holm=p_holm)

    idx_origen = cols.index("pbi_mensual")
    if G.degree(idx_origen) == 0:
        raise NoAplica(
            f"PBI mensual no tiene enlaces significativos (Holm p < 0.05) con las demás series: "
            f"no se puede iniciar la difusión desde este nodo."
        )

    # Laplaciano simétrico L = D - W y solución exacta u(t) = exp(-t L) u(0)
    L = np.diag(W.sum(axis=1)) - W
    comp_origen = sorted(nx.node_connected_component(G, idx_origen))
    L_comp = L[np.ix_(comp_origen, comp_origen)]
    eigs_comp = np.sort(np.linalg.eigvalsh(L_comp))
    lambda2 = float(eigs_comp[1]) if len(eigs_comp) >= 2 else 0.0
    if lambda2 <= 1e-8:
        raise Falla(f"Conectividad algebraica nula (λ2 = {lambda2:.2e}): la componente no difunde.")

    tau_red = 1.0 / lambda2
    t_max = float(min(20.0, max(4.0, 3.0 * tau_red)))
    t_grid = np.linspace(0.0, t_max, 60)

    u0 = np.zeros(p, dtype=float)
    u0[idx_origen] = 1.0
    trayectorias = np.zeros((len(t_grid), p), dtype=float)
    for k, tk in enumerate(t_grid):
        trayectorias[k] = linalg.expm(-tk * L) @ u0

    # Chequeo posterior: conservación de masa térmica y propagación real hacia vecinos
    err_masa = float(np.max(np.abs(trayectorias.sum(axis=1) - 1.0)))
    otros = [i for i in comp_origen if i != idx_origen]
    max_recepcion = float(np.max(trayectorias[-1, otros])) if otros else 0.0
    if err_masa > 1e-5 or max_recepcion < 0.01:
        raise Falla(f"Difusión numéricamente inconsistente (error de masa = {err_masa:.2e}, recepción = {max_recepcion:.3f}).")

    # Identificar el receptor más rápido (mayor señal en t = 0.25 * tau_red)
    idx_eval = int(np.argmin(np.abs(t_grid - 0.25 * tau_red)))
    idx_eval = max(1, idx_eval)
    receptor_idx = max(otros, key=lambda i: float(trayectorias[idx_eval, i]))
    receptor_nombre = nombres[receptor_idx]
    eq_comp = 1.0 / len(comp_origen)
    r_max = max(abs(a[2]) for a in aristas_sig)
    densidad = float(nx.density(G))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.4, 4.4), gridspec_kw={"width_ratios": [1.05, 1.2]})

    # Panel izquierdo: grafo de correlaciones significativas
    pos = nx.circular_layout(G)
    for i, j, r_val, _ in aristas_sig:
        x0, y0 = pos[i]
        x1, y1 = pos[j]
        estilo = "-" if r_val >= 0 else "--"
        color_e = SERIES[2] if r_val >= 0 else SERIES[3]
        ax1.plot([x0, x1], [y0, y1], color=color_e, lw=1.0 + 3.0 * abs(r_val), ls=estilo, alpha=0.8, zorder=1)
        dist_e = float(np.hypot(x1 - x0, y1 - y0))
        peso_pos = 0.36 if dist_e > 1.2 else 0.50
        ax1.text(
            peso_pos * x0 + (1.0 - peso_pos) * x1,
            peso_pos * y0 + (1.0 - peso_pos) * y1,
            f"{r_val:+.2f}",
            color=SUAVE,
            fontsize=7,
            ha="center",
            va="center",
            bbox={"facecolor": FONDO, "edgecolor": "none", "alpha": 0.7, "pad": 1.0},
        )

    for idx in range(p):
        x, y = pos[idx]
        if idx == idx_origen:
            col_n = SERIES[3]
        elif idx in comp_origen:
            col_n = SERIES[0]
        else:
            col_n = SUAVE
        ax1.scatter([x], [y], s=230, color=col_n, edgecolors=TEXTO, linewidths=1.0, zorder=3)
        ax1.text(x * 1.24, y * 1.20, nombres[idx], color=TEXTO, fontsize=8, ha="center", va="center")

    ax1.set_xlim(-1.55, 1.55)
    ax1.set_ylim(-1.45, 1.45)
    ax1.axis("off")
    ax1.set_title(f"Red significativa ({len(aristas_sig)} enlaces; sólido +, punteado −)", fontsize=9.5)

    # Panel derecho: difusión del shock desde PBI mensual
    ax2.plot(t_grid, trayectorias[:, idx_origen], color=SERIES[3], lw=1.9, label=f"{nombres[idx_origen]} (origen)")
    paleta_otros = [SERIES[0], SERIES[1], SERIES[2], SERIES[4], TEXTO, SUAVE]
    otros_ordenados = sorted(otros, key=lambda i: float(trayectorias[idx_eval, i]), reverse=True)
    for k_i, idx in enumerate(otros_ordenados):
        ax2.plot(
            t_grid,
            trayectorias[:, idx],
            color=paleta_otros[k_i % len(paleta_otros)],
            lw=1.4,
            label=nombres[idx],
        )
    ax2.axhline(eq_comp, color=BORDE, lw=1.1, ls="--", label=f"Equilibrio ({eq_comp:.2f})")
    ax2.set_xlabel("Tiempo de difusión (u.a.)")
    ax2.set_ylabel("Fracción del shock")
    ax2.set_ylim(0.0, 1.02)
    ax2.set_title(f"El shock en PBI mensual llega primero a {receptor_nombre}", fontsize=10)
    ax2.legend(loc="upper right", fontsize=7.5)

    aislados = [nombres[i] for i in range(p) if i not in comp_origen]
    avisos = [
        "El grafo es de correlación contemporánea de retornos mensuales, no causal ni direccional.",
    ]
    if aislados:
        avisos.append(f"Fuera de la componente de PBI mensual (sin enlace Holm p<0.05): {', '.join(aislados)}.")

    titular = (
        f"Un shock en PBI mensual se difunde primero a {receptor_nombre} dentro de {len(comp_origen)} de {p} series "
        f"conectadas ({len(aristas_sig)} enlaces significativos, τ={tau_red:.2f})."
    )
    return {
        "titular": titular,
        "metricas": {
            "Nodos en componente": f"{len(comp_origen)} de {p}",
            "Enlaces significativos": len(aristas_sig),
            "Densidad de la red": round(densidad, 3),
            "Conectividad algebraica (λ2)": round(lambda2, 3),
            "Tiempo relajación (1/λ2)": round(tau_red, 2),
            "Primer receptor": receptor_nombre,
            "Correlación |r| máxima": round(r_max, 3),
        },
        "figura": fig,
        "datos": {
            "nodos": nombres,
            "aristas": [
                {"origen": nombres[i], "destino": nombres[j], "r": round(r_val, 4), "p_holm": round(ph, 5)}
                for i, j, r_val, ph in aristas_sig
            ],
            "t_difusion": [round(float(v), 3) for v in t_grid],
            "curvas": {nombres[i]: [round(float(v), 4) for v in trayectorias[:, i]] for i in comp_origen},
            "lambda2": round(lambda2, 4),
            "equilibrio": round(eq_comp, 4),
        },
        "avisos": avisos,
    }
