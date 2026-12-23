"""Sube tu serie y recibe el diagnóstico + el modelo recomendado.

Correr:  streamlit run 00_Diagnostico/app.py
"""
from __future__ import annotations

import io
import json
import sys
from pathlib import Path

import pandas as pd
import streamlit as st
import streamlit.components.v1 as componentes

CARPETA = Path(__file__).resolve().parent
if str(CARPETA) not in sys.path:
    sys.path.insert(0, str(CARPETA))

from diagnostico import (  # noqa: E402
    SerieInvalidaError,
    cargar_tabla,
    detectar_columna_fecha,
    diagnosticar,
    interpretar_fechas,
    leer_csv,
    limpiar_serie,
)
from diagnostico import graficos  # noqa: E402
from diagnostico.atlas_modelos import MODELOS  # noqa: E402
from diagnostico.calidad import CUIDADO, NO, SI, analizar_calidad  # noqa: E402
from diagnostico.figura import html_figura, html_pieza  # noqa: E402
from diagnostico.atlas import DOMINIOS, ESTADO_UNIVARIADA, enlace_repo, modelos_del_dominio, series_del_atlas, tabla_contraste, verificar_datos  # noqa: E402
from diagnostico.textos import ESTRUCTURAS, FICHAS, FICHAS_MODULO, PRINCIPIO, evaluar_tabla, formula_viva  # noqa: E402

DATASETS = {
    "PBI mensual · BCRP (real)": "bcrp_pbi_mensual.csv",
    "Producción manufacturera · BCRP (real)": "bcrp_produccion_manufacturera.csv",
    "Tipo de cambio S/ por US$ · BCRP (real)": "bcrp_tipo_cambio.csv",
    "Tasa interbancaria MN · BCRP (real)": "bcrp_tasa_interbancaria.csv",
    "IPC Lima Metropolitana · BCRP (real)": "bcrp_ipc_lima.csv",
    "Importaciones FOB · BCRP (real)": "bcrp_importaciones_fob.csv",
    "Cobre LME · BCRP (real)": "bcrp_cobre_lme.csv",
    "Consumo masivo semanal con campañas (sintético)": "sintetico_consumo_masivo_semanal.csv",
    "Repuesto de baja rotación (sintético)": "sintetico_repuesto_intermitente.csv",
}
CODIGOS_BCRP = {
    "PBI mensual · BCRP (real)": "PN01770AM",
    "Producción manufacturera · BCRP (real)": "PN02079AM",
    "Tipo de cambio S/ por US$ · BCRP (real)": "PN01210PM",
    "Tasa interbancaria MN · BCRP (real)": "PN07819NM",
    "IPC Lima Metropolitana · BCRP (real)": "PN38705PM",
    "Importaciones FOB · BCRP (real)": "PN38718BM",
    "Cobre LME · BCRP (real)": "PN01652XM",
}
TIPO_PRECARGADO = {   # lo que no está aquí es una cantidad (ventas, importaciones)
    "PBI mensual · BCRP (real)": "indice", "Producción manufacturera · BCRP (real)": "indice", "IPC Lima Metropolitana · BCRP (real)": "indice",
    "Tipo de cambio S/ por US$ · BCRP (real)": "precio", "Cobre LME · BCRP (real)": "precio", "Tasa interbancaria MN · BCRP (real)": "tasa",
}
QUE_MIDE = {"Cantidad vendida": "flujo", "Precio o cotización": "precio", "Índice": "indice", "Tasa en %": "tasa"}
ENLACES_MODULOS = {
    "03": "03_HMM_Regime_Switching", "04": "04_GARCH_Volatility", "05": "05_HAR_RV",
    "06": "06_Hurst_Exponent", "07": "07_Quantile_EVT", "08": "08_Cointegration_Spread", "09": "09_Factor_PCA",
}

st.set_page_config(page_title="Diagnóstico antes que modelo", layout="wide")


@st.cache_data(show_spinner="Corriendo los 6 módulos y el backtest…")
def diagnostico_cacheado(contenido: bytes, columna_fecha: str, columna_valor: str, relleno: str = "cero"):
    from io import BytesIO
    tabla = pd.read_csv(BytesIO(contenido))
    return diagnosticar(limpiar_serie(tabla, columna_fecha, columna_valor, relleno=relleno))


