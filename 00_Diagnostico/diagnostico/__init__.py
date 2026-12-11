"""Módulo 00 · Diagnóstico previo al modelo (Quant-Supply Framework v5, Fase 3)."""
from .carga import SerieInvalidaError, SerieLimpia, limpiar_serie
from .recomendador import Diagnostico, diagnosticar

__all__ = ["SerieInvalidaError", "SerieLimpia", "limpiar_serie", "Diagnostico", "diagnosticar"]
