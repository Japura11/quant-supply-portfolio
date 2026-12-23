"""Banco de pruebas: corre cada método del atlas sobre las mismas series y dice si funciona, falla o no aplica.

Contrato de un método (banco/metodos/<id>.py, por ejemplo ds_02.py):

    ID, NOMBRE = "DS-02", "Cambio de régimen · PELT"
    ORIGEN = "notebook 02_DS02_Changepoint_Detection/1_Finance_Concept"   # o la librería usada
    PREGUNTA = "¿Cuándo cambió de verdad el nivel de la serie?"

    def correr(ds: Dataset, panel: dict[str, Dataset]) -> dict:
        ...
        return {"titular": str, "metricas": {str: float | int | str}, "figura": Figure,
                "datos": dict, "avisos": [str]}

- No cumple lo que el método pide (pocos datos, sin efecto ARCH, texto, grafo...): raise NoAplica("motivo con números").
- El método corre pero su propio chequeo no pasa (no converge, residuos con estructura...): raise Falla("motivo con números").
- Cualquier otra excepción cuenta como falla por error de código.
- Nunca se simulan datos para que un método "funcione".
"""
from __future__ import annotations

import importlib
import json
import math
import sys
import time
import traceback
import warnings
from dataclasses import dataclass
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

CARPETA = Path(__file__).resolve().parent
SALIDA = CARPETA / "resultados"
sys.path.insert(0, str(CARPETA.parent / "00_Diagnostico"))

from datos.bcrp import cargar_catalogo, obtener_serie  # noqa: E402
from diagnostico.carga import cargar_tabla, limpiar_serie  # noqa: E402

# ── Marca Nebulosa ──────────────────────────────────────────────────────────
FONDO, SUPERFICIE, BORDE = "#0A0820", "#15123A", "#2A2560"
TEXTO, SUAVE = "#F1EEFF", "#A9A3D1"
SERIES = ["#9B7BFF", "#4F8BFF", "#35D0E8", "#FF7AC6", "#FFC46B"]
plt.rcParams.update({
    "figure.facecolor": SUPERFICIE, "axes.facecolor": SUPERFICIE, "savefig.facecolor": SUPERFICIE,
    "axes.edgecolor": BORDE, "axes.labelcolor": SUAVE, "xtick.color": SUAVE, "ytick.color": SUAVE,
    "text.color": TEXTO, "axes.titlecolor": TEXTO, "axes.titlesize": 11, "axes.titlelocation": "left",
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": BORDE,
    "grid.linewidth": 0.6, "legend.frameon": False, "legend.fontsize": 8, "font.size": 9,
    "font.family": ["Segoe UI", "DejaVu Sans"], "axes.prop_cycle": plt.cycler(color=SERIES),
    "figure.figsize": (9, 4), "figure.autolayout": True,
})


class NoAplica(Exception):
    """La serie no cumple lo que el método pide."""


class Falla(Exception):
    """El método corrió, pero su propio chequeo dice que el resultado no sirve."""


@dataclass(frozen=True)
class Dataset:
    id: str
    nombre: str
    unidad: str
    tipo: str            # "precio", "tasa", "indice" o "flujo"
    frecuencia: str      # "D" (días hábiles), "MS" o "QS"
    periodo: int         # ciclo estacional: 5, 12 o 4
    serie: pd.Series     # índice de fechas, float, sin nulos
    origen: str
    nota: str = ""

    def retornos(self) -> pd.Series:
        """Variación en %: logarítmica si la serie es positiva; diferencia simple si es una tasa."""
        s = self.serie
        if self.tipo == "tasa" or (s <= 0).any():
            return s.diff().dropna()
        return (np.log(s).diff() * 100).dropna()


TIPOS_BCRP = {"pbi_mensual": "indice", "produccion_manufacturera": "indice", "tipo_cambio": "precio",
              "ipc_lima": "indice", "tasa_interbancaria": "tasa", "cobre_lme": "precio", "importaciones_fob": "flujo"}
CSV_PERUANOS = [
    # archivo, columna, id, nombre, unidad, tipo, frecuencia, período
    ("bvl_diario.csv", "Indice General BVL", "bvl_diario", "Índice General BVL, diario (CSV)", "puntos", "precio", "D", 5),
    ("pbi_trimestral_inei.csv", "PBI", "pbi_trimestral", "PBI trimestral INEI (CSV)", "millones de S/ de 2007", "flujo", "QS", 4),
]