@st.cache_data(show_spinner="Corriendo los 6 módulos y el backtest…")
def diagnostico_df_cacheado(df: pd.DataFrame, columna_fecha: str = "fecha", columna_valor: str = "valor", relleno: str = "cero"):
    return diagnosticar(limpiar_serie(df, columna_fecha, columna_valor, relleno=relleno))


@st.cache_data(ttl=6 * 3600, show_spinner="Consultando serie en vivo del BCRP…")
def serie_bcrp_en_vivo(codigo: str) -> tuple[pd.DataFrame, dict]:
    if str(CARPETA) not in sys.path:
        sys.path.insert(0, str(CARPETA))
    from datos.bcrp import obtener_serie
    df, info = obtener_serie(codigo)
    return df, info


@st.cache_data(show_spinner=False)
def calidad_cacheada(df: pd.DataFrame, tipo: str, n_series: int, sin_fecha: int) -> dict:
    return analizar_calidad(df, tipo, n_series=n_series, filas_sin_fecha=sin_fecha)


@st.cache_data(show_spinner=False)
def acierto_en_el_banco() -> str:
    ruta = CARPETA.parent / "banco" / "calidad.json"
    if not ruta.exists():
        return ""
    cuenta = json.loads(ruta.read_text(encoding="utf-8"))["contraste"]["cuenta"]
    si, no = cuenta[SI], cuenta[NO]
    return (f"Contrastadas con el banco de pruebas (22 métodos en 9 series peruanas): cuando dicen «{SI}» el método funcionó "
            f"{si.get('funciona', 0)} de {sum(si.values())} veces; cuando dicen «{NO}», no funcionó {sum(no.values()) - no.get('funciona', 0)} de {sum(no.values())}.")


def mostrar_calidad(informe: dict) -> None:
    st.subheader("Calidad del dato y métodos que se acomodan")
    {"ok": st.success, "revisar": st.warning, "grave": st.error}[informe["estado"]](f"**{informe['veredicto']}**")
    icono = {"ok": "🟢", "revisar": "🟡", "grave": "🔴"}
    st.table(pd.DataFrame([{"Revisión": f"{icono[r['estado']]} {r['nombre']}", "Qué se encontró": r["detalle"], "Qué hacer": r["accion"] or "—"}
                           for r in informe["revisiones"]]).set_index("Revisión"))
    if not informe["metodos"]:
        st.caption("Con estos datos todavía no se pueden medir los rasgos ni recomendar métodos.")
        return
    st.markdown("**Cómo se comporta**")
    st.table(pd.DataFrame([{"Rasgo": r["nombre"], "Lectura": r["lectura"], "Medida": r["medida"]} for r in informe["rasgos"]]).set_index("Rasgo"))
    for columna, veredicto, titulo in zip(st.columns(3), (SI, CUIDADO, NO), ("🟢 Se acomodan", "🟡 Con cuidado", "⚪ No van con esta serie")):
        lista = [m for m in informe["metodos"] if m["veredicto"] == veredicto]
        columna.markdown(f"**{titulo} ({len(lista)})**")
        columna.markdown("\n".join(f"- **{MODELOS[m['id']]['titulo'].split(' · ')[0]}** `{m['id']}`: {m['razon']}." for m in lista) or "Ninguno.")
    st.caption("Las reglas comparan los rasgos de tu serie con lo que exige cada método. " + acierto_en_el_banco())


def mostrar(figura) -> None:
    if figura is not None:
        st.pyplot(figura, clear_figure=True)
        graficos.cerrar(figura)


