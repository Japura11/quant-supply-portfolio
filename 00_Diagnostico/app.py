"""Sube tu serie y recibe el diagnóstico + el modelo recomendado.

Correr:  streamlit run 00_Diagnostico/app.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import streamlit as st
import streamlit.components.v1 as componentes

CARPETA = Path(__file__).resolve().parent
sys.path.insert(0, str(CARPETA))

from diagnostico import SerieInvalidaError, diagnosticar, limpiar_serie  # noqa: E402
from diagnostico import graficos  # noqa: E402
from diagnostico.figura import html_figura  # noqa: E402
from diagnostico.textos import FICHAS, FICHAS_MODULO, PRINCIPIO  # noqa: E402

DATASETS = {
    "PBI mensual · BCRP (real)": "bcrp_pbi_mensual.csv",
    "Producción manufacturera · BCRP (real)": "bcrp_produccion_manufacturera.csv",
    "Tipo de cambio S/ por US$ · BCRP (real)": "bcrp_tipo_cambio.csv",
    "Consumo masivo semanal con campañas (sintético)": "sintetico_consumo_masivo_semanal.csv",
    "Repuesto de baja rotación (sintético)": "sintetico_repuesto_intermitente.csv",
}
ENLACES_MODULOS = {
    "03": "03_HMM_Regime_Switching", "04": "04_GARCH_Volatility", "05": "05_HAR_RV",
    "06": "06_Hurst_Exponent", "07": "07_Quantile_EVT", "08": "08_Cointegration_Spread", "09": "09_Factor_PCA",
}

st.set_page_config(page_title="Diagnóstico antes que modelo", layout="wide")


@st.cache_data(show_spinner="Corriendo los 6 módulos y el backtest…")
def diagnostico_cacheado(contenido: bytes, columna_fecha: str, columna_valor: str):
    from io import BytesIO
    tabla = pd.read_csv(BytesIO(contenido))
    return diagnosticar(limpiar_serie(tabla, columna_fecha, columna_valor))


def mostrar(figura) -> None:
    if figura is not None:
        st.pyplot(figura, clear_figure=True)
        graficos.cerrar(figura)


def ficha(clave: str) -> None:
    f = FICHAS[clave]
    with st.expander(f"📖 {f['titulo']}: qué pregunta, analogía y dónde falla"):
        st.markdown(f"**Qué pregunta.** {f['pregunta']}")
        st.markdown(f"**Analogía.** {f['analogia']}")
        st.markdown(f"**Cómo leerlo.** {f['como_leer']}")
        st.markdown(f"**Se conecta con.** {f['asociaciones']}")
        st.markdown(f"**Dónde falla.** {f['donde_falla']}")


def tabla_pruebas(modulo) -> None:
    if not modulo.pruebas:
        return
    filas = [{"Prueba": p.nombre,
              "Estadístico": None if p.estadistico is None else round(p.estadistico, 3),
              "p-valor": None if p.p_valor is None else round(p.p_valor, 4),
              "Lectura": p.conclusion} for p in modulo.pruebas]
    st.dataframe(pd.DataFrame(filas), hide_index=True, use_container_width=True)
    for prueba in modulo.pruebas:
        ficha(prueba.clave_texto)


def encabezado_modulo(modulo) -> None:
    extra = FICHAS_MODULO[modulo.letra]
    st.markdown(f"#### {modulo.letra} · {modulo.titulo}")
    st.caption(f"{modulo.pregunta}  ·  Analogía: {extra['analogia']}  ·  Decide: {extra['decide']}")
    st.info(modulo.veredicto)


# ── Barra lateral: elegir la serie ───────────────────────────────────────────
with st.sidebar:
    st.header("Tu serie")
    origen = st.radio("Origen", ["Dataset precargado", "Subir CSV"], horizontal=True)
    if origen == "Dataset precargado":
        nombre = st.selectbox("Dataset", list(DATASETS))
        contenido = (CARPETA / "datos" / DATASETS[nombre]).read_bytes()
        columna_fecha, columna_valor = "fecha", "valor"
        st.caption("BCRP = descargado de la API pública del BCRP. Sintético = simulado con semilla fija para mostrar "
                   "casos que una serie macro no tiene. Regenerar: `python datos/descargar_datos.py`.")
    else:
        archivo = st.file_uploader("CSV con una columna de fecha y una de cantidad", type="csv")
        if archivo is None:
            st.stop()
        contenido = archivo.getvalue()
        columnas = list(pd.read_csv(archivo, nrows=5).columns)
        columna_fecha = st.selectbox("Columna de fecha", columnas)
        columna_valor = st.selectbox("Columna de valor", [c for c in columnas if c != columna_fecha])
        st.caption("Tu archivo se procesa en memoria y no se guarda.")
    st.divider()
    st.caption(PRINCIPIO)

try:
    diag = diagnostico_cacheado(contenido, columna_fecha, columna_valor)
except SerieInvalidaError as error:
    st.error(f"No se puede diagnosticar: {error}")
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
    st.dataframe(r.tabla.drop(columns="ventanas").round(3), hide_index=True, use_container_width=True)
    st.caption(f"{r.metrica} < 1: mejor que el ingenuo dentro de muestra. Baseline de referencia: {r.baseline}. "
               "Un retador lo reemplaza solo si baja el error promedio al menos 5% y gana en al menos 70% de las ventanas.")
mostrar(graficos.backtest_ultima_ventana(diag))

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
    mostrar(graficos.serie_anotada(diag))

with pestanas[1]:
    encabezado_modulo(m["B"])
    tabla_pruebas(m["B"])
    st.caption(f"Módulos relacionados: {ENLACES_MODULOS['06']} (Hurst a fondo), {ENLACES_MODULOS['08']} (correa entre dos series), "
               f"{ENLACES_MODULOS['03']} (regímenes que van y vuelven).")

with pestanas[2]:
    encabezado_modulo(m["C"])
    tabla_pruebas(m["C"])
    aic = m["C"].metricas["tabla_aic"]
    if aic:
        st.markdown("**Ajuste por AIC (menor es mejor):** " + " · ".join(f"{k} {v:,.0f}" for k, v in sorted(aic.items(), key=lambda kv: kv[1])))
    mostrar(graficos.distribucion(diag))
    st.caption(f"Cuando la cola manda, el módulo {ENLACES_MODULOS['07']} dimensiona el stock al 99% con EVT.")

with pestanas[3]:
    encabezado_modulo(m["D"])
    tabla_pruebas(m["D"])
    mostrar(graficos.correlogramas(diag))
    mostrar(graficos.descomposicion(diag))
    st.caption(f"Si el ARCH rechaza, el σ del stock de seguridad debería ser condicional: {ENLACES_MODULOS['04']} y {ENLACES_MODULOS['05']}.")

with pestanas[4]:
    encabezado_modulo(m["F"])
    f = m["F"].metricas
    if f["fechas_outlier"]:
        st.dataframe(pd.DataFrame({"fecha": f["fechas_outlier"],
                                   "valor": diag.serie.valores.loc[f["fechas_outlier"]].round(2).to_numpy(),
                                   "z robusto": f["z_modificado"].loc[f["fechas_outlier"]].round(2).to_numpy()}),
                     hide_index=True, use_container_width=True)
    st.markdown("**Qué hacer con cada uno:** error de dato → imputar con la mediana local y registrarlo · "
                "evento conocido (promo, quiebre de stock) → mantener y agregar una dummy · desconocido → preguntar a comercial antes de tocarlo.")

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

st.divider()
st.caption("Fuera de alcance a propósito: el módulo E (variables exógenas y causalidad) necesita más de una serie; "
           "los modelos 01-10 quedan como notebooks de referencia en el repo. Figura construida con el kit de Anatomy (MIT).")
