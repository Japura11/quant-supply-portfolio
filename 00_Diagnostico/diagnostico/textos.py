"""Textos de la app: fichas completas, Tabla Maestra de la spec v5 y fórmulas con los números del usuario.

- FICHAS: una ficha por prueba o modelo (fichas_pruebas + fichas_modelos), formato de la Guía Maestra.
- TABLA_MAESTRA: las filas EDA → MODELO de la spec v5, cada una con su regla evaluada sobre el diagnóstico.
- formula_viva(): la fórmula de la ficha evaluada con las métricas reales de la serie.
"""
from __future__ import annotations

import math

from . import config
from .fichas_modelos import FICHAS_MODELOS
from .fichas_pruebas import FICHAS_PRUEBAS

FICHAS: dict[str, dict] = {**FICHAS_PRUEBAS, **FICHAS_MODELOS}

# Las 7 estructuras transversales de la Guía Maestra (el esqueleto que comparten los 30 modelos)
ESTRUCTURAS: dict[str, str] = {
    "retorno al equilibrio": "Un desvío genera una fuerza que lo corrige: Hooke, AR(1), cointegración, GARCH, shrinkage.",
    "diagonalización": "Descomponer en modos independientes: Fourier/STL, PCA, factores, espectro de un grafo.",
    "difusión": "Un shock se reparte en el espacio o en la red: calor, browniano, GNN.",
    "curva S": "Crecimiento que se satura: Bass, logística, activación neuronal.",
    "memoria larga": "El pasado lejano sigue pesando: Hurst, ARFIMA, HAR, GARCH persistente.",
    "pocos factores latentes": "Muchas variables movidas por pocos ejes: PCA, Fama-French, HMM.",
    "incertidumbre honesta": "Cuantificar lo que no se sabe sin suponer de más: EVT, cuantiles, conformal, backtest.",
}

# Qué fichas se muestran en cada módulo, además de las de su tabla de pruebas
FICHAS_MODULO: dict[str, dict] = {
    "A": dict(analogia="El triaje en emergencias: antes de cualquier examen, signos vitales. Cuántos datos, cuántos ceros, cuánto varía.",
              decide="Si hay historia suficiente, si la demanda es intermitente y cuánto varía (CV → clase X/Y/Z).",
              claves=["perfil"]),
    "B": dict(analogia="Revisar si el paciente está en reposo o corriendo: no se mide igual el pulso en los dos casos.",
              decide="Cuántas veces diferenciar (d en ARIMA), si hay memoria larga y si hubo un quiebre que parte la historia.",
              claves=["rolling"]),
    "C": dict(analogia="La talla de la ropa: el SS clásico asume talla M (Normal). Si la demanda es talla XL en la cola, el SS queda corto.",
              decide="Cómo calcular el stock de seguridad: z·σ, percentil de otra distribución, cuantil o EVT.",
              claves=["qq", "aic", "cuantil", "evt"]),
    "D": dict(analogia="El electrocardiograma: el ACF y el PACF son la huella del latido. Cada patrón tiene su diagnóstico.",
              decide="Si el modelo necesita componente estacional, cuántas estaciones hay y si el SS debe ser dinámico.",
              claves=["acf_pacf", "periodograma"]),
    "F": dict(analogia="Las piedras en el arroz: hay que sacarlas antes de cocinar, pero no confundirlas con granos grandes.",
              decide="Qué puntos clasificar antes de modelar: error (imputar), evento (dummy) o desconocido (preguntar).",
              claves=["mad", "iqr"]),
    "G": dict(analogia="La clasificación de pacientes por tipo de sangre: define qué tratamiento es compatible antes de recetar.",
              decide="La familia de modelos compatible: Smooth → ETS/ARIMA, Intermittent → Croston, Lumpy → TSB y revisar si conviene tener stock.",
              claves=["syntetos_boylan"]),
}

PRINCIPIO = ("Diagnóstico antes que modelo: cada test tiene una consecuencia de modelado y el backtest contra el ingenuo "
             "decide al final. Un modelo que no le gana al naive solo agrega costo de mantenimiento.")