def ficha(clave: str, diag) -> None:
    """Ficha completa en el formato de la Guía Maestra, con la fórmula evaluada con los números de la serie."""
    f = FICHAS[clave]
    with st.expander(f"📖 {f['titulo']} · origen, doble analogía, fórmulas y tus números"):
        etiquetas = " · ".join(f["guia"]) + f" · estructura: *{f['estructura']}*"
        st.caption(f"Guía Maestra: {etiquetas} — {ESTRUCTURAS.get(f['estructura'], '')}")
        st.markdown(f"**La pregunta.** {f['pregunta']}")
        st.markdown(f"**De dónde viene.** {f['origen']}")
        nace, supply = st.columns(2)
        nace.markdown(f"**🌱 Dónde nace**\n\n{f['nace']}")
        supply.markdown(f"**📦 Dónde se aplica en supply**\n\n{f['supply']}")
        st.markdown(f"**La intuición.** {f['intuicion']}")
        st.markdown("**Fórmulas**")
        for latex, explicacion in f["formulas"]:
            st.latex(latex)
            if explicacion:
                st.caption(explicacion)
        st.caption(f"Leyenda: {f['leyenda']}")
        vivas = formula_viva(clave, diag)
        if vivas:
            st.markdown("**Con tus números**")
            for latex in vivas:
                st.latex(latex)
        st.markdown(f"**Cómo leerlo.** {f['como_leer']}")
        if f.get("ejemplo"):
            st.markdown(f"**Ejemplo a mano.** {f['ejemplo']}")
        izquierda, derecha = st.columns(2)
        izquierda.markdown("**Asociaciones**\n" + "\n".join(f"- {x}" for x in f["asociaciones"]))
        derecha.markdown("**Dónde falla**\n" + "\n".join(f"- {x}" for x in f["donde_falla"]))
        if f.get("casos"):
            st.markdown("**Casos curiosos con la misma estructura:** " + " · ".join(f["casos"]))


def tabla_pruebas(modulo) -> None:
    if not modulo.pruebas:
        return
    filas = [{"Prueba": p.nombre,
              "Estadístico": None if p.estadistico is None else round(p.estadistico, 3),
              "p-valor": None if p.p_valor is None else round(p.p_valor, 4),
              "Lectura": p.conclusion} for p in modulo.pruebas]
    st.dataframe(pd.DataFrame(filas), hide_index=True, width="stretch")
    for prueba in modulo.pruebas:
        ficha(prueba.clave_texto, diag)


def encabezado_modulo(modulo) -> None:
    extra = FICHAS_MODULO[modulo.letra]
    st.markdown(f"#### {modulo.letra} · {modulo.titulo}")
    st.caption(f"{modulo.pregunta}  ·  Analogía: {extra['analogia']}  ·  Decide: {extra['decide']}")
    st.info(modulo.veredicto)


ALTURAS_PIEZA = {"resorte": 560, "galton": 620, "tamiz": 660, "riel": 560}


def pieza(nombre: str) -> None:
    componentes.html(html_pieza(diag, nombre, tema), height=ALTURAS_PIEZA[nombre], scrolling=False)


def fichas_extra(letra: str) -> None:
    for clave in FICHAS_MODULO[letra]["claves"]:
        ficha(clave, diag)


# ── Barra lateral: elegir la serie ───────────────────────────────────────────
bitacora_carga: list[str] = []
df_a_diagnosticar: pd.DataFrame | None = None
contenido: bytes | None = None
columna_fecha, columna_valor = "fecha", "valor"
relleno = "cero"
tipo_serie, n_series, sin_fecha = "flujo", 1, 0

