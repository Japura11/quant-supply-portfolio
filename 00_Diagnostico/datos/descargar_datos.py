"""Regenera los datasets precargados de la app.

Dos tipos de serie, con su origen declarado en el nombre del archivo:

- bcrp_*.csv       Series REALES descargadas de la API pública del BCRP según catalogo.yaml.
- sintetico_*.csv  Series SIMULADAS con semilla fija. Existen para mostrar ramas
                   del diagnóstico que una serie macro no tiene (demanda
                   intermitente de repuestos, demanda semanal con campañas).

Uso:
    python datos/descargar_datos.py                  # refresca BCRP hasta hoy
    python datos/descargar_datos.py --hasta 2025-12  # corta en dic-2025
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

CARPETA_DATOS = Path(__file__).resolve().parent
RAIZ_MODULO = CARPETA_DATOS.parent
if str(RAIZ_MODULO) not in sys.path:
    sys.path.insert(0, str(RAIZ_MODULO))

from datos.bcrp import PAUSA_ENTRE_SERIES, ErrorBCRP, cargar_catalogo, descargar_bcrp  # noqa: E402

PERIODO_INICIO = "2010-1"
SEMILLA = 42


def simular_repuesto_intermitente(n_semanas: int = 156) -> pd.DataFrame:
    """Repuesto de baja rotación: ~60% de semanas sin venta y pedidos de tamaño variable."""
    rng = np.random.default_rng(SEMILLA)
    hay_pedido = rng.random(n_semanas) < 0.38
    tamano_pedido = rng.negative_binomial(n=2, p=0.25, size=n_semanas) + 1
    demanda = np.where(hay_pedido, tamano_pedido, 0)
    fechas = pd.date_range("2023-01-02", periods=n_semanas, freq="W-MON")
    return pd.DataFrame({"fecha": fechas, "valor": demanda.astype(float)})


def simular_consumo_masivo_campanas(n_semanas: int = 208) -> pd.DataFrame:
    """Demanda semanal con tendencia suave, estacionalidad anual y picos de campaña."""
    rng = np.random.default_rng(SEMILLA + 1)
    t = np.arange(n_semanas)
    nivel = 1_000 + 1.5 * t
    estacional = 180 * np.sin(2 * np.pi * t / 52) + 60 * np.cos(4 * np.pi * t / 52)
    campanas = np.isin(t % 52, [46, 47, 48, 49]) * 350  # fiestas de fin de año
    ruido = rng.normal(0, 45, n_semanas)
    demanda = np.maximum(nivel + estacional + campanas + ruido, 0).round()
    fechas = pd.date_range("2022-01-03", periods=n_semanas, freq="W-MON")
    return pd.DataFrame({"fecha": fechas, "valor": demanda})


def _parsear_argumentos(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Regenera los datasets BCRP y sintéticos de 00_Diagnostico.")
    parser.add_argument("--desde", default=PERIODO_INICIO, help="Periodo inicial BCRP (por defecto: 2010-1).")
    parser.add_argument("--hasta", default=None, help="Periodo final BCRP, ej. 2025-12 (por defecto: hoy).")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = _parsear_argumentos(argv)
    inicio = time.perf_counter()

    series_bcrp = [s for s in cargar_catalogo() if s.get("archivo")]
    if not series_bcrp:
        raise ErrorBCRP("El catálogo no tiene series BCRP con archivo de salida definido.")

    for indice, entrada in enumerate(series_bcrp):
        if indice > 0:
            time.sleep(PAUSA_ENTRE_SERIES)
        codigo = entrada["codigo"]
        archivo = entrada["archivo"]
        etiqueta = entrada["etiqueta"]
        unidad = entrada["unidad"]

        serie = descargar_bcrp(codigo, desde=args.desde, hasta=args.hasta)
        if args.desde == PERIODO_INICIO and len(serie) < 60:
            raise ErrorBCRP(f"{codigo}: solo {len(serie)} observaciones válidas, se esperaban 60+.")
        serie.to_csv(CARPETA_DATOS / archivo, index=False)
        ultimo = serie["fecha"].max().date().isoformat()
        print(f"[BCRP {codigo}] {etiqueta} ({unidad}): {len(serie)} obs hasta {ultimo} -> {archivo}")

    for archivo, generador in (
        ("sintetico_repuesto_intermitente.csv", simular_repuesto_intermitente),
        ("sintetico_consumo_masivo_semanal.csv", simular_consumo_masivo_campanas),
    ):
        serie = generador()
        serie.to_csv(CARPETA_DATOS / archivo, index=False)
        print(f"[SINTÉTICO] {archivo}: {len(serie)} semanas")

    print(f"Listo en {time.perf_counter() - inicio:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
