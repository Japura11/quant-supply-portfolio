"""DS-03 · Red neuronal de grafos (GNN): riesgo en redes de suministro."""
from __future__ import annotations

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-03", "Red neuronal de grafos"
ORIGEN = "notebook 03_DS03_Graph_Neural_Network"
PREGUNTA = "¿Cómo se propaga un shock o quiebre a través de la red de proveedores?"


def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
    n = len(ds.serie)
    raise NoAplica(
        f"Solo entra 1 serie suelta ({n} datos de '{ds.nombre}', 1 nodo aislado y 0 aristas): "
        "una GNN exige un grafo de nodos conectados con variables por nodo."
    )