with st.sidebar:
    st.header("Tu serie")
    origen = st.radio("Origen", ["Dataset precargado", "Subir CSV"], horizontal=True)
    if origen == "Dataset precargado":
        nombre = st.selectbox("Dataset", list(DATASETS))
        es_bcrp = nombre in CODIGOS_BCRP
        relleno = "interpolar" if es_bcrp else "cero"
        tipo_serie = TIPO_PRECARGADO.get(nombre, "flujo")
        datos_en_vivo = False
        if es_bcrp:
            datos_en_vivo = st.toggle(
                "Datos en vivo",
                value=False,
                help="Consulta la API pública del BCRP con caché de 6 horas. Apagado usa la copia local.",
            )
        if datos_en_vivo:
            try:
                df_vivo, info_bcrp = serie_bcrp_en_vivo(CODIGOS_BCRP[nombre])
                df_a_diagnosticar = df_vivo
                st.caption(
                    f"Origen: {info_bcrp.get('origen') or '—'} · "
                    f"Último dato: {info_bcrp.get('ultimo_dato') or '—'}"
                )
                if info_bcrp.get("aviso"):
                    st.warning(info_bcrp["aviso"])
                    serie_bcrp_en_vivo.clear()  # sin red: no guardar 6 h la copia vieja
            except Exception as error:
                st.warning(f"No se pudo consultar el BCRP en vivo ({error}). Se usa la copia local.")
        if df_a_diagnosticar is None:
            contenido = (CARPETA / "datos" / DATASETS[nombre]).read_bytes()
        st.caption(
            "BCRP = descargado de la API pública del BCRP (huecos interpolados). "
            "Sintético = simulado con semilla fija para mostrar casos que una serie macro no tiene. "
            "Regenerar: `python datos/descargar_datos.py`."
        )
    else:
        archivo = st.file_uploader("CSV con fecha y una o más series", type="csv")
        if archivo is None:
            st.stop()
        contenido_subido = archivo.getvalue()
        try:
            tabla = leer_csv(contenido_subido)
        except SerieInvalidaError as error:
            st.error(f"No se puede leer el CSV: {error}")
            st.stop()

        opcion_decimal = st.selectbox(
            "Separador decimal", [f"Automático ({tabla.decimal})", "Punto: 1,200.50", "Coma: 1.200,50"],
        )
        decimal_elegido = {"P": ".", "C": ","}.get(opcion_decimal[0])
        if decimal_elegido is None and tabla.decimal_dudoso:
            st.warning("Hay valores como 1.200 que pueden ser mil doscientos o uno coma dos. "
                       "Confirma arriba el separador decimal: el error sería de mil veces.")
        if decimal_elegido:
            tabla = leer_csv(contenido_subido, decimal=decimal_elegido)

        columnas = list(tabla.df.columns)
        fecha_detectada = detectar_columna_fecha(tabla.df)
        indice_fecha = columnas.index(fecha_detectada) if fecha_detectada in columnas else 0
        columna_fecha_elegida = st.selectbox("Columna de fecha", columnas, index=indice_fecha)

        try:
            fechas_leidas, formato_fecha, _ = interpretar_fechas(tabla.df[columna_fecha_elegida])
            sin_fecha = int(fechas_leidas.isna().sum())
            series, bitacora_carga = cargar_tabla(
                contenido_subido, columna_fecha=columna_fecha_elegida, decimal=decimal_elegido)
        except SerieInvalidaError as error:
            st.error(f"No se puede interpretar el CSV: {error}")
            st.stop()

        nombres_series = list(series)
        serie_elegida = st.selectbox("Serie a diagnosticar", nombres_series)
        df_a_diagnosticar = series[serie_elegida]

        que_mide = st.radio(
            "Qué mide",
            list(QUE_MIDE),
            help="Cantidad vendida rellena huecos con 0 y suma fechas repetidas. "
                 "Precio, índice y tasa interpolan huecos y promedian fechas repetidas.",
        )
        tipo_serie, n_series = QUE_MIDE[que_mide], len(series)
        relleno = "cero" if tipo_serie == "flujo" else "interpolar"

        etiqueta_sep = {";": "`;`", ",": "`,`", "\t": "`tabulador`", "|": "`|`"}.get(
            tabla.separador, f"`{tabla.separador}`"
        )
        etiqueta_series = "1 serie" if len(series) == 1 else f"{len(series)} series"
        st.caption(
            f"Detectado: separador {etiqueta_sep} · decimal `{tabla.decimal}` · "
            f"fecha `{formato_fecha}` · {etiqueta_series} · {tabla.codificacion}"
        )
        st.caption("Tu archivo se procesa en memoria y no se guarda.")
    st.divider()
    st.caption(PRINCIPIO)

# ── Calidad del dato: antes de cualquier modelo, y también cuando el archivo no se puede diagnosticar ───────────────
if df_a_diagnosticar is not None:
    crudo = df_a_diagnosticar
