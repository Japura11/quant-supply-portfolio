"""QNT-02 · Volume Profile: requiere datos de volumen negociado junto al precio."""
from __future__ import annotations

from nucleo import BORDE, Dataset, Falla, FONDO, NoAplica, SERIES, SUAVE, TEXTO

ID, NOMBRE = "QNT-02", "Volume Profile"
ORIGEN = "notebook 02_Volume_Demand_Profile/1_Finance_Concept_VDP"
PREGUNTA = "¿En qué niveles de precio se concentra el mayor volumen negociado?"


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    # Ningún dataset del banco trae volumen negociado emparejado con el precio (OHLCV).
    raise NoAplica(
        f"Requiere volumen negociado emparejado con el precio (datos OHLCV); "
        f"'{ds.nombre}' solo aporta 1 serie de '{ds.unidad}' ({len(ds.serie)} datos, sin columna de volumen)."
    )
