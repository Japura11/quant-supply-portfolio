"""Orquesta los módulos y aplica la Tabla Maestra EDA → MODELO de la spec v5.

Dos voces que deben coincidir:
1. La regla: lo que la Tabla Maestra dice para esta firma estadística.
2. La evidencia: el backtest contra el baseline.
Si no coinciden, gana la evidencia y la app lo dice.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from . import backtest, config
from .carga import SerieLimpia
from .estructura_temporal import descomponer_stl, modulo_b_estacionariedad, modulo_d_estructura
from .perfil_y_distribucion import (modulo_a_profiling, modulo_c_distribucion, modulo_f_outliers,
                                    modulo_g_syntetos_boylan)
from .resultado import ResultadoModulo


@dataclass
class Diagnostico:
    serie: SerieLimpia
    modulos: dict[str, ResultadoModulo]
    reglas_activadas: list[str]          # filas de la Tabla Maestra que se cumplieron
    candidatos: list[str]                # modelos que la regla propone
    descartados: dict[str, str]          # modelo -> por qué no
    resultado_backtest: backtest.ResultadoBacktest
    recomendacion: str
    metodo_stock_seguridad: str
    advertencias: list[str] = field(default_factory=list)


def _elegir_candidatos(m: dict[str, ResultadoModulo], periodo: int) -> tuple[list[str], dict[str, str], list[str]]:
    a, b, c, d, g = (m[k].metricas for k in "ABCDG")
    reglas: list[str] = []
    candidatos: list[str] = []
    descartados: dict[str, str] = {}

    if a["n"] < config.N_HISTORIA_CORTA:
        reglas.append(f"A · n={a['n']} < {config.N_HISTORIA_CORTA}: historia corta → solo modelos parsimoniosos.")
        descartados["ARIMA"] = "historia demasiado corta para estimar (p,d,q) sin sobreajustar"
        return ["ETS"], descartados, reglas

    if a["pct_ceros"] > config.PCT_CEROS_INTERMITENTE or g["cuadrante"] in ("Intermittent", "Lumpy"):
        reglas.append(f"A/G · {a['pct_ceros']:.0%} de ceros, cuadrante {g['cuadrante']} → familia Croston.")
        descartados["ARIMA"] = "con tantos ceros, el supuesto de errores continuos y simétricos no se sostiene"
        descartados["ETS"] = "suaviza los ceros y pronostica un 'goteo' que nunca ocurre; Croston separa cuándo y cuánto"
        return ["Croston SBA"], descartados, reglas

    estacional = not (d["fuerza_estacional"] != d["fuerza_estacional"]) and d["fuerza_estacional"] > config.FUERZA_ESTACIONAL_DEBIL
    if estacional:
        reglas.append(f"D · Fs={d['fuerza_estacional']:.2f} > {config.FUERZA_ESTACIONAL_DEBIL}: modelo con componente estacional.")
    reglas.append(f"B · caso '{b['caso']}' → d={b['d']} en ARIMA.")
    if b["hurst"] == b["hurst"] and b["hurst"] < config.HURST_REVERSION:
        reglas.append(f"B · Hurst {b['hurst']:.2f} < {config.HURST_REVERSION}: revierte a la media → ETS de nivel local es natural.")
    if b["hay_quiebre"]:
        reglas.append(f"B · quiebre cerca de {b['fecha_quiebre']:%Y-%m}: los modelos que se adaptan rápido (ETS) sufren menos.")
    if g["cuadrante"] == "Erratic":
        reglas.append("G · cuadrante Erratic: tamaño muy variable → modelos robustos y más stock de seguridad.")

    candidatos = ["ETS", "ARIMA"]
    descartados["Croston SBA"] = f"solo {a['pct_ceros']:.0%} de ceros: no es demanda intermitente"
    if d["p_ljung_box"] >= config.ALFA:
        reglas.append("D · Ljung-Box no rechaza: el pasado casi no informa → el naive va a ser muy difícil de ganar.")
    return candidatos, descartados, reglas


def _metodo_stock_seguridad(m: dict[str, ResultadoModulo]) -> str:
    c, d = m["C"].metricas, m["D"].metricas
    nivel = f"{c['nivel_servicio']:.0%}"
    base = m["C"].veredicto
    if d["p_arch"] < config.ALFA:
        base += " Como la volatilidad viene en racimos, el σ debería ser condicional (GARCH, módulo 04), no uno fijo."
    return (f"{base} Referencia por período al {nivel}: z·σ = {c['ss_normal']:,.1f} "
            f"vs percentil empírico = {c['ss_empirico']:,.1f}.")


def diagnosticar(serie: SerieLimpia) -> Diagnostico:
    valores, periodo = serie.valores, serie.periodo_estacional
    componentes, fuerza_estacional, fuerza_tendencia = descomponer_stl(valores, periodo)
    estacional = componentes["estacional"] if componentes is not None else None

    modulos = {"A": modulo_a_profiling(valores, periodo)}
    modulos["B"] = modulo_b_estacionariedad(valores, estacional)
    modulos["C"] = modulo_c_distribucion(valores, modulos["A"].metricas)
    modulos["D"] = modulo_d_estructura(valores, periodo, componentes, fuerza_estacional, fuerza_tendencia)
    modulos["F"] = modulo_f_outliers(valores)
    modulos["G"] = modulo_g_syntetos_boylan(valores)

    candidatos, descartados, reglas = _elegir_candidatos(modulos, periodo)
    intermitente = "Croston SBA" in candidatos
    usar_estacional = (not intermitente and fuerza_estacional == fuerza_estacional
                       and fuerza_estacional > config.FUERZA_ESTACIONAL_DEBIL)
    fabrica = {"ETS": backtest.crear_ets(usar_estacional),
               "ARIMA": backtest.crear_arima(modulos["B"].metricas["d"], usar_estacional),
               "Croston SBA": backtest.croston_sba}
    metrica = "RMSSE" if intermitente else "MASE"
    if intermitente:
        reglas.append("Backtest · demanda intermitente: se mide con RMSSE, porque MASE premia pronosticar cero.")
    resultado = backtest.correr_backtest(valores, serie.horizonte, periodo, {c: fabrica[c] for c in candidatos},
                                         usar_estacional=usar_estacional, metrica=metrica)

    tabla = resultado.tabla.set_index("modelo")
    error_ganador, error_baseline = tabla.loc[resultado.ganador, metrica], tabla.loc[resultado.baseline, metrica]
    if resultado.ganador == resultado.baseline:
        mejor_retador = tabla.drop(index=[x for x in ("Naive", "Seasonal naive") if x in tabla.index])[metrica].idxmin()
        recomendacion = (f"Usa {resultado.baseline}. La regla proponía {', '.join(candidatos)}, pero el mejor "
                         f"({mejor_retador}, {metrica} {tabla.loc[mejor_retador, metrica]:.2f}) no le gana al baseline "
                         f"({metrica} {error_baseline:.2f}) por el {config.MASE_MEJORA_MINIMA:.0%} mínimo en al menos el "
                         f"{config.PCT_VENTANAS_GANADAS:.0%} de las ventanas. "
                         "Un modelo complejo que no supera al ingenuo solo agrega costo de mantenimiento.")
    else:
        mejora = 1 - error_ganador / error_baseline
        perdedores = [x for x in candidatos if x != resultado.ganador]
        recomendacion = (f"Usa {resultado.ganador}: {metrica} {error_ganador:.2f} vs {error_baseline:.2f} del {resultado.baseline} "
                         f"({mejora:.0%} menos error)." + (f" No uses {', '.join(perdedores)}: rindió peor en el mismo backtest." if perdedores else ""))

    advertencias = list(serie.bitacora)
    if modulos["F"].metricas["n_outliers"]:
        advertencias.append(f"{modulos['F'].metricas['n_outliers']} outliers sin tratar entraron al backtest; clasifícalos antes de producción.")
    return Diagnostico(serie, modulos, reglas, candidatos, descartados, resultado, recomendacion,
                       _metodo_stock_seguridad(modulos), advertencias)