else:
    assert contenido is not None
    crudo = pd.read_csv(io.BytesIO(contenido))
calidad = calidad_cacheada(crudo[["fecha", "valor"]], tipo_serie, n_series, sin_fecha)

try:
    if df_a_diagnosticar is not None:
        diag = diagnostico_df_cacheado(df_a_diagnosticar, columna_fecha, columna_valor, relleno=relleno)
    else:
        assert contenido is not None
        diag = diagnostico_cacheado(contenido, columna_fecha, columna_valor, relleno=relleno)
except SerieInvalidaError as error:
    st.error(f"No se puede diagnosticar: {error}")
    mostrar_calidad(calidad)
    if bitacora_carga:
        with st.expander("Bitácora de limpieza", expanded=True):
            for linea in bitacora_carga:
                st.markdown(f"- {linea}")
    st.stop()

# ── Respuesta primero ────────────────────────────────────────────────────────
st.title("Diagnóstico antes que modelo")
st.success(f"**{diag.recomendacion}**")
col_ss, col_serie = st.columns([3, 2])
col_ss.markdown(f"**Stock de seguridad.** {diag.metodo_stock_seguridad}")
col_serie.markdown(f"**Serie.** {len(diag.serie.valores)} períodos · frecuencia `{diag.serie.frecuencia}` · "
                   f"ciclo de {diag.serie.periodo_estacional} · horizonte de prueba {diag.serie.horizonte}")
for advertencia in diag.advertencias:
    st.warning(advertencia)
if origen == "Subir CSV":
    bitacora_limpieza = bitacora_carga + list(diag.serie.bitacora)
    with st.expander("Bitácora de limpieza", expanded=bool(bitacora_carga)):
        if bitacora_limpieza:
            for linea in bitacora_limpieza:
                st.markdown(f"- {linea}")
        else:
            st.caption("Sin correcciones necesarias: formato y fechas regulares.")

mostrar_calidad(calidad)

# ── Fig 1: el banco de diagnóstico (Anatomy) ────────────────────────────────
tema = "light" if getattr(getattr(st.context, "theme", None), "type", "light") != "dark" else "dark"
componentes.html(html_figura(diag, tema), height=700, scrolling=False)
with st.expander("Cómo leer el banco"):
    st.markdown(
        "- **La tira de papel** es tu serie, normalizada. El cabezal la recorre y la lectura de abajo a la derecha "
        "muestra la fecha y el valor bajo el estilete.\n"
        "- **Reloj A** mide el CV (previsibilidad). Ticks largos en 0.5 y 1: X, Y, Z.\n"
        "- **Reloj B** mide el p-valor del ADF. El tick largo está en 0.05: a la izquierda hay 'correa' (estacionaria).\n"
        "- **Reloj C** mide la curtosis. Ticks en 3 (Normal) y 5 (zona EVT).\n"
        "- **Reloj D** mide la fuerza estacional Fs. Ticks en 0.3 y 0.6.\n"
        "- **La placa con el pasador** es el mapa de Syntetos-Boylan: el pasador cae en Smooth, Erratic, Intermittent o Lumpy.\n"
        "- **El selector** gira al modelo que le ganó al baseline: Naive, Seasonal naive, ETS, ARIMA, Croston.")

# ── Reglas activadas y backtest ─────────────────────────────────────────────
st.subheader("Por qué ese modelo")
izquierda, derecha = st.columns([2, 3])
with izquierda:
    st.markdown("**Lo que dijo la Tabla Maestra (spec v5)**")
    for regla in diag.reglas_activadas:
        st.markdown(f"- {regla}")
    if diag.descartados:
        st.markdown("**Descartados antes del backtest**")
        for modelo, razon in diag.descartados.items():
            st.markdown(f"- {modelo}: {razon}")
with derecha:
    r = diag.resultado_backtest
    st.markdown(f"**Lo que dijo la evidencia** · {r.tabla.ventanas.iloc[0]} ventanas de origen móvil · métrica {r.metrica}")
    st.dataframe(r.tabla.drop(columns="ventanas").round(3), hide_index=True, width="stretch")
    st.caption(f"{r.metrica} < 1: mejor que el ingenuo dentro de muestra. Baseline de referencia: {r.baseline}. "
               "Un retador lo reemplaza solo si baja el error promedio al menos 5% y gana en al menos 70% de las ventanas.")
