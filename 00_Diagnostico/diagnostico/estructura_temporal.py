"""Módulos B (estacionariedad, memoria, quiebres) y D (autocorrelación, estacionalidad, ARCH) de la spec v5.

A diferencia de A/C/F/G, aquí el orden de los datos es todo: barajar la serie
cambiaría cada resultado de este archivo.
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from arch.unitroot import PhillipsPerron
from statsmodels.stats.diagnostic import acorr_ljungbox, het_arch
from statsmodels.tsa.seasonal import STL
from statsmodels.tsa.stattools import acf, adfuller, kpss, pacf

from . import config
from .resultado import Prueba, ResultadoModulo


def exponente_hurst(valores: np.ndarray) -> float:
    """Hurst por rango reescalado (R/S) sobre los incrementos de la serie."""
    incrementos = np.diff(valores)
    n = len(incrementos)
    tamanos = np.unique(np.floor(np.logspace(np.log10(8), np.log10(n // 2), 12)).astype(int))
    log_tamano, log_rs = [], []
    for tamano in tamanos:
        bloques = n // tamano
        if bloques < 2:
            continue
        matriz = incrementos[: bloques * tamano].reshape(bloques, tamano)
        desvio_acumulado = np.cumsum(matriz - matriz.mean(axis=1, keepdims=True), axis=1)
        rango = desvio_acumulado.max(axis=1) - desvio_acumulado.min(axis=1)
        desviacion = matriz.std(axis=1)
        validos = desviacion > 0
        if validos.sum() == 0:
            continue
        log_tamano.append(np.log(tamano))
        log_rs.append(np.log(np.mean(rango[validos] / desviacion[validos])))
    if len(log_tamano) < 3:
        return float("nan")
    pendiente, _ = np.polyfit(log_tamano, log_rs, 1)
    return float(pendiente)


def quiebre_sup_f(valores: np.ndarray, con_tendencia: bool = True) -> tuple[float, int]:
    """QLR / sup-F para un salto de nivel en punto desconocido (Andrews 1993, 15% trimming).

    Modelo base y = a + b·t (la tendencia no cuenta como quiebre; sin tendencia si
    con_tendencia=False, el caso de las diferencias de una serie con raíz unitaria); en cada
    candidato k se agrega una dummy 1{t ≥ k} y se mide el F de esa dummy.
    Se queda con el máximo. Devuelve (sup_F, posición del quiebre).
    Nota: con errores autocorrelacionados el test tiende a sobre-rechazar;
    por eso se lee junto a la gráfica, no solo.
    """
    n = len(valores)
    inicio, fin = max(int(n * config.QLR_TRIMMING), 3), min(int(n * (1 - config.QLR_TRIMMING)), n - 3)
    tiempo = np.arange(n, dtype=float)
    base = np.column_stack([np.ones(n), tiempo]) if con_tendencia else np.ones((n, 1))
    residuo_base = valores - base @ np.linalg.lstsq(base, valores, rcond=None)[0]
    suma_cuadrados_base = float(residuo_base @ residuo_base)
    mejor_f, mejor_posicion = 0.0, inicio
    for posicion in range(inicio, fin):
        con_salto = np.column_stack([base, (tiempo >= posicion).astype(float)])
        residuo = valores - con_salto @ np.linalg.lstsq(con_salto, valores, rcond=None)[0]
        suma_cuadrados = float(residuo @ residuo)
        if suma_cuadrados <= 0:
            continue
        estadistico_f = (suma_cuadrados_base - suma_cuadrados) / (suma_cuadrados / (n - base.shape[1] - 1))
        if estadistico_f > mejor_f:
            mejor_f, mejor_posicion = float(estadistico_f), posicion
    return mejor_f, mejor_posicion


def modulo_b_estacionariedad(valores: pd.Series, componente_estacional: pd.Series | None) -> ResultadoModulo:
    datos = valores.to_numpy()
    pruebas: list[Prueba] = []

    adf_estadistico, p_adf, *_ = adfuller(datos, autolag="AIC")
    pruebas.append(Prueba("ADF", float(adf_estadistico), float(p_adf),
                          "Rechaza raíz unitaria → estacionaria" if p_adf < config.ALFA else "No rechaza raíz unitaria → posible no estacionaria",
                          "adf"))

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # KPSS avisa cuando el p-valor cae fuera de su tabla (se recorta a 0.01/0.10)
        kpss_estadistico, p_kpss, *_ = kpss(datos, regression="c", nlags="auto")
    pruebas.append(Prueba("KPSS", float(kpss_estadistico), float(p_kpss),
                          "Rechaza estacionariedad" if p_kpss < config.ALFA else "No rechaza estacionariedad", "kpss"))

    pp = PhillipsPerron(datos)
    pruebas.append(Prueba("Phillips-Perron", float(pp.stat), float(pp.pvalue),
                          "Rechaza raíz unitaria" if pp.pvalue < config.ALFA else "No rechaza raíz unitaria", "phillips_perron"))

    hurst = exponente_hurst(datos)
    pruebas.append(Prueba("Hurst (R/S)", hurst, None,
                          "Persistente: los shocks duran" if hurst > config.HURST_PERSISTENTE
                          else "Revierte a la media: los shocks se disipan" if hurst < config.HURST_REVERSION
                          else "Cerca de 0.5: sin memoria marcada", "hurst"))

    adf_estacionaria, kpss_estacionaria = p_adf < config.ALFA, p_kpss >= config.ALFA
    caso = {(True, True): "estacionaria", (False, False): "raiz_unitaria",
            (True, False): "tendencia_determinista", (False, True): "inconcluso"}[(adf_estacionaria, kpss_estacionaria)]
    diferenciaciones = {"estacionaria": 0, "raiz_unitaria": 1, "tendencia_determinista": 0, "inconcluso": 1}[caso]

    # Con raíz unitaria, el sup-F en niveles es espurio (un paseo aleatorio da ~200 de mediana).
    # Ahí se prueba sobre las diferencias, sin tendencia: un quiebre = cambio en la tasa de crecimiento.
    # Calibrado: 3% de falsos positivos en 60 paseos aleatorios con el crítico del 5%.
    sin_estacionalidad = datos - componente_estacional.to_numpy() if componente_estacional is not None else datos
    base_quiebre = np.diff(sin_estacionalidad) if diferenciaciones == 1 else sin_estacionalidad
    sup_f, posicion_quiebre = quiebre_sup_f(base_quiebre, con_tendencia=diferenciaciones == 0)
    hay_quiebre = sup_f > config.QLR_VALOR_CRITICO_5PCT
    fecha_quiebre = valores.index[posicion_quiebre + diferenciaciones]
    que_cambia = "la tasa de crecimiento" if diferenciaciones == 1 else "el nivel"
    pruebas.append(Prueba("QLR / sup-F", sup_f, None,
                          (f"Cambio en {que_cambia} probable cerca de {fecha_quiebre:%Y-%m}" if hay_quiebre
                           else f"Sin cambio significativo en {que_cambia}") + f" (crítico 5% = {config.QLR_VALOR_CRITICO_5PCT})",
                          "qlr"))
    veredicto = {
        "estacionaria": "ADF y KPSS coinciden: estacionaria (d=0). Se puede modelar en niveles.",
        "raiz_unitaria": "ADF y KPSS coinciden: raíz unitaria (d=1). Hay que diferenciar; el naive será difícil de ganar.",
        "tendencia_determinista": "Ambos rechazan: tendencia determinista. Quitar la tendencia, no diferenciar.",
        "inconcluso": "Ninguno rechaza: los tests no tienen potencia con esta serie. Tratar con cautela (d=1 por prudencia).",
    }[caso]
    if hay_quiebre:
        veredicto += f" Además cambió {que_cambia} cerca de {fecha_quiebre:%Y-%m}: entrenar después del quiebre o meter una dummy."

    return ResultadoModulo(
        letra="B", titulo="Estacionariedad, memoria y quiebres",
        pregunta="¿La serie tiene un centro estable o deriva? ¿Cambió de comportamiento en algún momento?",
        metricas=dict(caso=caso, d=diferenciaciones, hurst=hurst, hay_quiebre=hay_quiebre,
                      fecha_quiebre=fecha_quiebre if hay_quiebre else None, sup_f=sup_f,
                      p_adf=float(p_adf), p_kpss=float(p_kpss)),
        pruebas=pruebas, veredicto=veredicto,
    )


def descomponer_stl(valores: pd.Series, periodo: int) -> tuple[pd.DataFrame | None, float, float]:
    """STL robusto. Devuelve (componentes, fuerza estacional Fs, fuerza de tendencia Ft)."""
    if periodo < 2 or len(valores) < config.CICLOS_MINIMOS_ESTACIONALES * periodo:
        return None, float("nan"), float("nan")
    ajuste = STL(valores, period=periodo, robust=True).fit()
    residuo, estacional, tendencia = ajuste.resid, ajuste.seasonal, ajuste.trend
    fuerza_estacional = max(0.0, 1 - np.var(residuo) / np.var(estacional + residuo))
    fuerza_tendencia = max(0.0, 1 - np.var(residuo) / np.var(tendencia + residuo))
    componentes = pd.DataFrame({"observado": valores, "tendencia": tendencia, "estacional": estacional, "residuo": residuo})
    return componentes, float(fuerza_estacional), float(fuerza_tendencia)


def modulo_d_estructura(valores: pd.Series, periodo: int, componentes: pd.DataFrame | None,
                        fuerza_estacional: float, fuerza_tendencia: float) -> ResultadoModulo:
    datos = valores.to_numpy()
    n = len(datos)
    lags = min(max(2 * periodo, 24), n // 2 - 1)
    banda = 1.96 / np.sqrt(n)
    valores_acf = acf(datos, nlags=lags, fft=True)
    valores_pacf = pacf(datos, nlags=min(lags, n // 2 - 1), method="ywm")
    pico_estacional = float(valores_acf[periodo]) if 1 < periodo <= lags else float("nan")

    pruebas: list[Prueba] = []
    ljung_box = acorr_ljungbox(datos, lags=[min(config.LAGS_LJUNG_BOX, n // 4)], return_df=True)
    p_ljung_box = float(ljung_box["lb_pvalue"].iloc[0])
    pruebas.append(Prueba("Ljung-Box", float(ljung_box["lb_stat"].iloc[0]), p_ljung_box,
                          "Hay memoria: el pasado ayuda a predecir" if p_ljung_box < config.ALFA else "Parece ruido blanco: el pasado no ayuda",
                          "ljung_box"))

    base_arch = componentes["residuo"].to_numpy() if componentes is not None else np.diff(datos)
    arch_lm, p_arch, *_ = het_arch(base_arch, nlags=min(4, len(base_arch) // 10))
    pruebas.append(Prueba("ARCH (Engle)", float(arch_lm), float(p_arch),
                          "Volatilidad en clusters: SS dinámico (GARCH)" if p_arch < config.ALFA else "Varianza estable en el tiempo",
                          "arch"))

    if not np.isnan(fuerza_estacional):
        pruebas.append(Prueba("Fuerza estacional (STL)", fuerza_estacional, None,
                              "Fuerte" if fuerza_estacional > config.FUERZA_ESTACIONAL_FUERTE
                              else "Débil" if fuerza_estacional < config.FUERZA_ESTACIONAL_DEBIL else "Moderada",
                              "stl"))

    if np.isnan(fuerza_estacional):
        veredicto = f"Menos de {config.CICLOS_MINIMOS_ESTACIONALES} ciclos completos: no se puede medir estacionalidad con honestidad."
    elif fuerza_estacional > config.FUERZA_ESTACIONAL_FUERTE:
        veredicto = f"Estacionalidad fuerte (Fs={fuerza_estacional:.2f}): el modelo tiene que incluirla; el baseline justo es el seasonal naive."
    elif fuerza_estacional < config.FUERZA_ESTACIONAL_DEBIL:
        veredicto = f"Estacionalidad débil (Fs={fuerza_estacional:.2f}): modelar sin componente estacional."
    else:
        veredicto = f"Estacionalidad moderada (Fs={fuerza_estacional:.2f}): probar con y sin componente estacional."
    if p_arch < config.ALFA:
        veredicto += " La volatilidad viene en racimos: el stock de seguridad debería moverse con ella (módulo 04 GARCH)."

    return ResultadoModulo(
        letra="D", titulo="Autocorrelación, estacionalidad y volatilidad",
        pregunta="¿Cuánta memoria tiene la serie, se repite cada ciclo y su variabilidad es constante?",
        metricas=dict(acf=valores_acf, pacf=valores_pacf, banda=banda, pico_estacional=pico_estacional,
                      fuerza_estacional=fuerza_estacional, fuerza_tendencia=fuerza_tendencia,
                      p_ljung_box=p_ljung_box, p_arch=float(p_arch), componentes=componentes),
        pruebas=pruebas, veredicto=veredicto,
    )
