"""Pruebas del módulo de calidad. Correr: python -m unittest 00_Diagnostico/tests/test_calidad.py"""
import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from diagnostico.calidad import NO, SI, analizar_calidad  # noqa: E402

HOY = pd.Timestamp("2026-01-15")


def tabla(valores, inicio="2016-01-01", freq="MS"):
    return pd.DataFrame({"fecha": pd.date_range(inicio, periods=len(valores), freq=freq), "valor": valores})


def estado(informe, nombre):
    return next(r["estado"] for r in informe["revisiones"] if r["nombre"] == nombre)


def dice(informe, metodo):
    return next(m["veredicto"] for m in informe["metodos"] if m["id"] == metodo)


class Calidad(unittest.TestCase):
    def setUp(self):
        self.rng = np.random.default_rng(7)
        t = np.arange(120)
        self.ventas = 100 + 0.3 * t + 20 * np.sin(2 * np.pi * t / 12) + self.rng.normal(0, 3, 120)

    def test_serie_sana(self):
        i = analizar_calidad(tabla(self.ventas), "flujo", hoy=HOY)
        self.assertEqual(i["estado"], "ok", i["revisiones"])
        self.assertEqual(len(i["metodos"]), 30)
        self.assertEqual(dice(i, "PHY-01"), SI)
        self.assertEqual(dice(i, "DS-10"), NO)

    def test_huecos_repetidas_e_ilegibles(self):
        df = tabla(self.ventas).drop(index=[30, 31, 32])
        df = pd.concat([df, df.iloc[[5]]])
        df["valor"] = df["valor"].astype(object)
        df.iloc[60, 1] = "s/d"
        i = analizar_calidad(df, "flujo", hoy=HOY)
        for nombre in ("Huecos en el calendario", "Fechas repetidas", "Celdas ilegibles"):
            self.assertEqual(estado(i, nombre), "revisar", nombre)

    def test_error_de_digitacion_en_precio(self):
        precio = 50 * np.exp(np.cumsum(self.rng.normal(0, 0.01, 400)))
        precio[200] *= 0.7
        i = analizar_calidad(tabla(precio, "2024-01-01", "B"), "precio", hoy=pd.Timestamp("2025-07-20"))
        self.assertEqual(estado(i, "Errores de digitación"), "revisar")
        self.assertLess(i["medidas"]["curtosis"], 1)   # el error no contamina los rasgos

    def test_valores_pegados_y_precio_negativo(self):
        v = self.ventas.copy()
        v[50:58] = v[50]
        self.assertEqual(estado(analizar_calidad(tabla(v), "flujo", hoy=HOY), "Valores pegados"), "revisar")
        v[10] = -4
        self.assertEqual(analizar_calidad(tabla(v), "precio", hoy=HOY)["estado"], "grave")

    def test_dato_viejo_y_serie_corta(self):
        self.assertEqual(estado(analizar_calidad(tabla(self.ventas), "flujo", hoy=pd.Timestamp("2027-06-01")), "Actualidad"), "revisar")
        corta = analizar_calidad(tabla(self.ventas[:8]), "flujo", hoy=HOY)
        self.assertEqual((corta["estado"], corta["metodos"]), ("grave", []))

    def test_un_anio_extremo_no_esconde_la_estacion(self):
        v = self.ventas.copy()
        v[51:55] *= [0.3, 0.2, 0.4, 0.7]
        self.assertGreater(analizar_calidad(tabla(v), "flujo", hoy=HOY)["medidas"]["fuerza_estacional"], 0.6)

    def test_ni_un_error_ni_los_huecos_esconden_la_estacion(self):
        v = self.ventas.copy()
        v[55] *= 10
        df = tabla(v).drop(index=[20, 21, 22])
        i = analizar_calidad(pd.concat([df, df.iloc[[10]]]), "flujo", hoy=HOY)   # y una fila repetida, que al sumarse duplica el mes
        self.assertEqual(estado(i, "Errores de digitación"), "revisar")
        self.assertGreater(i["medidas"]["fuerza_estacional"], 0.6)
        self.assertEqual(dice(i, "PHY-01"), SI)

    def test_las_campanas_repetidas_no_se_botan(self):
        v = 100 + self.rng.normal(0, 2, 200)
        v[10::20] += 120
        i = analizar_calidad(tabla(v, "2022-01-03", "W-MON"), "flujo", hoy=HOY)
        self.assertGreaterEqual(i["medidas"]["n"], 200)

    def test_paseo_aleatorio(self):
        precio = 30 * np.exp(np.cumsum(self.rng.normal(0, 0.02, 300)))
        i = analizar_calidad(tabla(precio, "2000-01-01"), "precio", hoy=pd.Timestamp("2025-02-01"))
        for m in ("FND-02", "PHY-03", "QNT-04"):
            self.assertEqual(dice(i, m), NO, m)

    def test_demanda_intermitente_y_constante(self):
        v = np.where(self.rng.random(120) < 0.6, 0.0, self.rng.integers(1, 9, 120)).astype(float)
        self.assertEqual(estado(analizar_calidad(tabla(v), "flujo", hoy=HOY), "Ceros y negativos"), "revisar")
        self.assertEqual(analizar_calidad(tabla(np.full(60, 5.0)), "flujo", hoy=HOY)["metodos"], [])


if __name__ == "__main__":
    unittest.main()