mostrar(graficos.backtest_ultima_ventana(diag))
mostrar(graficos.backtest_por_ventana(diag))
pieza("riel")
ficha("backtest", diag)
for clave, nombre in [("naive", "Naive"), ("seasonal_naive", "Seasonal naive"), ("ets", "ETS"), ("arima", "ARIMA"), ("croston", "Croston SBA")]:
    if nombre in set(r.tabla.modelo) or nombre in diag.descartados:
        ficha(clave, diag)

# ── Tabla Maestra completa ──────────────────────────────────────────────────
st.subheader("Tabla Maestra EDA → modelo (spec v5), evaluada sobre tu serie")
ESTADOS = {"backtest": "compite en el backtest", "receta": "se recomienda, no se entrena aquí", "fuera": "necesita más datos"}
filas_tabla = evaluar_tabla(diag)
st.dataframe(pd.DataFrame([{
    "": "🟢" if fila["activa"] else ("⚪" if fila["activa"] is None else "·"),
    "Fila": fila["id"], "Condición": fila["condicion"], "Modelo": fila["modelo"],
    "En esta app": ESTADOS[fila["estado"]], "Nota": fila["nota"]} for fila in filas_tabla]),
    hide_index=True, width="stretch", height=420)
st.caption("🟢 la condición se cumple en tu serie · · no se cumple · ⚪ no evaluable con una sola serie o se evalúa sobre residuos. "
           "Si varias filas se activan, prevalece la más restrictiva (spec v5).")

# ── Los seis módulos ────────────────────────────────────────────────────────
st.subheader("El diagnóstico completo")
pestanas = st.tabs(["A · Perfil", "B · Estacionariedad", "C · Distribución", "D · Estructura", "F · Outliers", "G · Tipo de demanda"])
m = diag.modulos

with pestanas[0]:
    encabezado_modulo(m["A"])
    a = m["A"].metricas
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Períodos", a["n"])
    c2.metric("CV", f"{a['cv']:.2f}")
    c3.metric("% ceros", f"{a['pct_ceros']:.0%}")
    c4.metric("Asimetría / curtosis", f"{a['asimetria']:.2f} / {a['curtosis']:.1f}")
    st.caption(f"Media {a['media']:,.2f} vs mediana {a['mediana']:,.2f}: si la media está muy por encima, hay picos que tiran la cola derecha.")
    pct = {k: a[k] for k in ("p5", "p50", "p75", "p90", "p95", "p99")}
    st.dataframe(pd.DataFrame([pct]).round(2), hide_index=True, width="stretch")
    mostrar(graficos.serie_anotada(diag))
    mostrar(graficos.grafico_estacional(diag))
    fichas_extra("A")

with pestanas[1]:
    encabezado_modulo(m["B"])
    b = m["B"].metricas
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Caso ADF × KPSS", b["caso"].replace("_", " "))
    c2.metric("φ (resorte)", f"{b['phi']:.3f}")
    c3.metric("Vida media del shock", "∞" if b["vida_media"] == float("inf") else f"{b['vida_media']:.1f} per.")
    c4.metric("Hurst", f"{b['hurst']:.2f}")
    pieza("resorte")
    tabla_pruebas(m["B"])
    mostrar(graficos.medias_moviles(diag))
    izquierda, derecha = st.columns([2, 3])
    with izquierda:
        mostrar(graficos.hurst_loglog(diag))
    with derecha:
        mostrar(graficos.curva_qlr(diag))
    fichas_extra("B")
    st.caption(f"Módulos relacionados: {ENLACES_MODULOS['06']} (Hurst a fondo), {ENLACES_MODULOS['08']} (correa entre dos series), "
               f"{ENLACES_MODULOS['03']} (regímenes que van y vuelven).")

