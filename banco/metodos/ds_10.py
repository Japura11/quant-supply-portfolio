"""DS-10 · NLP: clasificación y señales desde texto logístico."""
from __future__ import annotations

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-10", "NLP"
ORIGEN = "notebook 10_DS10_NLP_Logistico"
PREGUNTA = "¿Qué urgencia o riesgo traen los correos, guías y alertas aduaneras?"


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    n = len(ds.serie)
    raise NoAplica(
        f"La serie '{ds.nombre}' tiene {n} números en '{ds.unidad}' y 0 textos: "
        "NLP exige documentos o mensajes de texto (correos, incidencias, notas)."
    )
