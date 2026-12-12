"""Puente entre el diagnóstico (Python) y la figura Anatomy (HTML+JS ya construido con Node).

La figura se construye una sola vez con `node figura/build.mjs`. En tiempo de ejecución
la app solo reemplaza el bloque de datos entre los marcadores, así que no hace falta Node
en el servidor.
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

import numpy as np

from .recomendador import Diagnostico

CARPETA_FIGURA = Path(__file__).resolve().parent.parent / "figura"
PUNTOS_MAXIMOS_TRAZA = 160
PATRON_DATOS = re.compile(r"/\*DIAGNOSTICO_JSON\*/.*?/\*FIN\*/", re.DOTALL)


def _numero(valor: float) -> float:
    return 0.0 if valor is None or (isinstance(valor, float) and math.isnan(valor)) else float(valor)


def datos_para_figura(diagnostico: Diagnostico) -> dict:
    valores = diagnostico.serie.valores
    paso = max(1, math.ceil(len(valores) / PUNTOS_MAXIMOS_TRAZA))
    muestra = valores.iloc[::paso]
    minimo, maximo = float(muestra.min()), float(muestra.max())
    rango = maximo - minimo or 1.0
    formato_fecha = "%Y-%m-%d" if diagnostico.serie.frecuencia in ("D", "W") else "%Y-%m"
    m = diagnostico.modulos
    return {
        "normalizados": [round((v - minimo) / rango, 4) for v in muestra],
        "fechas": [f.strftime(formato_fecha) for f in muestra.index],
        "valores": [f"{v:,.2f}" for v in muestra],
        "relojes": {
            "A": _numero(min(m["A"].metricas["cv"], 1.5)),
            "B": _numero(m["B"].metricas["p_adf"]),
            "C": _numero(min(m["C"].metricas.get("curtosis", m["A"].metricas["curtosis"]), 15)),
            "D": _numero(m["D"].metricas["fuerza_estacional"]),
        },
        "sb": {"adi": _numero(min(m["G"].metricas["adi"], 4)), "cv2": _numero(min(m["G"].metricas["cv2"], 1.5))},
        "ganador": diagnostico.resultado_backtest.ganador,
    }


def html_figura(diagnostico: Diagnostico, tema: str = "dark") -> str:
    archivo = CARPETA_FIGURA / ("banco_diagnostico-light.html" if tema == "light" else "banco_diagnostico.html")
    plantilla = archivo.read_text(encoding="utf-8")
    assert PATRON_DATOS.search(plantilla), f"{archivo.name} no tiene el marcador de datos: reconstruye con node figura/build.mjs"
    carga = json.dumps(datos_para_figura(diagnostico), ensure_ascii=False, default=lambda x: float(np.asarray(x)))
    return PATRON_DATOS.sub(lambda _: f"/*DIAGNOSTICO_JSON*/{carga}/*FIN*/", plantilla, count=1)


# ── Figuras 2–5 (piezas): resorte, Galton, tamiz STL y riel del backtest ─────
PATRON_PIEZA = re.compile(r"/\*PIEZA_JSON\*/.*?/\*FIN\*/", re.DOTALL)
PIEZAS = ("resorte", "galton", "tamiz", "riel")


def _normalizar(valores, puntos: int = 140) -> list[float]:
    arreglo = np.asarray(valores, dtype=float)
    arreglo = arreglo[~np.isnan(arreglo)]
    if len(arreglo) == 0:
        return []
    paso = max(1, math.ceil(len(arreglo) / puntos))
    muestra = arreglo[::paso]
    minimo, maximo = float(muestra.min()), float(muestra.max())
    rango = maximo - minimo or 1.0
    return [round((v - minimo) / rango, 4) for v in muestra]


def datos_piezas(diagnostico: Diagnostico) -> dict:
    """Números que mueven las figuras 2–5. Todo sale del diagnóstico; nada se inventa en el JS."""
    m = diagnostico.modulos
    a, b, c, d = (m[k].metricas for k in "ABCD")
    valores = diagnostico.serie.valores.to_numpy()

    phi = _numero(b["phi"])
    resorte = {"phi": phi, "vida": None if not math.isfinite(b["vida_media"]) else round(b["vida_media"], 1),
               "caso": b["caso"], "hurst": _numero(b["hurst"])}

    contenedores = 15
    conteos, bordes = np.histogram(valores, bins=contenedores)
    centros = (bordes[:-1] + bordes[1:]) / 2
    ancho = bordes[1] - bordes[0]
    normal = len(valores) * ancho * np.exp(-0.5 * ((centros - valores.mean()) / valores.std(ddof=1)) ** 2) / (valores.std(ddof=1) * math.sqrt(2 * math.pi))
    tope = float(max(conteos.max(), normal.max())) or 1.0
    galton = {"barras": [round(float(x) / tope, 4) for x in conteos], "normal": [round(float(x) / tope, 4) for x in normal],
              "curtosis": round(_numero(a["curtosis"]), 2), "normal_aceptada": bool(c["normal_aceptada"]),
              "ganadora": c["distribucion_ganadora"]}

    comp = d["componentes"]
    if comp is not None:
        tamiz = {"tendencia": _normalizar(comp["tendencia"]), "estacional": _normalizar(comp["estacional"]),
                 "residuo": _normalizar(comp["residuo"]), "fs": _numero(d["fuerza_estacional"]), "ft": _numero(d["fuerza_tendencia"])}
    else:
        tamiz = {"tendencia": _normalizar(valores), "estacional": [], "residuo": [], "fs": 0.0, "ft": 0.0}

    r = diagnostico.resultado_backtest
    n = len(valores)
    horizonte = diagnostico.serie.horizonte
    ventanas = []
    if r.por_ventana is not None and r.cortes:
        retador = r.ganador if r.ganador != r.baseline else next((x for x in r.tabla.modelo if x not in ("Naive", "Seasonal naive")), None)
        for k, corte in enumerate(r.cortes):
            gana = bool(retador is not None and r.por_ventana[retador].iloc[k] < r.por_ventana[r.baseline].iloc[k])
            ventanas.append({"inicio": round(corte / n, 4), "fin": round(min(n, corte + horizonte) / n, 4), "gana": gana})
    riel = {"normalizados": _normalizar(valores, 200), "ventanas": ventanas, "ganador": r.ganador, "baseline": r.baseline,
            "metrica": r.metrica}
    return {"resorte": resorte, "galton": galton, "tamiz": tamiz, "riel": riel}


def html_pieza(diagnostico: Diagnostico, pieza: str, tema: str = "dark") -> str:
    assert pieza in PIEZAS, f"Pieza desconocida: {pieza}"
    archivo = CARPETA_FIGURA / (f"{pieza}-light.html" if tema == "light" else f"{pieza}.html")
    plantilla = archivo.read_text(encoding="utf-8")
    assert PATRON_PIEZA.search(plantilla), f"{archivo.name} no tiene el marcador: reconstruye con node figura/build_piezas.mjs"
    carga = json.dumps(datos_piezas(diagnostico)[pieza], ensure_ascii=False, default=lambda x: float(np.asarray(x)))
    return PATRON_PIEZA.sub(lambda _: f"/*PIEZA_JSON*/{carga}/*FIN*/", plantilla, count=1)