with pestanas[2]:
    encabezado_modulo(m["C"])
    tabla_pruebas(m["C"])
    aic = m["C"].metricas["tabla_aic"]
    if aic:
        st.markdown("**Ajuste por AIC (menor es mejor):** " + " · ".join(f"{k} {v:,.0f}" for k, v in sorted(aic.items(), key=lambda kv: kv[1])))
    pieza("galton")
    mostrar(graficos.distribucion(diag))
    izquierda, derecha = st.columns([3, 2])
    with izquierda:
        mostrar(graficos.stock_seguridad(diag))
    with derecha:
        mostrar(graficos.cola_gpd(diag))
    fichas_extra("C")
    st.caption(f"Cuando la cola manda, el módulo {ENLACES_MODULOS['07']} dimensiona el stock al 99% con EVT.")

with pestanas[3]:
    encabezado_modulo(m["D"])
    tabla_pruebas(m["D"])
    mostrar(graficos.correlogramas(diag))
    pieza("tamiz")
    mostrar(graficos.descomposicion(diag))
    mostrar(graficos.periodograma(diag))
    mostrar(graficos.volatilidad(diag))
    fichas_extra("D")
    st.caption(f"Si el ARCH rechaza, el σ del stock de seguridad debería ser condicional: {ENLACES_MODULOS['04']} y {ENLACES_MODULOS['05']}.")

with pestanas[4]:
    encabezado_modulo(m["F"])
    f = m["F"].metricas
    if f["fechas_outlier"]:
        st.dataframe(pd.DataFrame({"fecha": f["fechas_outlier"],
                                   "valor": diag.serie.valores.loc[f["fechas_outlier"]].round(2).to_numpy(),
                                   "z robusto": f["z_modificado"].loc[f["fechas_outlier"]].round(2).to_numpy()}),
                     hide_index=True, width="stretch")
    st.markdown("**Qué hacer con cada uno:** error de dato → imputar con la mediana local y registrarlo · "
                "evento conocido (promo, quiebre de stock) → mantener y agregar una dummy · desconocido → preguntar a comercial antes de tocarlo.")
    st.caption("No corre en esta app: Isolation Forest (necesita varias variables), dip test de Hartigan y HMM de regímenes "
               "(la bimodalidad se ve en el histograma del módulo C; el HMM está en 03_HMM_Regime_Switching).")
    fichas_extra("F")

with pestanas[5]:
    encabezado_modulo(m["G"])
    izquierda, derecha = st.columns([2, 3])
    with izquierda:
        mostrar(graficos.cuadrante_syntetos_boylan(diag))
    with derecha:
        g = m["G"].metricas
        st.metric("ADI", f"{g['adi']:.2f}", help="Promedio de períodos entre una demanda y la siguiente. 1 = vende todos los períodos.")
        st.metric("CV²", f"{g['cv2']:.2f}", help="Variabilidad del tamaño de cada pedido, al cuadrado.")
        st.markdown("Smooth → ETS/ARIMA · Erratic → modelos robustos y más SS · Intermittent → Croston · Lumpy → TSB/IMAPA y revisar si conviene tener stock.")
    fichas_extra("G")

st.divider()
st.caption("Fuera de alcance a propósito: el módulo E (variables exógenas y causalidad) necesita más de una serie; "
           "los modelos 01-10 quedan como notebooks de referencia en el repo. Figura construida con el kit de Anatomy (MIT).")

# ── Atlas: 30 modelos por dominio de aplicación ─────────────────────────────
st.divider()
st.header("Atlas · 30 modelos por dominio")
st.markdown("La misma batería de la spec v5 corre sobre una serie de referencia por dominio. El contraste dice por qué "
            "el IPC, con inercia casi total, pide ARIMA; el tipo de cambio y el cobre caminan al azar y ningún modelo le gana al Naive; "
            "el consumo con campañas pide ETS estacional y el repuesto pide Croston, "
            "y cada dominio trae los modelos de la Guía Maestra (Física, Quant, Data Science y Fundamentos) que lo explican.")
