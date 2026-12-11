"""Carga y validación de la serie. Falla ruidosamente: un diagnóstico sobre datos rotos es peor que ninguno."""
from __future__ import annotations

from dataclasses import dataclass, field

import pandas as pd

from . import config


class SerieInvalidaError(ValueError):
    """La serie no se puede diagnosticar. El mensaje dice qué arreglar."""


@dataclass
class SerieLimpia:
    valores: pd.Series                    # índice datetime regular, float, sin nulos
    frecuencia: str                       # 'D', 'W', 'MS', ...
    periodo_estacional: int
    horizonte: int
    bitacora: list[str] = field(default_factory=list)  # qué se corrigió y por qué


def _normalizar_frecuencia(freq_inferida: str | None) -> str | None:
    if freq_inferida is None:
        return None
    raiz = freq_inferida.split("-")[0].upper()
    if raiz in ("W", "D"):
        return raiz
    if raiz in ("M", "ME", "MS"):
        return "MS"
    if raiz in ("Q", "QE", "QS"):
        return "QS"
    return raiz


def limpiar_serie(df: pd.DataFrame, columna_fecha: str, columna_valor: str) -> SerieLimpia:
    """Convierte un DataFrame crudo en una serie regular lista para diagnosticar."""
    bitacora: list[str] = []
    faltantes = {columna_fecha, columna_valor} - set(df.columns)
    if faltantes:
        raise SerieInvalidaError(f"No encuentro las columnas {sorted(faltantes)}. Columnas disponibles: {list(df.columns)}")

    crudo = df[[columna_fecha, columna_valor]].copy()
    filas_entrada = len(crudo)
    crudo[columna_fecha] = pd.to_datetime(crudo[columna_fecha], errors="coerce", dayfirst=False)
    crudo[columna_valor] = pd.to_numeric(crudo[columna_valor], errors="coerce")

    fechas_invalidas = crudo[columna_fecha].isna().sum()
    if fechas_invalidas:
        bitacora.append(f"{fechas_invalidas} filas con fecha ilegible descartadas.")
    crudo = crudo.dropna(subset=[columna_fecha])

    duplicados = crudo.duplicated(subset=[columna_fecha]).sum()
    if duplicados:
        bitacora.append(f"{duplicados} fechas repetidas: se sumaron (se asume que son líneas del mismo período).")
    serie = crudo.groupby(columna_fecha)[columna_valor].sum(min_count=1).sort_index()

    if len(serie) < config.N_MINIMO_PARA_DIAGNOSTICO:
        raise SerieInvalidaError(
            f"Solo hay {len(serie)} períodos válidos de {filas_entrada} filas. "
            f"El diagnóstico necesita al menos {config.N_MINIMO_PARA_DIAGNOSTICO}.")

    frecuencia = _normalizar_frecuencia(pd.infer_freq(serie.index))
    if frecuencia is None:
        # índice irregular: se infiere por la mediana del salto entre fechas
        salto_mediano = serie.index.to_series().diff().median()
        if salto_mediano <= pd.Timedelta(days=1):
            frecuencia = "D"
        elif salto_mediano <= pd.Timedelta(days=8):
            frecuencia = "W"
        elif salto_mediano <= pd.Timedelta(days=31):
            frecuencia = "MS"
        else:
            frecuencia = "QS"
        bitacora.append(f"Fechas irregulares: se asumió frecuencia {frecuencia} por el salto mediano ({salto_mediano.days} días).")

    regla_resample = {"D": "D", "W": "W-" + serie.index[0].day_name()[:3].upper(), "MS": "MS", "QS": "QS"}[frecuencia]
    if frecuencia in ("MS", "QS"):
        serie.index = serie.index.to_period(frecuencia[0]).to_timestamp()
    regular = serie.resample(regla_resample).sum(min_count=1) if frecuencia != "D" else serie.asfreq("D")

    huecos = int(regular.isna().sum())
    if huecos:
        bitacora.append(
            f"{huecos} períodos sin dato dentro del rango. Se rellenaron con 0 "
            "(supuesto de demanda: sin registro = sin venta). Si tu serie no es demanda, revisa este supuesto.")
        regular = regular.fillna(0.0)

    if (regular < 0).any():
        negativos = int((regular < 0).sum())
        bitacora.append(f"{negativos} valores negativos (¿devoluciones?). Se mantienen, pero Croston y log no aplican.")

    periodo = config.PERIODO_POR_FRECUENCIA.get(frecuencia, 1)
    horizonte = config.HORIZONTE_POR_FRECUENCIA.get(frecuencia, 4)
    return SerieLimpia(regular.astype(float), frecuencia, periodo, horizonte, bitacora)
