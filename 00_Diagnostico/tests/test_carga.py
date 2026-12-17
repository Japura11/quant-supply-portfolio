"""Pruebas de carga de CSV, fechas, formato ancho/largo, rellenos y app Streamlit."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

CARPETA = Path(__file__).resolve().parents[1]
if str(CARPETA) not in sys.path:
    sys.path.insert(0, str(CARPETA))

from diagnostico import (  # noqa: E402
    SerieInvalidaError,
    cargar_tabla,
    diagnosticar,
    interpretar_fechas,
    leer_csv,
    limpiar_serie,
    minimo_por_frecuencia,
    series_disponibles,
)


def _df_frecuencia(n: int, freq: str = "MS", inicio: str = "2020-01-01", semilla: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(semilla)
    valores = 100.0 + np.linspace(0.0, 15.0, n) + rng.normal(0.0, 2.5, n)
    return pd.DataFrame({"fecha": pd.date_range(inicio, periods=n, freq=freq), "valor": valores})


# ── Prueba de cierre (B6) ────────────────────────────────────────────────────

def test_cierre_csv_punto_y_coma_coma_decimal_dd_mm_tres_series_36_meses():
    fechas = pd.date_range("2023-01-01", periods=36, freq="MS")
    lineas = ["fecha;ventas_norte;ventas_sur;ventas_centro"]
    for i, f in enumerate(fechas):
        norte_ent = 1000 + i * 10
        norte_txt = f"{norte_ent // 1000}.{norte_ent % 1000:03d},50"
        sur_txt = f"{500 + i * 5},25"
        centro_txt = f"{250 + i * 3},75"
        lineas.append(f"{f:%d/%m/%Y};{norte_txt};{sur_txt};{centro_txt}")
    contenido = ("\n".join(lineas) + "\n").encode("utf-8")

    tabla = leer_csv(contenido)
    assert tabla.separador == ";"
    assert tabla.decimal == ","
    assert tabla.codificacion == "utf-8-sig"
    assert series_disponibles(tabla) == ["ventas_norte", "ventas_sur", "ventas_centro"]

    series, _ = cargar_tabla(contenido)
    assert list(series) == ["ventas_norte", "ventas_sur", "ventas_centro"]

    esperados = [("ventas_norte", 1000.5, 10.0), ("ventas_sur", 500.25, 5.0), ("ventas_centro", 250.75, 3.0)]
    for nombre, inicio_val, paso in esperados:
        limpia = limpiar_serie(series[nombre], "fecha", "valor")
        assert limpia.frecuencia == "MS"
        assert len(limpia.valores) == 36
        assert limpia.valores.index[0] == pd.Timestamp("2023-01-01")
        assert limpia.valores.index[-1] == pd.Timestamp("2025-12-01")
        assert not any("sin dato" in linea for linea in limpia.bitacora)
        assert np.isclose(limpia.valores.iloc[0], inicio_val)
        assert np.isclose(limpia.valores.iloc[-1], inicio_val + 35 * paso)


# ── B1: leer_csv (codificación, separador, decimal y errores) ────────────────

@pytest.mark.parametrize("contenido", [
    b"",
    b"   \r\n  ",
    b"\xef\xbb\xbf",
    b"fecha,valor\n",
    b"valor\n10\n20\n30\n",
    b"valor, en soles\n10\n20\n30\n",
])
def test_leer_csv_vacio_o_una_columna_falla_con_mensaje_util(contenido):
    with pytest.raises(SerieInvalidaError):
        leer_csv(contenido)


@pytest.mark.parametrize("sep, muestra", [
    (";", "fecha;valor\n01/01/2024;12,5\n01/02/2024;13,4\n"),
    (",", 'fecha,valor\n2024-01-01,"1,234.56"\n2024-02-01,"2,345.67"\n'),
    ("\t", "fecha\tvalor\n2024-01-01\t10.5\n2024-02-01\t11.2\n"),
    ("|", "fecha|valor\n2024-01-01|10.5\n2024-02-01|11.2\n"),
])
def test_leer_csv_detecta_separadores(sep, muestra):
    tabla = leer_csv(muestra.encode("utf-8"))
    assert tabla.separador == sep
    assert list(tabla.df.columns) == ["fecha", "valor"]
    assert len(tabla.df) == 2


def test_leer_csv_cp1252_con_tildes():
    texto = "Período;Producción;Región\n01/01/2023;100,5;Perú\n01/02/2023;102,3;Perú\n"
    tabla = leer_csv(texto.encode("cp1252"))
    assert tabla.codificacion == "cp1252"
    assert tabla.separador == ";"
    assert tabla.decimal == ","
    assert list(tabla.df.columns) == ["Período", "Producción", "Región"]
    assert tabla.df.loc[0, "Región"] == "Perú"
    assert any("cp1252" in linea for linea in tabla.bitacora)


@pytest.mark.parametrize("muestra, esperado", [
    ("fecha;valor\n01/01/2024;1.234,56\n01/02/2024;2.345,67\n", ","),
    ("fecha;valor\n01/01/2024;1234,56\n01/02/2024;2345,67\n", ","),
    ('fecha,valor\n2024-01-01,"1,234.56"\n2024-02-01,"2,345.67"\n', "."),
    ("fecha,valor\n2024-01-01,1234.56\n2024-02-01,2345.67\n", "."),
])
def test_leer_csv_detecta_decimal(muestra, esperado):
    tabla = leer_csv(muestra.encode("utf-8"))
    assert tabla.decimal == esperado


def test_leer_csv_decimal_ambiguo_se_resuelve_con_resto_de_columna():
    # "1,234" junto a enteros ~900 es miles (1234), no 1.234
    csv_miles = "fecha;valor\n01/01/2024;950\n01/02/2024;1,234\n01/03/2024;880\n01/04/2024;1,100\n".encode("utf-8")
    tabla_miles = leer_csv(csv_miles)
    assert tabla_miles.decimal == "."
    assert any("1,234" in linea for linea in tabla_miles.bitacora)
    series_miles, _ = cargar_tabla(csv_miles)
    assert np.isclose(series_miles["valor"]["valor"].iloc[1], 1234.0)

    # "1,234" junto a decimales con coma ("12,5") es decimal (1.234)
    csv_dec = "fecha;valor\n01/01/2024;1,234\n01/02/2024;12,5\n01/03/2024;15,8\n".encode("utf-8")
    tabla_dec = leer_csv(csv_dec)
    assert tabla_dec.decimal == ","
    assert any("1,234" in linea for linea in tabla_dec.bitacora)
    series_dec, _ = cargar_tabla(csv_dec)
    assert np.isclose(series_dec["valor"]["valor"].iloc[0], 1.234)


# ── B2: interpretar_fechas ───────────────────────────────────────────────────

def test_interpretar_fechas_formatos_soportados():
    casos = [
        (["2024-01-15", "2024-02-15", "2024-03-15"], "aaaa-mm-dd", [1, 2, 3], [15, 15, 15]),
        (["15/01/2024", "15/02/2024", "15/03/2024"], "dd/mm/aaaa", [1, 2, 3], [15, 15, 15]),
        (["01/15/2024", "02/15/2024", "03/15/2024"], "mm/dd/aaaa", [1, 2, 3], [15, 15, 15]),
        (["15-01-2024", "15-02-2024", "15-03-2024"], "dd-mm-aaaa", [1, 2, 3], [15, 15, 15]),
        (["2024-01", "2024-02", "2024-03"], "aaaa-mm", [1, 2, 3], [1, 1, 1]),
        (["01/2024", "02/2024", "03/2024"], "mm/aaaa", [1, 2, 3], [1, 1, 1]),
        (["Ene.2024", "Feb.2024", "Set.2024", "Dic.2024"], "mes-español", [1, 2, 9, 12], [1, 1, 1, 1]),
        (["ene-24", "feb-24", "sep-24", "dic-24"], "mes-español", [1, 2, 9, 12], [1, 1, 1, 1]),
    ]
    for textos, formato_esperado, meses, dias in casos:
        fechas, formato, _ = interpretar_fechas(pd.Series(textos))
        assert formato == formato_esperado
        assert list(fechas.dt.month) == meses
        assert list(fechas.dt.day) == dias
        assert all(fechas.dt.year == 2024)


def test_interpretar_fechas_ambiguas_peru_y_excepcion_mm_dd_regular():
    # Ambas lecturas son regulares (12 meses vs 12 días) -> elige dd/mm (Perú) y avisa
    peru = [f"01/{m:02d}/2024" for m in range(1, 13)]
    fechas_pe, formato_pe, bitacora_pe = interpretar_fechas(pd.Series(peru))
    assert formato_pe == "dd/mm/aaaa"
    assert list(fechas_pe.dt.month) == list(range(1, 13))
    assert any("ambiguas" in linea.lower() for linea in bitacora_pe)

    # 24 meses en mm/dd: solo mm/dd produce frecuencia mensual regular (dd/mm daría salto de 354 días)
    us = [f"{m:02d}/01/{anio}" for anio in (2023, 2024) for m in range(1, 13)]
    fechas_us, formato_us, bitacora_us = interpretar_fechas(pd.Series(us))
    assert formato_us == "mm/dd/aaaa"
    assert pd.infer_freq(pd.DatetimeIndex(fechas_us)) == "MS"
    assert any("ambiguas" in linea.lower() for linea in bitacora_us)


def test_interpretar_fechas_contradictorias_lanza_error():
    with pytest.raises(SerieInvalidaError):
        interpretar_fechas(pd.Series(["25/01/2024", "01/25/2024"]))
    with pytest.raises(SerieInvalidaError):
        interpretar_fechas(pd.Series(["2024-01-01", "15/02/2024"]))


def test_interpretar_fechas_iso_no_se_invierte():
    fechas, formato, _ = interpretar_fechas(pd.Series(["2024-01-02", "2024-01-03", "2024-01-04"]))
    assert formato == "aaaa-mm-dd"
    assert list(fechas.dt.month) == [1, 1, 1]
    assert list(fechas.dt.day) == [2, 3, 4]

    # Un mes > 12 en ISO queda inválido, nunca se invierte a día/mes
    fechas_mix, _, _ = interpretar_fechas(pd.Series(["2024-01-01", "2024-15-01", "2024-03-01"]))
    assert fechas_mix.isna().tolist() == [False, True, False]

    with pytest.raises(SerieInvalidaError):
        interpretar_fechas(pd.Series(["2024-13-01", "2024-14-01", "2024-15-01"]))


# ── B3: formato largo y duplicados ───────────────────────────────────────────

def test_cargar_tabla_formato_largo():
    fechas = pd.date_range("2023-01-01", periods=24, freq="MS")
    lineas = ["fecha,sucursal,ventas"]
    for i, f in enumerate(fechas):
        lineas.append(f"{f:%d/%m/%Y},Lima,{200 + i * 3}")
        lineas.append(f"{f:%d/%m/%Y},Arequipa,{120 + i * 2}")
    contenido = ("\n".join(lineas) + "\n").encode("utf-8")

    series, bitacora = cargar_tabla(contenido)
    assert set(series) == {"Lima", "Arequipa"}
    assert any("largo" in linea.lower() for linea in bitacora)

    for nombre, inicial in [("Lima", 200.0), ("Arequipa", 120.0)]:
        limpia = limpiar_serie(series[nombre], "fecha", "valor")
        assert limpia.frecuencia == "MS"
        assert len(limpia.valores) == 24
        assert np.isclose(limpia.valores.iloc[0], inicial)


def test_duplicados_se_suman_en_cero_y_se_promedian_en_interpolar():
    fechas = pd.date_range("2022-01-01", periods=24, freq="MS")
    df = pd.concat([
        pd.DataFrame({"fecha": fechas, "valor": np.full(24, 10.0)}),
        pd.DataFrame({"fecha": fechas, "valor": np.full(24, 20.0)}),
    ], ignore_index=True)

    limpia_cero = limpiar_serie(df, "fecha", "valor", relleno="cero")
    assert limpia_cero.valores.eq(30.0).all()
    assert any("sumaron" in linea for linea in limpia_cero.bitacora)

    limpia_interp = limpiar_serie(df, "fecha", "valor", relleno="interpolar")
    assert limpia_interp.valores.eq(15.0).all()
    assert any("promediaron" in linea for linea in limpia_interp.bitacora)


# ── B4: mínimo exacto por frecuencia y relleno interpolar ────────────────────

@pytest.mark.parametrize("n", list(range(12, 18)))
def test_mensual_12_a_17_da_serie_invalida(n):
    with pytest.raises(SerieInvalidaError, match="18"):
        limpiar_serie(_df_frecuencia(n, freq="MS"), "fecha", "valor")


@pytest.mark.parametrize("freq_norm, freq_pd, minimo", [
    ("QS", "QS", 14),
    ("MS", "MS", 18),
    ("W", "W-MON", 20),
    ("D", "D", 26),
])
def test_minimo_exacto_por_frecuencia_y_diagnostico(freq_norm, freq_pd, minimo):
    assert minimo_por_frecuencia(freq_norm) == minimo

    with pytest.raises(SerieInvalidaError, match=str(minimo)):
        limpiar_serie(_df_frecuencia(minimo - 1, freq=freq_pd), "fecha", "valor")

    limpia = limpiar_serie(_df_frecuencia(minimo, freq=freq_pd), "fecha", "valor")
    diag = diagnosticar(limpia)
    assert len(diag.serie.valores) == minimo
    assert diag.resultado_backtest.ganador in set(diag.resultado_backtest.tabla.modelo)


def test_relleno_interpolar_en_huecos():
    fechas = pd.date_range("2022-01-01", periods=24, freq="MS")
    df_completo = pd.DataFrame({"fecha": fechas, "valor": [100.0 + 2.0 * i for i in range(24)]})
    df_con_huecos = df_completo.drop(index=[5, 12]).reset_index(drop=True)

    limpia_cero = limpiar_serie(df_con_huecos, "fecha", "valor", relleno="cero")
    assert limpia_cero.valores.iloc[5] == 0.0
    assert limpia_cero.valores.iloc[12] == 0.0

    limpia_interp = limpiar_serie(df_con_huecos, "fecha", "valor", relleno="interpolar")
    assert len(limpia_interp.valores) == 24
    assert limpia_interp.frecuencia == "MS"
    assert np.isclose(limpia_interp.valores.iloc[5], 110.0)
    assert np.isclose(limpia_interp.valores.iloc[12], 124.0)
    assert any("interpolaron" in linea.lower() for linea in limpia_interp.bitacora)


# ── B5: carga de app Streamlit sin excepciones ───────────────────────────────

def test_app_carga_sin_excepciones():
    from streamlit.testing.v1 import AppTest

    at = AppTest.from_file(str(CARPETA / "app.py"), default_timeout=120)
    at.run(timeout=120)
    assert not at.exception
    assert len(at.title) >= 1
    assert any(t.label == "Datos en vivo" and t.value is False for t in at.toggle)


# ── Casos hallados en la revisión ───────────────────────────────────────────
def _csv_mensual(valor, cabecera="Fecha;Monto") -> bytes:
    fechas = pd.date_range("2023-01-01", periods=36, freq="MS")
    return "\n".join([cabecera] + [f"{f:%d/%m/%Y};{valor(i)}" for i, f in enumerate(fechas)]).encode("utf-8")


def test_montos_con_simbolo_de_soles():
    series, _ = cargar_tabla(_csv_mensual(lambda i: f"S/ {i + 1}.500,25"))
    assert series["Monto"]["valor"].iloc[0] == 1500.25


@pytest.mark.parametrize("titulo", ["Reporte de ventas\n\nFecha;Monto", "Reporte de ventas;\nFecha;Monto"])
def test_titulo_antes_de_la_cabecera(titulo):
    series, bitacora = cargar_tabla(_csv_mensual(lambda i: i + 5, titulo))
    assert len(series["Monto"]) == 36
    assert any("antes de la cabecera" in linea for linea in bitacora)


def test_miles_ambiguos_piden_confirmacion_y_respetan_la_eleccion():
    contenido = _csv_mensual(lambda i: f"1.{200 + i}")
    assert leer_csv(contenido).decimal_dudoso
    assert cargar_tabla(contenido, decimal=",")[0]["Monto"]["valor"].iloc[0] == 1200
    assert cargar_tabla(contenido, decimal=".")[0]["Monto"]["valor"].iloc[0] == 1.2


def test_separador_sobrante_solo_en_los_datos_no_corre_las_columnas():
    series, _ = cargar_tabla(_csv_mensual(lambda i: f"{i + 5};"))
    assert series["Monto"]["valor"].iloc[0] == 5


def test_ultima_columna_con_vacios_sigue_leyendose():
    # Los vacíos al final de la fila no deben confundirse con separadores sobrantes
    fechas = pd.date_range("2023-01-01", periods=36, freq="MS")
    filas = [f"{f:%d/%m/%Y};{i + 5};{'' if i % 2 else i}" for i, f in enumerate(fechas)]
    series, _ = cargar_tabla("\n".join(["Fecha;A;B"] + filas).encode("utf-8"))
    assert set(series) == {"A", "B"} and len(series["A"]) == 36


def test_cabecera_con_menos_columnas_que_los_datos_falla_y_no_usa_un_dato_como_cabecera():
    with pytest.raises(SerieInvalidaError):
        leer_csv(_csv_mensual(lambda i: f"{i + 5};{i}"))


def test_cabeceras_que_son_fechas_no_se_toman_por_titulo():
    # Formato con meses en columnas: no soportado, pero debe fallar con mensaje, no leer mal
    with pytest.raises(SerieInvalidaError):
        cargar_tabla("Producto;01/01/2024;01/02/2024\nA;1;2\nB;3;4".encode("utf-8"))


def test_otra_columna_aclara_el_decimal_y_no_se_pide_confirmacion():
    fechas = pd.date_range("2023-01-01", periods=36, freq="MS")
    filas = [f"{f:%d/%m/%Y};1.{200 + i};3,{70 + i}" for i, f in enumerate(fechas)]
    contenido = "\n".join(["Fecha;Cajas;Precio"] + filas).encode("utf-8")
    assert not leer_csv(contenido).decimal_dudoso
    assert cargar_tabla(contenido)[0]["Cajas"]["valor"].iloc[0] == 1200