verificar_datos(CARPETA / "datos")
diagnosticos_atlas = {
    nombre_atlas: diagnostico_cacheado(
        (CARPETA / "datos" / archivo).read_bytes(),
        "fecha",
        "valor",
        relleno="interpolar" if nombre_atlas in CODIGOS_BCRP else "cero",
    )
    for _, nombre_atlas, archivo in series_del_atlas()
}
st.markdown("**Contraste entre dominios** · una fila por serie, columnas en el orden de los módulos B → C → D → G → backtest")
st.dataframe(tabla_contraste(diagnosticos_atlas), hide_index=True, width="stretch")
st.caption("Caso ADF/KPSS: 1 estacionaria · 2 raíz unitaria · 3 tendencia determinística · 4 contradicción. "
           "Quiebre: fecha del sup-F de Andrews si supera el crítico al 5 %. Las series 'sintético' son simuladas con semilla fija; "
           "las 'BCRP' son reales y públicas.")


def ficha_atlas(codigo: str, modelo: dict, diag_dominio) -> None:
    with st.expander(f"{codigo} · {modelo['titulo']}  ·  {modelo['familia']}  ·  {ESTADO_UNIVARIADA[modelo['univariada']]}"):
        enlace = enlace_repo(modelo)
        repo_txt = f"[{modelo['repo'][0]}/{modelo['repo'][1]}]({enlace})" if enlace else "sin módulo en los repos todavía"
        st.caption(f"Estructura: *{modelo['estructura']}* — {ESTRUCTURAS.get(modelo['estructura'], '')}  ·  Repo: {repo_txt}")
        if modelo["necesita"]:
            st.markdown(f"**Qué necesita.** {modelo['necesita']}")
        st.markdown(f"**De dónde viene.** {modelo['origen']}")
        nace, supply = st.columns(2)
        nace.markdown(f"**🌱 Dónde nace**\n\n{modelo['nace']}")
        supply.markdown(f"**📦 Dónde se aplica en supply**\n\n{modelo['supply']}")
        st.markdown(f"**La intuición.** {modelo['intuicion']}")
        for latex, explicacion in modelo["formulas"]:
            st.latex(latex)
            if explicacion:
                st.caption(explicacion)
        if modelo["en_app"] and diag_dominio is not None:
            vivas = formula_viva(modelo["en_app"], diag_dominio)
            if vivas:
                st.markdown("**Con la serie de este dominio**")
                for latex in vivas:
                    st.latex(latex)
        st.markdown(f"**Cómo leerlo.** {modelo['como_leer']}")
        izquierda, derecha = st.columns(2)
        izquierda.markdown("**Asociaciones**\n" + "\n".join(f"- {x}" for x in modelo["asociaciones"]))
        derecha.markdown("**Dónde falla**\n" + "\n".join(f"- {x}" for x in modelo["donde_falla"]))
        st.markdown("**Casos curiosos con la misma estructura:** " + " · ".join(modelo["casos"]))


pestanas_atlas = st.tabs([f"{d['icono']} {d['nombre']}" for d in DOMINIOS.values()])
for pestana, (clave_dominio, dominio) in zip(pestanas_atlas, DOMINIOS.items()):
    with pestana:
        st.markdown(f"**La pregunta de supply.** {dominio['pregunta']}")
        nombres = list(dominio["series"])
        columnas_series = st.columns(len(nombres))
        for columna, nombre in zip(columnas_series, nombres):
            with columna:
                d_ref = diagnosticos_atlas[nombre]
                st.markdown(f"**{nombre}**")
                mostrar(graficos.serie_anotada(d_ref))
                st.caption(d_ref.recomendacion)
        diag_dominio = diagnosticos_atlas[nombres[0]]
        for codigo, modelo in modelos_del_dominio(clave_dominio):
            ficha_atlas(codigo, modelo, diag_dominio)

st.caption("Repos: physics-supply-portfolio, quant-supply-portfolio y datascience-supply-portfolio. En el repo de Data Science, "
           "las carpetas 05 a 09 no coinciden con DS-05..09 de la Guía (Shapley, Bayesian Optimization, Semi-Supervised, "
           "Autoencoder, Multi-Armed Bandit): cada ficha dice cuál usar. Fundamentos (FND) no tiene repo propio.")
