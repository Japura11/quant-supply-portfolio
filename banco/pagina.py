"""Arma la página del banco en docs/evidencia/fase0/: grilla, gráficos y los dos reportes por método.

Uso: python banco/pagina.py            -> index.html + carpetas graficos/ y reportes/
     python banco/pagina.py --unico    -> además banco_unico.html, un solo archivo con todo adentro
"""
import base64
import json
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
RESULTADOS, REPORTES = RAIZ / "banco" / "resultados", RAIZ / "banco" / "reportes"
DESTINO = RAIZ / "docs" / "evidencia" / "fase0"
CAPTURAS = [("app_datos_en_vivo.png", "App con «Datos en vivo» encendido"), ("app_csv_peruano.png", "App con un CSV peruano cargado"),
            ("notebook_04_garch.png", "Notebook 04 · tipo de cambio real del BCRP"), ("notebook_09_pca.png", "Notebook 09 · factores reales del BCRP; la demanda por producto es simulada y su prueba de estrés no es usable")]
DATASETS = {"pbi_mensual": "PBI mensual", "produccion_manufacturera": "Manufactura", "tipo_cambio": "Tipo de cambio", "ipc_lima": "IPC Lima",
            "tasa_interbancaria": "Tasa interbancaria", "cobre_lme": "Cobre", "importaciones_fob": "Importaciones",
            "bvl_diario": "BVL diaria (CSV)", "pbi_trimestral": "PBI trimestral (CSV)"}


def reunir() -> list[dict]:
    (DESTINO / "graficos").mkdir(parents=True, exist_ok=True)
    metodos = []
    for ruta in sorted(RESULTADOS.glob("*.json")):
        m = json.loads(ruta.read_text(encoding="utf-8"))
        for c in m["celdas"]:
            c.pop("datos", None)
            if c.get("grafico"):
                shutil.copy2(RESULTADOS / c["grafico"], DESTINO / "graficos" / c["grafico"])
        m["reportes"] = {}
        for tipo in ("anatomy", "visualize"):
            origen = REPORTES / m["id"] / f"{tipo}.html"
            if origen.exists():
                carpeta = DESTINO / "reportes" / m["id"]
                carpeta.mkdir(parents=True, exist_ok=True)
                shutil.copy2(origen, carpeta / origen.name)
                m["reportes"][tipo] = f"reportes/{m['id']}/{tipo}.html"
        nota = REPORTES / m["id"] / "nota.txt"
        m["nota"] = nota.read_text(encoding="utf-8").strip() if nota.exists() else ""
        metodos.append(m)
    return sorted(metodos, key=lambda m: (-len(m["reportes"]), m["id"]))


def construir(metodos: list[dict], archivos: dict | None = None) -> str:
    calidad = json.loads((RAIZ / "banco" / "calidad.json").read_text(encoding="utf-8"))
    datos = json.dumps({"metodos": metodos, "calidad": calidad, "datasets": DATASETS, "capturas": CAPTURAS, "archivos": archivos or {}}, ensure_ascii=False)
    return (Path(__file__).with_name("pagina.html").read_text(encoding="utf-8")).replace("/*DATOS*/null", datos.replace("</", "<\\/"))


if __name__ == "__main__":
    metodos = reunir()
    (DESTINO / "index.html").write_text(construir(metodos), encoding="utf-8")
    if "--unico" in sys.argv:
        rutas = [c["grafico"] for m in metodos for c in m["celdas"] if c.get("grafico")]
        rutas = [f"graficos/{r}" for r in rutas] + [r for m in metodos for r in m["reportes"].values()] + [c[0] for c in CAPTURAS]
        archivos = {r: base64.b64encode((DESTINO / r).read_bytes()).decode() for r in rutas}
        (DESTINO / "banco_unico.html").write_text(construir(metodos, archivos), encoding="utf-8")
    cuenta = {}
    for m in metodos:
        for c in m["celdas"]:
            cuenta[c["estado"]] = cuenta.get(c["estado"], 0) + 1
    print(len(metodos), "métodos", cuenta, "reportes:", sum(len(m["reportes"]) for m in metodos))
