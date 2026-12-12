"""Atlas por dominio de aplicación: 7 dominios, una serie de referencia cada uno y los 30 modelos de la Guía.

La herramienta es el contraste: la misma batería (spec v5) corre sobre cada serie de referencia, y la tabla
muestra por qué un dominio pide un modelo y otro no.
"""
from __future__ import annotations

import math
from pathlib import Path

import pandas as pd

from .atlas_modelos import MODELOS

URL_REPO = "https://github.com/Japura11/{repo}/tree/main/{carpeta}"

# dominio -> nombre, pregunta de supply que responde, series de referencia (archivo en datos/)
DOMINIOS: dict[str, dict] = {
    "actividad": dict(
        nombre="Actividad · PBI", icono="🏭",
        pregunta="¿La economía empuja o frena mi demanda base, y cuánto tarda en volver tras un shock?",
        series={"PBI mensual · BCRP (real)": "bcrp_pbi_mensual.csv"}),
    "mercados": dict(
        nombre="Moneda y mercados", icono="💱",
        pregunta="¿Cuánto se mueve el costo en soles de lo importado y el costo del dinero del inventario?",
        series={"Tipo de cambio S/ por US$ · BCRP (real)": "bcrp_tipo_cambio.csv",
                "Tasa interbancaria MN · BCRP (real)": "bcrp_tasa_interbancaria.csv"}),
    "produccion": dict(
        nombre="Producción y productividad", icono="⚙️",
        pregunta="¿La capacidad instalada sigue un ritmo estable o cambió de régimen?",
        series={"Producción manufacturera · BCRP (real)": "bcrp_produccion_manufacturera.csv"}),
    "precios": dict(
        nombre="Precios e inflación", icono="🏷️",
        pregunta="¿Cuánto sube el costo de reposición y con cuánta inercia?",
        series={"IPC Lima Metropolitana · BCRP (real)": "bcrp_ipc_lima.csv"}),
    "consumo": dict(
        nombre="Consumo y retail", icono="🛒",
        pregunta="¿Qué parte de la venta es ritmo (estación, campaña) y qué parte es ruido que cubre el stock de seguridad?",
        series={"Consumo masivo semanal con campañas (sintético)": "sintetico_consumo_masivo_semanal.csv"}),
    "comercio": dict(
        nombre="Comercio exterior y logística", icono="🚢",
        pregunta="¿Cuánto volumen entra por puerto y qué tan volátil es el precio de lo que exportamos?",
        series={"Importaciones FOB · BCRP (real)": "bcrp_importaciones_fob.csv",
                "Cobre LME · BCRP (real)": "bcrp_cobre_lme.csv"}),
    "inventario": dict(
        nombre="Inventario y repuestos", icono="📦",
        pregunta="¿Cuánto stock pongo y con qué método, si la demanda es intermitente o tiene colas?",
        series={"Repuesto de baja rotación (sintético)": "sintetico_repuesto_intermitente.csv"}),
}

ESTADO_UNIVARIADA = {"corre": "🟢 corre sobre tu serie", "parcial": "🟡 una parte corre aquí", "no": "⚪ necesita más datos"}


def modelos_del_dominio(clave_dominio: str) -> list[tuple[str, dict]]:
    """Modelos cuyo dominio principal es el pedido, ordenados por familia y código."""
    return sorted(((k, m) for k, m in MODELOS.items() if m["dominio"] == clave_dominio), key=lambda par: par[0])


def enlace_repo(modelo: dict) -> str | None:
    if modelo["repo"] is None:
        return None
    repo, carpeta = modelo["repo"]
    return URL_REPO.format(repo=repo, carpeta=carpeta)


def _num(x, dec: int = 2) -> str:
    if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))):
        return "—"
    return f"{x:.{dec}f}"


def fila_contraste(diag, dominio: str, nombre_serie: str) -> dict:
    """Una fila de la tabla de contraste: los rasgos que deciden el modelo, en el orden de la spec v5."""
    m = diag.modulos
    b, c, d, g = m["B"].metricas, m["C"].metricas, m["D"].metricas, m["G"].metricas
    r = diag.resultado_backtest
    tabla = r.tabla.set_index("modelo")
    assert r.metrica in tabla.columns, f"fila_contraste: la tabla del backtest no trae la columna {r.metrica}"
    error_ganador = float(tabla.loc[r.ganador, r.metrica])
    error_baseline = float(tabla.loc[r.baseline, r.metrica])
    return {
        "Dominio": DOMINIOS[dominio]["nombre"],
        "Serie": nombre_serie,
        "n": m["A"].metricas["n"],
        "Caso ADF/KPSS": b["caso"],
        "φ": _num(b["phi"], 3),
        "Vida media": _num(b["vida_media"], 1),
        "Hurst": _num(b["hurst"]),
        "Quiebre": str(b["fecha_quiebre"])[:7] if b["hay_quiebre"] else "no",
        "Curtosis": _num(c["curtosis"], 1),
        "Normal": "sí" if c["normal_aceptada"] else "no",
        "Fs": _num(d["fuerza_estacional"]),
        "Ft": _num(d["fuerza_tendencia"]),
        "ARCH p": _num(d["p_arch"], 3),
        "Syntetos-Boylan": g["cuadrante"],
        "Gana": r.ganador,
        "Métrica": r.metrica,
        "Error ganador / baseline": f"{_num(error_ganador)} / {_num(error_baseline)}",
    }


def series_del_atlas() -> list[tuple[str, str, str]]:
    """(dominio, nombre de la serie, archivo) para todas las series de referencia."""
    return [(clave, nombre, archivo) for clave, dom in DOMINIOS.items() for nombre, archivo in dom["series"].items()]


def tabla_contraste(diagnosticos: dict[str, object]) -> pd.DataFrame:
    """diagnosticos: nombre de serie -> Diagnostico. Devuelve la tabla en el orden de los dominios."""
    filas = [fila_contraste(diagnosticos[nombre], dominio, nombre)
             for dominio, nombre, _ in series_del_atlas() if nombre in diagnosticos]
    assert filas, "tabla_contraste: no llegó ningún diagnóstico"
    return pd.DataFrame(filas)


def verificar_datos(carpeta_datos: Path) -> None:
    faltan = [archivo for _, _, archivo in series_del_atlas() if not (carpeta_datos / archivo).exists()]
    assert not faltan, f"Faltan series del atlas en {carpeta_datos}: {faltan}. Corre datos/descargar_datos.py"