# ── Tabla Maestra spec v5 ───────────────────────────────────────────────────
# estado: "backtest" = el modelo compite en esta app; "receta" = la app lo recomienda pero no lo entrena;
# "fuera" = requiere datos que una serie univariada no tiene (módulo E, jerarquías, dip test).
TABLA_MAESTRA: list[dict] = [
    dict(id="A1", modulo="A", condicion="n < 24 observaciones", modelo="TimesFM zero-shot o análogos de familia", estado="receta"),
    dict(id="A2", modulo="A", condicion="% ceros > 30 %", modelo="Ir al módulo G (Syntetos-Boylan)", estado="backtest"),
    dict(id="B1", modulo="B", condicion="ADF rechaza + KPSS no rechaza", modelo="ARIMA(p,0,q)", estado="backtest"),
    dict(id="B2", modulo="B", condicion="ADF no rechaza + KPSS rechaza", modelo="ARIMA(p,1,q)", estado="backtest"),
    dict(id="B3", modulo="B", condicion="ADF no rechaza + Hurst > 0.65", modelo="ARFIMA(p,d,q)", estado="receta"),
    dict(id="B4", modulo="B", condicion="ADF rechaza + Hurst < 0.40", modelo="ETS(A,N,N) / nivel local", estado="backtest"),
    dict(id="B5", modulo="B", condicion="Quiebre estructural (QLR)", modelo="Prophet changepoints / dummy / truncar", estado="receta"),
    dict(id="C1", modulo="C", condicion="Normal no rechazada y CV < 0.5", modelo="SS = z·σ·√L", estado="backtest"),
    dict(id="C2", modulo="C", condicion="No Normal, asimetría > 1, gana Log-normal", modelo="SS por percentil Log-normal; log del target", estado="receta"),
    dict(id="C3", modulo="C", condicion="Curtosis > 3, gana Gamma", modelo="SS por percentil Gamma/NegBin; regresión cuantílica", estado="receta"),
    dict(id="C4", modulo="C", condicion="Curtosis > 5", modelo="GPD para SS extremo", estado="backtest"),
    dict(id="C5", modulo="C", condicion="ADI > 1.32 y CV² < 0.49 (Intermittent)", modelo="Croston", estado="backtest"),
    dict(id="C6", modulo="C", condicion="ADI > 1.32 y CV² > 0.49 (Lumpy)", modelo="IMAPA / TSB", estado="receta"),
    dict(id="D1", modulo="D", condicion="Fs > 0.6 (estacionalidad fuerte)", modelo="SARIMA o AutoETS estacional", estado="backtest"),
    dict(id="D2", modulo="D", condicion="Periodograma con dos picos (doble estacionalidad)", modelo="Prophet / TBATS / MSTL", estado="receta"),
    dict(id="D3", modulo="D", condicion="Ljung-Box rechaza sobre residuos del modelo base", modelo="NHITS / NBEATS / TFT", estado="receta"),
    dict(id="D4", modulo="D", condicion="ARCH p < 0.05", modelo="GARCH(1,1) para SS dinámico", estado="receta"),
    dict(id="E1", modulo="E", condicion="Spearman > 0.5 + Granger con exógena X", modelo="ARIMAX con X(t−k)", estado="fuera"),
    dict(id="E2", modulo="E", condicion="Spearman ≈ 0 pero información mutua > 0", modelo="XGBoost / LSTM multivariado", estado="fuera"),
    dict(id="E3", modulo="E", condicion="50+ exógenas, VIF > 10", modelo="LassoCV / RidgeCV", estado="fuera"),
    dict(id="E4", modulo="E", condicion="Dos SKUs cointegrados", modelo="VECM / spread", estado="fuera"),
    dict(id="F1", modulo="F", condicion="Dip test bimodal", modelo="Markov switching / HMM 2 estados", estado="fuera"),
    dict(id="G1", modulo="G", condicion="Smooth", modelo="AutoARIMA / AutoETS", estado="backtest"),
    dict(id="G2", modulo="G", condicion="Erratic", modelo="SARIMAX o DL; SS elevado", estado="receta"),
    dict(id="G3", modulo="G", condicion="Portafolio jerárquico incoherente", modelo="MinT reconciliation", estado="fuera"),
]

POR_QUE_FUERA = {
    "E": "El módulo E necesita variables exógenas (precio, promo, clima, otro SKU). La app recibe una sola serie.",
    "F1": "El dip test de Hartigan no está en scipy/statsmodels; la bimodalidad se ve en el histograma del módulo C.",
    "G3": "MinT necesita la jerarquía completa (SKU → categoría → total).",
}


def _nan(x) -> bool:
    return x is None or (isinstance(x, float) and math.isnan(x))


