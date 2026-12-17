"""Arma los dos CSV peruanos del banco con data real, en formato local: ';', dd/mm/aaaa y coma decimal."""
import io
import re
import sys
import urllib.request
from pathlib import Path

import pandas as pd

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[1] / "00_Diagnostico"))
from datos.bcrp import descargar_bcrp  # noqa: E402

INEI = "https://www.inei.gob.pe/media/MenuRecursivo/indices_tematicos/5_actecon_kte_13.xlsm"


def a_peru(x: float) -> str:
    return f"{x:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")


def bvl() -> None:
    d = descargar_bcrp("PD38026MD", "2021-1-1")
    lineas = ["Fecha;Indice General BVL"] + [f"{f:%d/%m/%Y};{a_peru(v)}" for f, v in zip(d.fecha, d.valor)]
    (AQUI / "bvl_diario.csv").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print("bvl", len(d), d.fecha.min().date(), d.fecha.max().date())


def pbi() -> None:
    """PBI trimestral a precios constantes de 2007: cuadro 1 del INEI (filas: año y debajo sus trimestres I a IV)."""
    import openpyxl
    peticion = urllib.request.Request(INEI, headers={"User-Agent": "Mozilla/5.0"})
    hoja = openpyxl.load_workbook(io.BytesIO(urllib.request.urlopen(peticion, timeout=90).read()), data_only=True)["Cdro1"]
    romanos = {"I": 1, "II": 4, "III": 7, "IV": 10}
    lineas, anio = ["Fecha;PBI;Impuestos;VAB"], None
    ultima = (0, 0)
    for fila in hoja.iter_rows(min_row=8, values_only=True):
        rotulo = " ".join(str(c) for c in fila[1:3] if c is not None).strip()
        hallado = re.match(r"(\d{4})", rotulo)
        if hallado:
            anio = int(hallado.group(1))
        trimestre = re.search(r"\b(IV|III|II|I)\b", rotulo)
        if anio and trimestre and isinstance(fila[3], (int, float)):
            clave = (anio, romanos[trimestre.group(1)])
            if clave <= ultima:   # debajo del cuadro el INEI repite trimestres con notas y diferencias
                break
            ultima = clave
            lineas.append(f"01/{clave[1]:02d}/{anio};" + ";".join(a_peru(v) for v in fila[3:6]))
    assert len(lineas) > 70, f"Solo {len(lineas)} trimestres: ¿cambió el cuadro del INEI?"
    (AQUI / "pbi_trimestral_inei.csv").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print("pbi", len(lineas) - 1, lineas[1], lineas[-1])


if __name__ == "__main__":
    bvl()
    pbi()
