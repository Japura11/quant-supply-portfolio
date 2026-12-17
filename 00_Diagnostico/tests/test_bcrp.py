"""Pruebas del conector BCRP y del catálogo. Correr desde 00_Diagnostico/: python -m pytest tests/test_bcrp.py -q

Todas las pruebas unitarias corren sin internet inyectando funciones de descarga o usando monkeypatch.
Para habilitar la prueba en vivo contra el BCRP: BCRP_VIVO=1 python -m pytest tests/test_bcrp.py -q
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import pytest

CARPETA = Path(__file__).resolve().parents[1]
if str(CARPETA) not in sys.path:
    sys.path.insert(0, str(CARPETA))

from datos.bcrp import (  # noqa: E402
    CARPETA_DATOS,
    PAUSA_ENTRE_SERIES,
    ErrorBCRP,
    cargar_catalogo,
    descargar_bcrp,
    obtener_serie,
    parsear_periodo,
    parsear_respuesta,
)
from diagnostico.atlas import DOMINIOS  # noqa: E402


@pytest.mark.parametrize(
    "texto, esperado",
    [
        # Mensual en español
        ("Ene.2018", pd.Timestamp(2018, 1, 1)),
        ("Abr.2020", pd.Timestamp(2020, 4, 1)),
        ("Ago.2021", pd.Timestamp(2021, 8, 1)),
        ("Dic.2024", pd.Timestamp(2024, 12, 1)),
        # Mensual en inglés (/ing)
        ("Jan.2018", pd.Timestamp(2018, 1, 1)),
        ("Apr.2020", pd.Timestamp(2020, 4, 1)),
        ("Aug.2021", pd.Timestamp(2021, 8, 1)),
        ("Dec.2024", pd.Timestamp(2024, 12, 1)),
        # Diario en español (dia.mes.anio2)
        ("01.Ene.18", pd.Timestamp(2018, 1, 1)),
        ("15.Abr.20", pd.Timestamp(2020, 4, 15)),
        ("28.Ago.21", pd.Timestamp(2021, 8, 28)),
        ("31.Dic.24", pd.Timestamp(2024, 12, 31)),
        # Diario en inglés (/ing)
        ("01.Jan.18", pd.Timestamp(2018, 1, 1)),
        ("15.Apr.20", pd.Timestamp(2020, 4, 15)),
        ("28.Aug.21", pd.Timestamp(2021, 8, 28)),
        ("31.Dec.24", pd.Timestamp(2024, 12, 31)),
        # Siglo XX con 2 dígitos
        ("15.Dic.99", pd.Timestamp(1999, 12, 15)),
    ],
)
def test_parsear_periodo_mensual_y_diario_ambos_idiomas(texto, esperado):
    assert parsear_periodo(texto) == esperado


@pytest.mark.parametrize(
    "texto, esperado",
    [
        ("Set.2020", pd.Timestamp(2020, 9, 1)),
        ("Sep.2020", pd.Timestamp(2020, 9, 1)),
        ("05.Set.20", pd.Timestamp(2020, 9, 5)),
        ("05.Sep.20", pd.Timestamp(2020, 9, 5)),
    ],
)
def test_parsear_periodo_acepta_set_y_sep(texto, esperado):
    assert parsear_periodo(texto) == esperado


@pytest.mark.parametrize("texto_malo", ["", "2018-01", "Xyz.2018", "31.Feb.20", "01.Ene.2018.extra"])
def test_parsear_periodo_invalido_falla_con_error_bcrp(texto_malo):
    with pytest.raises(ErrorBCRP):
        parsear_periodo(texto_malo)


def test_parsear_respuesta_filtra_nd_y_ordena():
    payload = {
        "config": {"title": "Tipo de cambio", "series": [{"name": "TC venta"}]},
        "periods": [
            {"name": "03.Set.24", "values": ["3.75"]},
            {"name": "02.Sep.24", "values": ["n.d."]},
            {"name": "01.Set.24", "values": ["3.73"]},
            {"name": "04.Sep.24", "values": [""]},
            {"name": "05.Sep.24", "values": ["3.77"]},
        ],
    }
    df = parsear_respuesta(payload)
    assert list(df.columns) == ["fecha", "valor"]
    assert len(df) == 3
    assert df["valor"].notna().all()
    assert df["fecha"].is_monotonic_increasing
    assert list(df["fecha"]) == [
        pd.Timestamp(2024, 9, 1),
        pd.Timestamp(2024, 9, 3),
        pd.Timestamp(2024, 9, 5),
    ]
    assert list(df["valor"]) == pytest.approx([3.73, 3.75, 3.77])


def test_parsear_respuesta_sin_periods_o_solo_nd_falla():
    with pytest.raises(ErrorBCRP, match="periods"):
        parsear_respuesta({"config": {}})

    with pytest.raises(ErrorBCRP, match="observaciones válidas"):
        parsear_respuesta({"periods": [{"name": "Ene.2024", "values": ["n.d."]}]})


def test_descargar_bcrp_reintenta_cuando_api_devuelve_html_y_tiene_exito():
    payload_ok = json.dumps({
        "config": {"title": "TC bancario", "series": [{"name": "PN01210PM"}]},
        "periods": [
            {"name": "Ene.2024", "values": ["3.73"]},
            {"name": "Feb.2024", "values": ["3.78"]},
        ],
    })
    respuestas = iter([
        "<!DOCTYPE html><html><body>Protección temporal</body></html>",
        "<html><body>Intente luego</body></html>",
        payload_ok,
    ])
    esperas_hechas: list[float] = []
    urls_llamadas: list[str] = []

    def descarga_falsa(url: str) -> str:
        urls_llamadas.append(url)
        return next(respuestas)

    df = descargar_bcrp(
        "PN01210PM",
        desde="2024-1",
        hasta="2024-2",
        descargar_fn=descarga_falsa,
        esperar_fn=esperas_hechas.append,
    )
    assert len(df) == 2
    assert esperas_hechas == [2, 5]
    assert len(urls_llamadas) == 3
    assert urls_llamadas[0].endswith("/PN01210PM/json/2024-1/2024-2")


def test_descargar_bcrp_falla_con_mensaje_util_tras_agotar_reintentos():
    esperas_hechas: list[float] = []

    def siempre_html(_url: str) -> str:
        return "<html><body>Bloqueado</body></html>"

    with pytest.raises(ErrorBCRP, match="HTML en vez de JSON"):
        descargar_bcrp(
            "PN01210PM",
            desde="2024-1",
            hasta="2024-2",
            descargar_fn=siempre_html,
            esperar_fn=esperas_hechas.append,
        )
    assert esperas_hechas == [2, 5, 10]


def test_obtener_serie_cae_a_congelado_si_falla_la_red(tmp_path):
    def red_caida(_url: str) -> str:
        raise urllib.error.URLError("sin conexión")

    df, info = obtener_serie(
        "PN01210PM",
        carpeta_cache=tmp_path,
        descargar_fn=red_caida,
        esperar_fn=lambda _: None,
    )
    assert not df.empty
    assert list(df.columns) == ["fecha", "valor"]
    assert info["origen"] == "congelado"
    assert info["descargado"] is None
    assert info["codigo"] == "PN01210PM"
    assert "tipo de cambio" in info["etiqueta"].lower()
    assert info["unidad"]
    assert info["ultimo_dato"] == df["fecha"].max().date().isoformat()
    assert info["aviso"] is not None and "congelado" in info["aviso"].lower()


def test_obtener_serie_usa_cache_24h_y_respaldo_vencido(tmp_path):
    payload_vivo = json.dumps({
        "config": {"title": "TC", "series": [{"name": "PN01210PM"}]},
        "periods": [
            {"name": "Ene.2025", "values": ["3.72"]},
            {"name": "Feb.2025", "values": ["3.74"]},
        ],
    })
    t0 = datetime(2025, 3, 1, 10, 0, tzinfo=timezone.utc)

    # 1. Descarga en vivo y guarda caché
    df_vivo, info_vivo = obtener_serie(
        "tipo_cambio",
        carpeta_cache=tmp_path,
        descargar_fn=lambda _u: payload_vivo,
        esperar_fn=lambda _: None,
        ahora_fn=lambda: t0,
    )
    assert info_vivo["origen"] == "vivo"
    assert info_vivo["aviso"] is None
    assert (tmp_path / "PN01210PM.csv").is_file()

    # 2. Dentro de 24 h usa caché sin tocar la red
    def no_debe_llamar(_url: str) -> str:
        raise AssertionError("No debería consultar la red con caché fresco")

    df_cache, info_cache = obtener_serie(
        "tipo_cambio",
        carpeta_cache=tmp_path,
        descargar_fn=no_debe_llamar,
        esperar_fn=lambda _: None,
        ahora_fn=lambda: t0 + timedelta(hours=6),
    )
    assert len(df_cache) == len(df_vivo)
    assert info_cache["origen"] == "cache"
    assert info_cache["aviso"] is None

    # 3. Después de 24 h intenta en vivo y, si falla, cae al caché viejo con aviso
    def red_caida(_url: str) -> str:
        raise urllib.error.URLError("timeout")

    _, info_viejo = obtener_serie(
        "tipo_cambio",
        carpeta_cache=tmp_path,
        descargar_fn=red_caida,
        esperar_fn=lambda _: None,
        ahora_fn=lambda: t0 + timedelta(hours=30),
    )
    assert info_viejo["origen"] == "cache"
    assert info_viejo["aviso"] is not None


def test_obtener_serie_sin_congelado_ni_cache_nunca_simula(tmp_path):
    def red_caida(_url: str) -> str:
        raise urllib.error.URLError("sin conexión")

    with pytest.raises(ErrorBCRP, match="PD04638PD"):
        obtener_serie(
            "PD04638PD",
            carpeta_cache=tmp_path,
            descargar_fn=red_caida,
            esperar_fn=lambda _: None,
        )


def test_catalogo_sin_codigos_repetidos_y_pn01210pm_es_tipo_cambio():
    catalogo = cargar_catalogo()
    assert len(catalogo) >= 10

    campos_requeridos = {"id", "fuente", "codigo", "etiqueta", "unidad", "frecuencia", "dominio", "archivo"}
    ids = [s["id"] for s in catalogo]
    codigos = [s["codigo"] for s in catalogo]
    assert len(ids) == len(set(ids)), f"IDs repetidos en catálogo: {ids}"
    assert len(codigos) == len(set(codigos)), f"Códigos repetidos en catálogo: {codigos}"

    for entrada in catalogo:
        assert campos_requeridos.issubset(entrada.keys()), f"Faltan campos en {entrada}"
        assert entrada["fuente"] == "BCRP"
        assert entrada["dominio"] in DOMINIOS, f"Dominio desconocido: {entrada['dominio']}"

    por_codigo = {s["codigo"]: s for s in catalogo}
    assert "PN01210PM" in por_codigo
    etiqueta_tc = por_codigo["PN01210PM"]["etiqueta"].lower()
    assert "tipo de cambio" in etiqueta_tc
    assert "ipc" not in etiqueta_tc

    for codigo_notebook in ("PD04638PD", "PN39445PM", "PD38026MD"):
        assert codigo_notebook in por_codigo, f"Falta serie de notebook {codigo_notebook} en catálogo"


def test_todos_los_archivos_del_catalogo_existen():
    congeladas = [s for s in cargar_catalogo() if s.get("archivo")]
    assert len(congeladas) == 7
    faltan = [s["archivo"] for s in congeladas if not (CARPETA_DATOS / s["archivo"]).is_file()]
    assert not faltan, f"Faltan archivos declarados en catalogo.yaml: {faltan}"


@pytest.mark.skipif(
    os.environ.get("BCRP_VIVO") != "1",
    reason="Prueba en vivo contra el BCRP: activar con variable de entorno BCRP_VIVO=1",
)
def test_en_vivo_descarga_las_7_series():
    congeladas = [s for s in cargar_catalogo() if s.get("archivo")]
    assert len(congeladas) == 7
    for indice, entrada in enumerate(congeladas):
        if indice > 0:
            time.sleep(PAUSA_ENTRE_SERIES)
        df = descargar_bcrp(entrada["codigo"], desde="2010-1")
        assert list(df.columns) == ["fecha", "valor"]
        assert len(df) >= 60, f"{entrada['codigo']}: se esperaban 60+ meses, llegaron {len(df)}"
        assert df["valor"].notna().all()
        assert df["fecha"].is_monotonic_increasing