def evaluar_tabla(diag) -> list[dict]:
    """Marca qué filas de la Tabla Maestra se cumplen para esta serie."""
    a, b, c, d, g = (diag.modulos[k].metricas for k in "ABCDG")
    p_adf, p_kpss, h = b["p_adf"], b["p_kpss"], b["hurst"]
    picos = d.get("picos_periodograma") or []
    # doble estacionalidad: dos picos con ≥ 10 % de la energía que no sean armónicos (período doble) uno del otro
    dos_picos = (len(picos) >= 2 and picos[1][1] > 0.10
                 and all(abs(picos[0][0] / picos[1][0] - r) > 0.2 for r in (2, 0.5)))
    reglas = {
        "A1": a["n"] < config.N_HISTORIA_CORTA,
        "A2": a["pct_ceros"] > config.PCT_CEROS_INTERMITENTE,
        "B1": p_adf < 0.05 and p_kpss >= 0.05,
        "B2": p_adf >= 0.05 and p_kpss < 0.05,
        "B3": p_adf >= 0.05 and not _nan(h) and h > 0.65,
        "B4": p_adf < 0.05 and not _nan(h) and h < 0.40,
        "B5": bool(b["hay_quiebre"]),
        "C1": bool(c["normal_aceptada"]) and a["cv"] < 0.5,
        "C2": not c["normal_aceptada"] and a["asimetria"] > 1 and c["distribucion_ganadora"] == "Log-normal",
        "C3": not c["normal_aceptada"] and a["curtosis"] > 3 and c["distribucion_ganadora"] == "Gamma",
        "C4": a["curtosis"] > 5,
        "C5": g["cuadrante"] == "Intermittent",
        "C6": g["cuadrante"] == "Lumpy",
        "D1": not _nan(d["fuerza_estacional"]) and d["fuerza_estacional"] > 0.6,
        "D2": dos_picos,
        "D3": None,   # se evalúa sobre los residuos del ganador, no de la serie
        "D4": d["p_arch"] < 0.05,
        "G1": g["cuadrante"] == "Smooth",
        "G2": g["cuadrante"] == "Erratic",
    }
    filas = []
    for fila in TABLA_MAESTRA:
        nota = (POR_QUE_FUERA.get(fila["id"]) or POR_QUE_FUERA.get(fila["modulo"], "")) if fila["estado"] == "fuera" else ""
        filas.append({**fila, "activa": reglas.get(fila["id"]), "nota": nota})
    return filas


# ── Fórmulas con los números del usuario ───────────────────────────────────
def _f(x, dec: int = 2) -> str:
    if _nan(x):
        return r"\text{n/d}"
    if math.isinf(x):
        return r"\infty"
    return f"{x:,.{dec}f}".replace(",", r"{,}")


