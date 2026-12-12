"""Regenera los datasets precargados de la app.

Dos tipos de serie, con su origen declarado en el nombre del archivo:

- bcrp_*.csv       Series REALES descargadas de la API pública del BCRP.
- sintetico_*.csv  Series SIMULADAS con semilla fija. Existen para mostrar ramas
                   del diagnóstico que una serie macro no tiene (demanda
                   intermitente de repuestos, demanda semanal con campañas).

Uso:  python datos/descargar_datos.py
"""
from __future__ import annotations

import json
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

CARPETA_DATOS = Path(__file__).resolve().parent
URL_API_BCRP = "https://estadisticas.bcrp.gob.pe/estadisticas/series/api/{codigo}/json/{inicio}/{fin}"
PERIODO_INICIO, PERIODO_FIN = "2010-1", "2025-12"

# código BCRP -> (archivo de salida, descripción corta)
SERIES_BCRP = {
    "PN02079AM": ("bcrp_produccion_manufacturera.csv", "Producción manufacturera, índice 2007=100"),
    "PN01770AM": ("bcrp_pbi_mensual.csv", "PBI mensual, índice 2007=100"),
    "PN01210PM": ("bcrp_tipo_cambio.csv", "Tipo de cambio bancario promedio, S/ por US$"),
    "PN38705PM": ("bcrp_ipc_lima.csv", "Índice de precios al consumidor Lima Metropolitana, Dic.2021=100"),
    "PN07819NM": ("bcrp_tasa_interbancaria.csv", "Tasa interbancaria promedio en MN, % efectivo anual"),
    "PN01652XM": ("bcrp_cobre_lme.csv", "Cotización del cobre LME, ¢US$ por libra"),
    "PN38718BM": ("bcrp_importaciones_fob.csv", "Importaciones FOB, millones de US$"),
}

MESES_ES = {"Ene": 1, "Feb": 2, "Mar": 3, "Abr": 4, "May": 5, "Jun": 6,
            "Jul": 7, "Ago": 8, "Set": 9, "Sep": 9, "Oct": 10, "Nov": 11, "Dic": 12}
SEMILLA = 42


def descargar_serie_bcrp(codigo: str) -> pd.DataFrame:
    """Devuelve DataFrame [fecha, valor] mensual. Falla ruidosamente si la API cambia."""
    url = URL_API_BCRP.format(codigo=codigo, inicio=PERIODO_INICIO, fin=PERIODO_FIN)
    with urllib.request.urlopen(url, timeout=30) as respuesta:
        payload = json.loads(respuesta.read().decode("utf-8"))
    assert "periods" in payload, f"{codigo}: la API no devolvió 'periods' (¿cambió el formato?)"

    filas = []
    for periodo in payload["periods"]:
        mes_txt, anio_txt = periodo["name"].split(".")
        valor_txt = periodo["values"][0]
        if valor_txt in ("n.d.", ""):
            continue
        filas.append((pd.Timestamp(int(anio_txt), MESES_ES[mes_txt], 1), float(valor_txt)))
    serie = pd.DataFrame(filas, columns=["fecha", "valor"])
    assert len(serie) >= 60, f"{codigo}: solo {len(serie)} meses válidos, se esperaban 60+"
    return serie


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


def main() -> int:
    inicio = time.perf_counter()
    for codigo, (archivo, descripcion) in SERIES_BCRP.items():
        serie = descargar_serie_bcrp(codigo)
        serie.to_csv(CARPETA_DATOS / archivo, index=False)
        print(f"[BCRP {codigo}] {descripcion}: {len(serie)} meses -> {archivo}")

    for archivo, generador in (("sintetico_repuesto_intermitente.csv", simular_repuesto_intermitente),
                               ("sintetico_consumo_masivo_semanal.csv", simular_consumo_masivo_campanas)):
        serie = generador()
        serie.to_csv(CARPETA_DATOS / archivo, index=False)
        print(f"[SINTÉTICO] {archivo}: {len(serie)} semanas")

    print(f"Listo en {time.perf_counter() - inicio:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