def cargar_datasets() -> dict[str, Dataset]:
    """Las 7 series del BCRP (en vivo o caché) y los CSV peruanos leídos con la carga de la app."""
    salida: dict[str, Dataset] = {}
    for entrada in cargar_catalogo():
        if entrada.get("archivo") is None:
            continue
        tabla, info = obtener_serie(entrada["codigo"])
        serie = limpiar_serie(tabla, "fecha", "valor", relleno="interpolar").valores
        salida[entrada["id"]] = Dataset(entrada["id"], entrada["etiqueta"], entrada["unidad"], TIPOS_BCRP[entrada["id"]],
                                        "MS", 12, serie, f"BCRP {entrada['codigo']} · {info['origen']}")
    for archivo, columna, id_, nombre, unidad, tipo, frecuencia, periodo in CSV_PERUANOS:
        series, _ = cargar_tabla((CARPETA / "datos" / archivo).read_bytes())
        tabla, nota = series[columna], ""
        if frecuencia == "D":   # bolsa: solo días con cotización, no se inventan fines de semana
            serie, quitados = sin_errores_de_digitacion(tabla.dropna().set_index("fecha")["valor"].sort_index())
            nota = "Se quitaron errores de la fuente: " + ", ".join(quitados) if quitados else ""
        else:
            serie = limpiar_serie(tabla, "fecha", "valor", relleno="interpolar").valores
        salida[id_] = Dataset(id_, nombre, unidad, tipo, frecuencia, periodo, serie, f"CSV {archivo}", nota)
    return salida


def sin_errores_de_digitacion(s: pd.Series) -> tuple[pd.Series, list[str]]:
    """Quita un día suelto que salta más de 15% y al día siguiente vuelve a menos de 3% de donde estaba."""
    antes, despues = s.shift(1), s.shift(-1)
    malo = ((s / antes - 1).abs() > 0.15) & ((s / despues - 1).abs() > 0.15) & ((despues / antes - 1).abs() < 0.03)
    return s[~malo], [f"{f:%d/%m/%Y} ({v:,.0f}, entre {antes[f]:,.0f} y {despues[f]:,.0f})" for f, v in s[malo].items()]


def _limpio(x):
    """Convierte a tipos JSON; NaN e infinitos pasan a None."""
    if isinstance(x, dict):
        return {str(k): _limpio(v) for k, v in x.items()}
    if isinstance(x, (list, tuple, np.ndarray, pd.Index)):
        return [_limpio(v) for v in x]
    if isinstance(x, pd.Series):
        return _limpio(x.tolist())
    if isinstance(x, (pd.Timestamp, np.datetime64)):
        return str(pd.Timestamp(x).date())
    if isinstance(x, (bool, np.bool_)):
        return bool(x)
    if isinstance(x, (int, np.integer)):
        return int(x)
    if isinstance(x, (float, np.floating)):
        return float(x) if math.isfinite(x) else None
    return x


def correr_celda(modulo, ds: Dataset, panel: dict[str, Dataset]) -> dict:
    celda = {"metodo": modulo.ID, "dataset": ds.id}
    inicio = time.perf_counter()
    np.random.seed(42)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            r = modulo.correr(ds, panel)
            archivo = f"{modulo.ID}__{ds.id}.png"
            r["figura"].savefig(SALIDA / archivo, dpi=130)
        # "falla": corrió y se muestra completo, pero su propio chequeo dice que la conclusión no sirve
        celda |= {"estado": "falla" if r.get("falla") else "funciona", "motivo": r["titular"], "metricas": _limpio(r["metricas"]),
                  "datos": _limpio(r.get("datos", {})), "avisos": r.get("avisos", []) + ([ds.nota] if ds.nota else []), "grafico": archivo}
    except NoAplica as e:
        celda |= {"estado": "no aplica", "motivo": str(e)}
    except Falla as e:
        celda |= {"estado": "falla", "motivo": str(e)}
    except Exception as e:   # error de código: se registra dónde
        ultimo = traceback.extract_tb(e.__traceback__)[-1]
        celda |= {"estado": "falla", "motivo": f"Error de código: {type(e).__name__}: {e} ({Path(ultimo.filename).name}:{ultimo.lineno})"}
    finally:
        plt.close("all")
    celda["segundos"] = round(time.perf_counter() - inicio, 2)
    return celda


def main(ids: list[str]) -> None:
    SALIDA.mkdir(exist_ok=True)
    panel = cargar_datasets()
    archivos = sorted(p.stem for p in (CARPETA / "metodos").glob("*_*.py"))
    for nombre in archivos:
        if ids and nombre.upper().replace("_", "-") not in ids:
            continue
        modulo = importlib.import_module(f"metodos.{nombre}")
        celdas = [correr_celda(modulo, ds, panel) for ds in panel.values()]
        ficha = {"id": modulo.ID, "nombre": modulo.NOMBRE, "origen": modulo.ORIGEN, "pregunta": modulo.PREGUNTA, "celdas": celdas}
        (SALIDA / f"{modulo.ID}.json").write_text(json.dumps(ficha, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"\n{modulo.ID} {modulo.NOMBRE}")
        for c in celdas:
            print(f"  {c['estado']:<10}{c['dataset']:<26}{c['segundos']:>6}s  {c['motivo'][:170]}")


if __name__ == "__main__":
    sys.path.insert(0, str(CARPETA))
    sys.modules["nucleo"] = sys.modules["__main__"]   # los métodos importan `nucleo`: misma clase NoAplica
    main([a.upper() for a in sys.argv[1:]])
