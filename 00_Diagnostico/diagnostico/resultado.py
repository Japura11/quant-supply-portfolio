"""Contrato común de salida de cada módulo del diagnóstico."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class Prueba:
    nombre: str            # p. ej. "ADF"
    estadistico: float | None
    p_valor: float | None
    conclusion: str        # una frase, en lenguaje de planner
    clave_texto: str       # llave en textos.EXPLICACIONES para la ficha didáctica


@dataclass
class ResultadoModulo:
    letra: str             # "A".."G" como en la spec v5
    titulo: str
    pregunta: str          # la pregunta de negocio que responde
    metricas: dict[str, Any] = field(default_factory=dict)
    pruebas: list[Prueba] = field(default_factory=list)
    veredicto: str = ""    # qué decide este módulo, en una línea
