"""Backtest con origen móvil (rolling origin) contra los dos baselines honestos: naive y seasonal naive.

Regla del framework: ningún modelo se recomienda si no le gana al baseline
por al menos config.MASE_MEJORA_MINIMA. Ganarle a nada no cuenta.
"""
from __future__ import annotations

import warnings
from dataclasses import dataclass
from typing import Callable

import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.statespace.sarimax import SARIMAX

from . import config

Pronosticador = Callable[[np.ndarray, int, int], np.ndarray]  # (historia, horizonte, periodo) -> pronóstico


def naive(historia: np.ndarray, horizonte: int, periodo: int) -> np.ndarray:
    return np.repeat(historia[-1], horizonte)


def naive_estacional(historia: np.ndarray, horizonte: int, periodo: int) -> np.ndarray:
    if periodo < 2 or len(historia) < periodo:
        return naive(historia, horizonte, periodo)
    ultimo_ciclo = historia[-periodo:]
    return np.array([ultimo_ciclo[i % periodo] for i in range(horizonte)])


def crear_ets(estacional: bool) -> Pronosticador:
    """Holt-Winters aditivo con tendencia amortiguada; componente estacional solo si el módulo D lo pidió."""
    def ets(historia: np.ndarray, horizonte: int, periodo: int) -> np.ndarray:
        usar_estacional = estacional and periodo >= 2 and len(historia) >= 2 * periodo
        modelo = ExponentialSmoothing(historia, trend="add", damped_trend=True,
                                      seasonal="add" if usar_estacional else None,
                                      seasonal_periods=periodo if usar_estacional else None,
                                      initialization_method="estimated")
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # avisos de convergencia del optimizador; el backtest juzga el resultado
            return modelo.fit(optimized=True).forecast(horizonte)
    return ets


def crear_arima(diferenciaciones: int, estacional: bool) -> Pronosticador:
    """ARIMA pequeño con d fijado por el módulo B. Se elige (p,q) por AIC entre 3 órdenes."""
    def arima(historia: np.ndarray, horizonte: int, periodo: int) -> np.ndarray:
        # SARIMA con m > 24 (p. ej. 52 semanas) tarda minutos por ventana: ahí se usa ARIMA no estacional
        estacional_viable = estacional and 2 <= periodo <= 24 and len(historia) >= 3 * periodo
        orden_estacional = (1, 0, 0, periodo) if estacional_viable else (0, 0, 0, 0)
        mejor_aic, mejor_pronostico = np.inf, None
        for p, q in ((1, 0), (0, 1), (1, 1)):
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                try:
                    ajuste = SARIMAX(historia, order=(p, diferenciaciones, q), seasonal_order=orden_estacional,
                                     trend="c" if diferenciaciones == 0 else "n").fit(disp=False)
                except (np.linalg.LinAlgError, ValueError):
                    continue
            if ajuste.aic < mejor_aic:
                mejor_aic, mejor_pronostico = ajuste.aic, ajuste.forecast(horizonte)
        return mejor_pronostico if mejor_pronostico is not None else naive(historia, horizonte, periodo)
    return arima


def croston_sba(historia: np.ndarray, horizonte: int, periodo: int, alfa: float = 0.1) -> np.ndarray:
    """Croston con corrección de Syntetos-Boylan (SBA): tamaño / intervalo, sesgo corregido."""
    posiciones = np.flatnonzero(historia > 0)
    if len(posiciones) < 2:
        return np.repeat(historia.mean(), horizonte)
    tamano = historia[posiciones[0]]
    intervalo = float(posiciones[0] + 1)
    ultima = posiciones[0]
    for posicion in posiciones[1:]:
        tamano = alfa * historia[posicion] + (1 - alfa) * tamano
        intervalo = alfa * (posicion - ultima) + (1 - alfa) * intervalo
        ultima = posicion
    return np.repeat((1 - alfa / 2) * tamano / intervalo, horizonte)


@dataclass
class ResultadoBacktest:
    tabla: pd.DataFrame        # modelo, error escalado (métrica), MAE, sesgo (%), ventanas
    metrica: str               # "MASE" o "RMSSE"
    baseline: str              # el mejor de los baselines ingenuos
    ganador: str               # mejor modelo que supera al baseline, o el baseline
    pronosticos_ultima_ventana: dict[str, np.ndarray]
    real_ultima_ventana: np.ndarray
    por_ventana: pd.DataFrame | None = None   # error escalado de cada modelo en cada ventana (filas = ventanas)
    cortes: list | None = None                # índice donde empieza cada ventana de prueba
    escalas: list | None = None               # denominador MASE/RMSSE de cada ventana


