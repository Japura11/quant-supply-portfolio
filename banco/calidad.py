"""Corre el módulo de calidad sobre las nueve series del banco y mide si acierta: python banco/calidad.py

Escribe banco/calidad.json con el informe de cada serie y el contraste contra lo que pasó al correr cada método.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nucleo import CARPETA, CORTE, CSV_PERUANOS, SALIDA, TIPOS_BCRP, cargar_catalogo, cargar_tabla  # noqa: E402
from diagnostico.calidad import CUIDADO, DE_PANEL, NO, OTROS_DATOS, SI, analizar_calidad  # noqa: E402

HERMANAS = {"bvl_diario": 1, "pbi_trimestral": 3}   # series con las que se puede comparar: las otras seis mensuales del BCRP, o las columnas del mismo CSV


def series_crudas() -> dict[str, tuple[pd.DataFrame, str]]:
    """Los datos tal como llegan, sin las limpiezas del banco: aquí los errores deben verse."""
    salida = {e["id"]: (pd.read_csv(CORTE / f"{e['codigo']}.csv"), TIPOS_BCRP[e["id"]]) for e in cargar_catalogo() if e.get("archivo") is not None}
    for archivo, columna, id_, _, _, tipo, _, _ in CSV_PERUANOS:
        salida[id_] = (cargar_tabla((CARPETA / "datos" / archivo).read_bytes())[0][columna], tipo)
    return salida


def contrastar(informes: dict[str, dict]) -> dict:
    """Solo métodos que una serie sola puede alimentar; los que piden otros datos se aciertan sin mérito."""
    cuenta = {v: {} for v in (SI, CUIDADO, NO)}
    fuera = []
    for ruta in sorted(SALIDA.glob("*.json")):
        ficha = json.loads(ruta.read_text(encoding="utf-8"))
        if ficha["id"] in OTROS_DATOS or ficha["id"] in DE_PANEL:
            continue
        for c in ficha["celdas"]:
            dicho = next(m for m in informes[c["dataset"]]["metodos"] if m["id"] == ficha["id"])
            cuenta[dicho["veredicto"]][c["estado"]] = cuenta[dicho["veredicto"]].get(c["estado"], 0) + 1
            if (dicho["veredicto"] == SI) != (c["estado"] == "funciona") and dicho["veredicto"] != CUIDADO:
                fuera.append(dict(metodo=ficha["id"], dataset=c["dataset"], dijo=dicho["veredicto"], paso=c["estado"], razon=dicho["razon"]))
    return dict(cuenta=cuenta, desaciertos=fuera)


if __name__ == "__main__":
    hoy = pd.Timestamp((CORTE / "FECHA.txt").read_text(encoding="utf-8").strip())
    informes = {id_: analizar_calidad(df, tipo, hoy=hoy, n_series=HERMANAS.get(id_, 7)) for id_, (df, tipo) in series_crudas().items()}
    contraste = contrastar(informes)
    for id_, (df, _) in series_crudas().items():   # la línea que dibuja la página: hasta 400 puntos, sin perder las fechas marcadas
        marcadas = {f for r in informes[id_]["revisiones"] for f in r["fechas"]}
        fechas = pd.to_datetime(df["fecha"]).dt.strftime("%Y-%m-%d")
        ver = (df.index % max(1, len(df) // 400) == 0) | fechas.isin(marcadas)
        informes[id_]["linea"] = [[f, round(float(v), 2)] for f, v in zip(fechas[ver], df["valor"][ver]) if pd.notna(v)]
    (CARPETA / "calidad.json").write_text(json.dumps(dict(informes=informes, contraste=contraste), ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    for id_, inf in informes.items():
        print(f"\n{id_}: {inf['veredicto']}")
        for r in inf["revisiones"]:
            if r["estado"] != "ok":
                print("  ·", r["nombre"], "|", r["detalle"], r["accion"])
        print("  " + " · ".join(f"{r['nombre']}: {r['lectura']} ({r['medida']})" for r in inf["rasgos"]))
    print("\n", json.dumps(contraste["cuenta"], ensure_ascii=False))
    for d in contraste["desaciertos"]:
        print("  ", d["metodo"], d["dataset"], "| dijo:", d["dijo"], "| pasó:", d["paso"], "|", d["razon"])
