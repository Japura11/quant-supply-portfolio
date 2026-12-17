"""Módulo 00 · Diagnóstico previo al modelo (Quant-Supply Framework v5, Fase 3)."""
from .carga import (
    SerieInvalidaError,
    SerieLimpia,
    TablaLeida,
    cargar_tabla,
    detectar_columna_fecha,
    interpretar_fechas,
    leer_csv,
    limpiar_serie,
    minimo_por_frecuencia,
    separar_series,
    series_disponibles,
)
from .recomendador import Diagnostico, diagnosticar

__all__ = [
    "SerieInvalidaError",
    "SerieLimpia",
    "TablaLeida",
    "cargar_tabla",
    "detectar_columna_fecha",
    "interpretar_fechas",
    "leer_csv",
    "limpiar_serie",
    "minimo_por_frecuencia",
    "separar_series",
    "series_disponibles",
    "Diagnostico",
    "diagnosticar",
]