def _escala(entrenamiento: np.ndarray, desfase: int, cuadratica: bool) -> float:
    """Error in-sample del pronóstico ingenuo con ese desfase: el denominador de MASE/RMSSE."""
    diferencias = entrenamiento[desfase:] - entrenamiento[:-desfase]
    escala = float(np.mean(diferencias ** 2)) if cuadratica else float(np.mean(np.abs(diferencias)))
    return escala if escala > 0 else 1.0


def correr_backtest(valores: pd.Series, horizonte: int, periodo: int,
                    candidatos: dict[str, Pronosticador], usar_estacional: bool,
                    metrica: str = "MASE") -> ResultadoBacktest:
    """Origen móvil: k ventanas de `horizonte` al final de la serie; se reentrena en cada una.

    metrica = "MASE" (error absoluto escalado) por defecto; "RMSSE" (cuadrático escalado)
    para demanda intermitente, porque MASE premia pronosticar cero (M5, Makridakis 2020).
    """
    assert metrica in ("MASE", "RMSSE"), f"Métrica desconocida: {metrica}"
    datos = valores.to_numpy()
    n = len(datos)
    ventanas = config.VENTANAS_BACKTEST
    minimo_entrenamiento = max(2 * periodo if usar_estacional else 12, 12)
    while ventanas > 1 and n - ventanas * horizonte < minimo_entrenamiento:
        ventanas -= 1
    assert n - ventanas * horizonte >= 12, \
        f"Serie demasiado corta para un backtest honesto (n={n}, horizonte={horizonte})."

    usar_estacional = usar_estacional and n - ventanas * horizonte >= 2 * periodo
    modelos: dict[str, Pronosticador] = {"Naive": naive}
    if usar_estacional:
        modelos["Seasonal naive"] = naive_estacional
    modelos.update(candidatos)
    desfase = periodo if usar_estacional else 1
    cuadratica = metrica == "RMSSE"

    errores = {nombre: [] for nombre in modelos}
    sesgos = {nombre: [] for nombre in modelos}
    escalados = {nombre: [] for nombre in modelos}
    pronosticos_finales: dict[str, np.ndarray] = {}
    real_final = np.array([])
    cortes, escalas = [], []
    for k in range(ventanas, 0, -1):
        corte = n - k * horizonte
        entrenamiento, prueba = datos[:corte], datos[corte: corte + horizonte]
        escala = _escala(entrenamiento, desfase, cuadratica)
        cortes.append(corte)
        escalas.append(escala)
        for nombre, modelo in modelos.items():
            pronostico = np.asarray(modelo(entrenamiento, len(prueba), periodo), dtype=float)
            error = prueba - pronostico
            errores[nombre].append(np.abs(error))
            sesgos[nombre].append(-error)
            escalados[nombre].append(np.sqrt(np.mean(error ** 2) / escala) if cuadratica else np.mean(np.abs(error)) / escala)
            if k == 1:
                pronosticos_finales[nombre] = pronostico
        if k == 1:
            real_final = prueba

    suma_real = float(np.sum(np.abs(datos[n - ventanas * horizonte:]))) or 1.0
    tabla = pd.DataFrame([
        {"modelo": nombre, metrica: float(np.mean(escalados[nombre])),
         "MAE": float(np.mean(np.concatenate(errores[nombre]))),
         "sesgo_pct": 100 * float(np.sum(np.concatenate(sesgos[nombre]))) / suma_real,
         "ventanas": ventanas}
        for nombre in modelos
    ]).sort_values(metrica).reset_index(drop=True)

    es_baseline = tabla.modelo.isin(["Naive", "Seasonal naive"])
    fila_baseline = tabla[es_baseline].iloc[0]          # el mejor de los ingenuos: la vara honesta
    baseline, error_baseline = str(fila_baseline.modelo), float(fila_baseline[metrica])
    por_ventana_baseline = np.array(escalados[baseline])
    tabla["ventanas_ganadas_pct"] = [float(np.mean(np.array(escalados[m]) < por_ventana_baseline)) if m != baseline else np.nan
                                     for m in tabla.modelo]
    ganador = baseline
    retadores = tabla[~es_baseline]
    if not retadores.empty:
        mejor = retadores.iloc[0]
        baja_el_error = mejor[metrica] <= error_baseline * (1 - config.MASE_MEJORA_MINIMA)
        gana_seguido = mejor.ventanas_ganadas_pct >= config.PCT_VENTANAS_GANADAS
        if baja_el_error and gana_seguido:
            ganador = str(mejor.modelo)
    por_ventana = pd.DataFrame(escalados, index=pd.RangeIndex(1, ventanas + 1, name="ventana"))
    return ResultadoBacktest(tabla, metrica, baseline, ganador, pronosticos_finales, real_final,
                             por_ventana=por_ventana, cortes=cortes, escalas=escalas)
