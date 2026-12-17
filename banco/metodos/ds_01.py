"""DS-01 · Causal Forest: efecto heterogéneo de una intervención."""
from __future__ import annotations

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-01", "Causal Forest"
ORIGEN = "notebook 01_DS01_Causal_Forest"
PREGUNTA = "¿En qué segmento funciona de verdad una intervención (promo o cambio de precio)?"


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    n = len(ds.serie)
    raise NoAplica(
        f"Solo entra 1 serie agregada ({n} datos de '{ds.nombre}', 0 columnas de tratamiento y 0 controles): "
        "Causal Forest exige una variable de intervención y unidades tratadas vs. no tratadas."
    )
