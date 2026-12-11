"""Pruebas del módulo 00. Correr desde 00_Diagnostico/:  python -m pytest tests -q

Cada prueba fija un comportamiento que el recomendador promete, sobre series
construidas para que la respuesta correcta sea obvia.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

CARPETA = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(CARPETA))

from diagnostico import SerieInvalidaError, diagnosticar, limpiar_serie  # noqa: E402
from diagnostico.estructura_temporal import exponente_hurst, quiebre_sup_f  # noqa: E402
from diagnostico.figura import html_figura  # noqa: E402


def _serie(valores, freq="MS", inicio="2015-01-01") -> pd.DataFrame:
    return pd.DataFrame({"fecha": pd.date_range(inicio, periods=len(valores), freq=freq), "valor": valores})


def test_en_paseos_aleatorios_el_naive_gana_la_mayoria():
    # Un paseo aleatorio no tiene nada que modelar: el naive es el modelo correcto.
    # Calibrado en 30 semillas: un retador gana por azar ~17% de las veces.
    ganadores = []
    for semilla in range(10):
        rng = np.random.default_rng(semilla)
        diag = diagnosticar(limpiar_serie(_serie(100 + np.cumsum(rng.normal(0, 1, 180))), "fecha", "valor"))
        ganadores.append(diag.resultado_backtest.ganador)
    assert ganadores.count("Naive") >= 7, ganadores


def test_estacionalidad_fuerte_la_detecta_y_no_gana_el_naive_simple():
    t = np.arange(120)
    rng = np.random.default_rng(2)
    diag = diagnosticar(limpiar_serie(_serie(500 + 80 * np.sin(2 * np.pi * t / 12) + rng.normal(0, 8, 120)), "fecha", "valor"))
    assert diag.modulos["D"].metricas["fuerza_estacional"] > 0.6
    assert diag.resultado_backtest.ganador != "Naive"


def test_demanda_intermitente_va_a_croston_y_usa_rmsse():
    rng = np.random.default_rng(3)
    valores = np.where(rng.random(150) < 0.3, rng.integers(1, 6, 150), 0)
    diag = diagnosticar(limpiar_serie(_serie(valores, freq="W-MON"), "fecha", "valor"))
    assert diag.modulos["G"].metricas["cuadrante"] in ("Intermittent", "Lumpy")
    assert diag.candidatos == ["Croston SBA"]
    assert diag.resultado_backtest.metrica == "RMSSE"


def test_quiebre_de_nivel_se_ubica_cerca_del_salto():
    rng = np.random.default_rng(4)
    valores = np.r_[rng.normal(100, 2, 80), rng.normal(130, 2, 80)]
    estadistico, posicion = quiebre_sup_f(valores)
    assert estadistico > 8.68
    assert abs(posicion - 80) <= 3


@pytest.mark.parametrize("ruido, esperado", [("paseo", "alto"), ("blanco", "bajo")])
def test_hurst_distingue_persistencia(ruido, esperado):
    rng = np.random.default_rng(5)
    incrementos = rng.normal(0, 1, 2000)
    serie = np.cumsum(np.cumsum(incrementos)) if ruido == "paseo" else np.cumsum(incrementos)
    hurst = exponente_hurst(serie)
    assert (hurst > 0.65) if esperado == "alto" else (0.35 < hurst < 0.65)


def test_serie_corta_falla_con_mensaje_util():
    with pytest.raises(SerieInvalidaError, match="al menos"):
        limpiar_serie(_serie([1, 2, 3]), "fecha", "valor")


def test_columnas_inexistentes_falla_con_mensaje_util():
    with pytest.raises(SerieInvalidaError, match="No encuentro"):
        limpiar_serie(_serie(range(30)), "date", "qty")


def test_fechas_repetidas_se_suman_y_se_registran():
    tabla = pd.concat([_serie(np.ones(30)), _serie(np.ones(30))])
    limpia = limpiar_serie(tabla, "fecha", "valor")
    assert limpia.valores.eq(2).all()
    assert any("repetidas" in linea for linea in limpia.bitacora)


@pytest.mark.parametrize("archivo", sorted((CARPETA / "datos").glob("*.csv")), ids=lambda p: p.stem)
def test_datasets_precargados_y_figura(archivo):
    diag = diagnosticar(limpiar_serie(pd.read_csv(archivo), "fecha", "valor"))
    html = html_figura(diag, "dark")
    assert diag.resultado_backtest.ganador in html
    assert "/*DIAGNOSTICO_JSON*/" in html