def formula_viva(clave: str, diag) -> list[str]:
    """Devuelve la fórmula principal de la ficha con los valores reales sustituidos."""
    m = diag.modulos
    a, b, c, d, f, g = (m[k].metricas for k in "ABCDFG")
    if clave == "perfil":
        return [rf"CV=\frac{{s}}{{\bar y}}=\frac{{{_f(a['desviacion'])}}}{{{_f(a['media'])}}}={_f(a['cv'], 3)}",
                rf"\text{{asimetría}}={_f(a['asimetria'])}\qquad \text{{curtosis}}={_f(a['curtosis'])}\qquad p_{{95}}={_f(a['p95'])}"]
    if clave == "adf":
        return [rf"\tau={_f(b['adf_estadistico'])}\quad\text{{vs crítico 5\%}}={_f(b['criticos_adf']['5%'])}\quad(p={_f(b['p_adf'], 3)},\ {b['lags_adf']}\text{{ rezagos}})",
                rf"\phi=1+\hat\gamma={_f(b['phi'], 3)}\qquad t_{{1/2}}=\frac{{\ln 0.5}}{{\ln\phi}}={_f(b['vida_media'], 1)}\ \text{{períodos}}"]
    if clave == "kpss":
        return [rf"\text{{KPSS}}={_f(b['kpss_estadistico'], 3)}\quad\text{{vs crítico 5\%}}={_f(b['criticos_kpss']['5%'], 3)}\quad(p={_f(b['p_kpss'], 3)})"]
    if clave == "phillips_perron":
        return [rf"Z_t={_f(b['pp_estadistico'])}\quad(p={_f(b['p_pp'], 3)})"]
    if clave == "hurst":
        h, L = b["hurst"], 9
        razon = L ** h / L ** 0.5 if not _nan(h) else float("nan")
        return [rf"\hat H=\text{{pendiente de }}\log\tfrac RS\text{{ contra }}\log n={_f(h)}",
                rf"\frac{{SS(H)}}{{SS(0.5)}}=\frac{{{L}^{{{_f(h)}}}}}{{{L}^{{0.5}}}}={_f(razon)}\quad\text{{con lead time }}L={L}"]
    if clave == "qlr":
        critico = config.QLR_VALOR_CRITICO_5PCT
        fecha = f"{b['fecha_quiebre']:%Y-%m}" if b.get("fecha_quiebre") is not None else "n/d"
        veredicto = f"quiebre en {fecha}" if b["hay_quiebre"] else "sin quiebre"
        return [rf"\sup F={_f(b['sup_f'], 1)}\quad\text{{vs crítico Andrews 5\%}}={_f(critico)}\ \Rightarrow\ \text{{{veredicto}}}"]
    if clave == "shapiro":
        return [rf"W={_f(c['shapiro_w'], 4)}"]
    if clave == "anderson":
        return [rf"A^2={_f(c['anderson_a2'], 3)}\quad\text{{vs crítico 5\%}}={_f(c['anderson_critico_5'], 3)}"]
    if clave == "jarque_bera":
        return [rf"JB=\frac{{{a['n']}}}{{6}}\left(({_f(c['asimetria'])})^2+\frac{{({_f(c['curtosis'])}-3)^2}}{{4}}\right)={_f(c['jb'], 1)}\quad\text{{vs }}\chi^2_{{2;0.95}}=5.99"]
    if clave == "aic":
        tabla = c.get("tabla_aic") or {}
        return [r"AIC:\ " + r",\ ".join(rf"\text{{{nombre}}}={_f(v, 1)}" for nombre, v in tabla.items())] if tabla else []
    if clave == "cuantil":
        return [rf"SS_{{90}}=Q_{{0.9}}-Q_{{0.5}}={_f(a['p90'])}-{_f(a['p50'])}={_f(c['ss_cuantil_90'])}\quad\text{{vs}}\quad 1.28\,s={_f(1.2816 * c['desviacion'])}"]
    if clave == "evt":
        gpd = c.get("gpd")
        if not gpd:
            return [r"\text{Menos de 15 excesos sobre el p90: no hay cola que ajustar.}"]
        return [rf"u={_f(gpd['umbral'])},\ \hat\xi={_f(gpd['xi'], 3)},\ \hat\beta={_f(gpd['beta'])},\ k/n={_f(gpd['proporcion'], 3)}",
                rf"\hat q_{{0.99}}^{{GPD}}={_f(gpd['cuantil'])}\quad\text{{vs}}\quad \bar y+2.33\,s={_f(gpd['cuantil_normal'])}"]
    if clave == "ljung_box":
        return [rf"Q={_f(d['estadistico_ljung_box'], 1)}\quad(h={d['lags_ljung_box']},\ p={_f(d['p_ljung_box'], 4)})"]
    if clave == "stl":
        return [] if _nan(d["fuerza_estacional"]) else [rf"F_S={_f(d['fuerza_estacional'])}\qquad F_T={_f(d['fuerza_tendencia'])}"]
    if clave == "periodograma":
        picos = d.get("picos_periodograma") or []
        return [r"\text{Picos: }" + r",\ ".join(rf"\text{{período }}{_f(p, 1)}\ ({_f(100 * e, 0)}\%)" for p, e in picos)] if picos else []
    if clave == "arch":
        return [rf"LM=nR^2={_f(d['arch_lm'])}\quad(q={d['lags_arch']},\ p={_f(d['p_arch'], 4)})"]
    if clave == "mad":
        return [rf"|M_i|>3.5\ \Rightarrow\ {f['n_outliers']}\ \text{{outliers (MAD o IQR)}}"]
    if clave == "iqr":
        return [rf"\text{{vallas 3·IQR: }}[{_f(f['limite_inferior_iqr'])},\ {_f(f['limite_superior_iqr'])}]"]
    if clave == "syntetos_boylan":
        return [rf"ADI={_f(g['adi'])}\quad CV^2={_f(g['cv2'], 3)}\ \Rightarrow\ \text{{{g['cuadrante']}}}"]
    if clave == "backtest":
        r = diag.resultado_backtest
        fila_baseline = r.tabla[r.tabla.modelo == r.baseline].iloc[0]
        if r.ganador == r.baseline:
            retadores = r.tabla[~r.tabla.modelo.isin(["Naive", "Seasonal naive"])]
            if retadores.empty:
                return []
            mejor = retadores.iloc[0]
            return [rf"{r.metrica}_{{\text{{{mejor.modelo}}}}}={_f(mejor[r.metrica], 3)}\quad\text{{no baja 5\% a}}\quad {r.metrica}_{{\text{{{r.baseline}}}}}={_f(fila_baseline[r.metrica], 3)}\ \Rightarrow\ \text{{gana el baseline}}"]
        fila_ganador = r.tabla[r.tabla.modelo == r.ganador].iloc[0]
        return [rf"{r.metrica}_{{\text{{{r.ganador}}}}}={_f(fila_ganador[r.metrica], 3)}\quad\text{{vs}}\quad {r.metrica}_{{\text{{{r.baseline}}}}}={_f(fila_baseline[r.metrica], 3)}"]
    return []
