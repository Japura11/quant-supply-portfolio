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
