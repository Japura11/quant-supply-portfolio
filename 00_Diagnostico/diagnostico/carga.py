"""Carga y validación de la serie. Falla ruidosamente: un diagnóstico sobre datos rotos es peor que ninguno."""
from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from . import config

SEPARADORES_CANDIDATOS = (";", ",", "\t", "|")
MAX_LINEAS_TITULO = 10                # títulos de reporte que se toleran antes de la cabecera
PRIORIDAD_SEPARADOR = {"\t": 3, ";": 2, "|": 1, ",": 0}
VALORES_VACIOS = {"", "na", "n/a", "nan", "null", "none", "n.d.", "nd", "-"}

MESES_ES = {
    "ene": 1, "enero": 1,
    "feb": 2, "febrero": 2,
    "mar": 3, "marzo": 3,
    "abr": 4, "abril": 4,
    "may": 5, "mayo": 5,
    "jun": 6, "junio": 6,
    "jul": 7, "julio": 7,
    "ago": 8, "agosto": 8,
    "sep": 9, "set": 9, "sept": 9, "septiembre": 9, "setiembre": 9,
    "oct": 10, "octubre": 10,
    "nov": 11, "noviembre": 11,
    "dic": 12, "diciembre": 12,
}

NOMBRES_FECHA_COMUNES = {
    "fecha", "date", "periodo", "período", "period", "mes", "month",
    "dia", "día", "semana", "week", "time", "timestamp", "datetime",
}
NOMBRES_SERIE_COMUNES = {
    "serie", "series", "sku", "producto", "product", "item", "codigo", "código",
    "categoria", "categoría", "tienda", "sucursal", "region", "región",
    "variable", "indicador", "nombre", "id", "canal", "linea", "línea",
}

# Patrones para detectar separador decimal vs miles
_RE_ENTERO = re.compile(r"^[+-]?\d+$")
_RE_CIENTIFICA = re.compile(r"^[+-]?\d+(?:\.\d+)?[eE][+-]?\d+$")
_RE_AMBOS_DECIMAL_COMA = re.compile(r"^[+-]?\d{1,3}(?:\.\d{3})+,\d+$")
_RE_AMBOS_DECIMAL_PUNTO = re.compile(r"^[+-]?\d{1,3}(?:,\d{3})+\.\d+$")
_RE_MILES_COMA_MULTI = re.compile(r"^[+-]?\d{1,3}(?:,\d{3}){2,}$")
_RE_MILES_PUNTO_MULTI = re.compile(r"^[+-]?\d{1,3}(?:\.\d{3}){2,}$")
_RE_SOLO_MILES_PUNTO = re.compile(r"^[+-]?\d{1,3}(?:\.\d{3})+$")
_RE_SOLO_MILES_COMA = re.compile(r"^[+-]?\d{1,3}(?:,\d{3})+$")
_RE_UNA_COMA = re.compile(r"^[+-]?(\d+),(\d+)$")
_RE_UN_PUNTO = re.compile(r"^[+-]?(\d+)\.(\d+)$")
_RE_AMBIGUO_COMA = re.compile(r"^[+-]?[1-9]\d{0,2},\d{3}$")
_RE_AMBIGUO_PUNTO = re.compile(r"^[+-]?[1-9]\d{0,2}\.\d{3}$")

# Patrones de fecha mutuamente excluyentes (un solo formato por columna)
_SUFIJO_HORA = r"(?:[ T]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?"
_RE_ISO = re.compile(rf"^(\d{{4}})([-/])(\d{{1,2}})\2(\d{{1,2}}){_SUFIJO_HORA}$")
_RE_DMY_MDY = re.compile(rf"^(\d{{1,2}})([/-])(\d{{1,2}})\2(\d{{2}}|\d{{4}}){_SUFIJO_HORA}$")
_RE_ANIO_MES = re.compile(r"^(\d{4})([/-])(\d{1,2})$")
_RE_MES_ANIO = re.compile(r"^(\d{1,2})([/-])(\d{4})$")
_RE_MES_ES_ANIO = re.compile(r"^([a-zA-ZáéíóúÁÉÍÓÚñÑ]+)[.\-/\s]+(\d{2}|\d{4})$")
_RE_ANIO_MES_ES = re.compile(r"^(\d{4})[.\-/\s]+([a-zA-ZáéíóúÁÉÍÓÚñÑ]+)$")
_RE_DIA_MES_ES_ANIO = re.compile(r"^(\d{1,2})[.\-/\s]+([a-zA-ZáéíóúÁÉÍÓÚñÑ]+)[.\-/\s]+(\d{2}|\d{4})$")


# Símbolos que acompañan a un monto: "S/ 1.500,25", "US$ 20", "15%"
_RE_SIMBOLOS = re.compile(r"S/\.?|US\$|[$€%\s\u00a0]", re.IGNORECASE)


class SerieInvalidaError(ValueError):
    """La serie no se puede diagnosticar. El mensaje dice qué arreglar."""


@dataclass
class TablaLeida:
    df: pd.DataFrame                                  # textos crudos tal como vienen en el CSV
    separador: str                                    # ';', ',', '\t' o '|'
    decimal: str                                      # '.' o ','
    codificacion: str                                 # 'utf-8-sig' o 'cp1252'
    bitacora: list[str] = field(default_factory=list) # qué se detectó o desambiguó al leer
    decimal_dudoso: bool = False                      # True si '1.200' pudo ser 1200 o 1.2: pedir confirmación


@dataclass
class SerieLimpia:
    valores: pd.Series                    # índice datetime regular, float, sin nulos
    frecuencia: str                       # 'D', 'W', 'MS', 'QS'
    periodo_estacional: int
    horizonte: int
    bitacora: list[str] = field(default_factory=list)  # qué se corrigió y por qué


def _decodificar_csv(contenido: bytes) -> tuple[str, str, list[str]]:
    if isinstance(contenido, (bytearray, memoryview)):
        contenido = bytes(contenido)
    if not contenido or not contenido.strip():
        raise SerieInvalidaError("El archivo CSV está vacío.")
    try:
        texto = contenido.decode("utf-8-sig")
        codificacion = "utf-8-sig"
        bitacora: list[str] = []
    except UnicodeDecodeError:
        try:
            texto = contenido.decode("cp1252")
            codificacion = "cp1252"
            bitacora = ["Codificación detectada: cp1252 (Excel/Windows en español)."]
        except UnicodeDecodeError as error:
            raise SerieInvalidaError(
                "No se pudo decodificar el archivo como UTF-8 ni como Windows-1252 (cp1252)."
            ) from error
    if not texto.strip():
        raise SerieInvalidaError("El archivo CSV está vacío.")
    return texto, codificacion, bitacora


def _detectar_separador(texto: str) -> str:
    """Detecta el separador contando columnas consistentes fuera de comillas."""
    mejor: tuple[float, int, int, str] | None = None
    hay_varias_lineas = False

    for sep in SEPARADORES_CANDIDATOS:
        filas: list[list[str]] = []
        try:
            for fila in csv.reader(io.StringIO(texto), delimiter=sep):
                if any(celda.strip() for celda in fila):
                    filas.append(fila)
                    if len(filas) >= 50:
                        break
        except csv.Error:
            continue
        if len(filas) >= 2:
            hay_varias_lineas = True
        else:
            continue
        cols_encabezado = len(filas[0])
        if cols_encabezado < 2:
            continue
        # Una fila calza si tiene las columnas del encabezado; se toleran separadores sobrantes al final
        calzan = [len(f) >= cols_encabezado and not any(c.strip() for c in f[cols_encabezado:]) for f in filas[1:]]
        consistencia = sum(calzan) / len(calzan)
        if consistencia < 0.8:
            continue
        puntaje = (consistencia, cols_encabezado, PRIORIDAD_SEPARADOR[sep], sep)
        if mejor is None or puntaje > mejor:
            mejor = puntaje

    if not hay_varias_lineas:
        raise SerieInvalidaError("El CSV solo tiene encabezado (sin filas de datos).")
    if mejor is None:
        raise SerieInvalidaError(
            "El CSV tiene una sola columna o un separador inconsistente "
            "(se probaron ';', ',', tabulador y '|'). Se necesitan al menos una columna de fecha y una de valor."
        )
    return mejor[3]


def _clasificar_token_numerico(texto: str) -> str | None:
    if _RE_ENTERO.match(texto):
        return "entero"
    if _RE_CIENTIFICA.match(texto):
        return "punto"
    if _RE_AMBOS_DECIMAL_COMA.match(texto):
        return "coma"
    if _RE_AMBOS_DECIMAL_PUNTO.match(texto):
        return "punto"
    if _RE_MILES_COMA_MULTI.match(texto):
        return "punto"
    if _RE_MILES_PUNTO_MULTI.match(texto):
        return "coma"
    if _RE_UNA_COMA.match(texto):
        return "ambiguo_coma" if _RE_AMBIGUO_COMA.match(texto) else "coma"
    if _RE_UN_PUNTO.match(texto):
        return "ambiguo_punto" if _RE_AMBIGUO_PUNTO.match(texto) else "punto"
    return None


def _resolver_ambiguo_por_escala(ambiguos: list[str], enteros: list[float], sep_ambiguo: str) -> str | None:
    """Usa la magnitud de los enteros de la misma columna para decidir si '1,234' es miles o decimal."""
    enteros_nz = [abs(x) for x in enteros if x != 0]
    if not enteros_nz:
        return None
    mediana_enteros = float(np.median(enteros_nz))
    mediana_miles = float(np.median([abs(float(x.replace(sep_ambiguo, ""))) for x in ambiguos]))
    mediana_decimal = float(np.median([abs(float(x.replace(sep_ambiguo, "."))) for x in ambiguos]))
    dist_miles = abs(np.log10(mediana_miles) - np.log10(mediana_enteros))
    dist_decimal = abs(np.log10(mediana_decimal) - np.log10(mediana_enteros))
    if dist_miles < dist_decimal:
        return "." if sep_ambiguo == "," else ","
    return sep_ambiguo


def _detectar_decimal_tabla(df: pd.DataFrame, separador: str) -> tuple[str, list[str]]:
    """Detecta '.' o ',' como separador decimal y anota en la bitácora los casos ambiguos."""
    bitacora: list[str] = []
    votos_coma_total = 0
    votos_punto_total = 0
    resueltos_coma = 0
    resueltos_punto = 0
    sin_resolver: list[tuple[str, str, str]] = []

    for col in df.columns:
        valores = [
            _RE_SIMBOLOS.sub("", v)
            for v in df[col].astype(str)
            if v.strip().lower() not in VALORES_VACIOS
        ]
        if not valores:
            continue
        clases = [_clasificar_token_numerico(v) for v in valores]
        n_numericos = sum(c is not None for c in clases)
        if n_numericos / len(valores) < 0.7:
            continue

        votos_coma = sum(c == "coma" for c in clases)
        votos_punto = sum(c == "punto" for c in clases)
        ambiguos_coma = [v for v, c in zip(valores, clases) if c == "ambiguo_coma"]
        ambiguos_punto = [v for v, c in zip(valores, clases) if c == "ambiguo_punto"]
        enteros = [float(v) for v, c in zip(valores, clases) if c == "entero"]

        votos_coma_total += votos_coma
        votos_punto_total += votos_punto

        if votos_coma > 0 and votos_punto == 0:
            if ambiguos_coma or ambiguos_punto:
                ejemplo = (ambiguos_coma or ambiguos_punto)[0]
                bitacora.append(
                    f"Columna '{col}': valor ambiguo '{ejemplo}' interpretado con decimal ',' según el resto de la columna."
                )
        elif votos_punto > 0 and votos_coma == 0:
            if ambiguos_coma or ambiguos_punto:
                ejemplo = (ambiguos_coma or ambiguos_punto)[0]
                bitacora.append(
                    f"Columna '{col}': valor ambiguo '{ejemplo}' interpretado con decimal '.' según el resto de la columna."
                )
        elif votos_coma > 0 and votos_punto > 0:
            dec_col = "," if votos_coma > votos_punto else "."
            bitacora.append(
                f"Columna '{col}': mezcla formatos con '.' y ','; se eligió decimal '{dec_col}' por mayoría."
            )
        elif ambiguos_coma and not ambiguos_punto:
            dec_col = _resolver_ambiguo_por_escala(ambiguos_coma, enteros, ",")
            if dec_col is not None:
                if dec_col == ",":
                    resueltos_coma += 1
                else:
                    resueltos_punto += 1
                rol = "decimal" if dec_col == "," else "separador de miles"
                bitacora.append(
                    f"Columna '{col}': valor ambiguo '{ambiguos_coma[0]}' interpretado como {rol} "
                    f"(decimal '{dec_col}') según la escala del resto de la columna."
                )
            else:
                sin_resolver.append((col, ",", ambiguos_coma[0]))
        elif ambiguos_punto and not ambiguos_coma:
            dec_col = _resolver_ambiguo_por_escala(ambiguos_punto, enteros, ".")
            if dec_col is not None:
                if dec_col == ",":
                    resueltos_coma += 1
                else:
                    resueltos_punto += 1
                rol = "decimal" if dec_col == "." else "separador de miles"
                bitacora.append(
                    f"Columna '{col}': valor ambiguo '{ambiguos_punto[0]}' interpretado como {rol} "
                    f"(decimal '{dec_col}') según la escala del resto de la columna."
                )
            else:
                sin_resolver.append((col, ".", ambiguos_punto[0]))
        elif ambiguos_coma and ambiguos_punto:
            sin_resolver.append((col, ",", ambiguos_coma[0]))

    if votos_coma_total > votos_punto_total:
        decimal = ","
    elif votos_punto_total > votos_coma_total:
        decimal = "."
    elif resueltos_coma > resueltos_punto:
        decimal = ","
    elif resueltos_punto > resueltos_coma:
        decimal = "."
    elif any(sep_amb == "," for _, sep_amb, _ in sin_resolver):
        decimal = "," if separador == ";" else "."
    else:
        decimal = "."

    hay_pista = votos_coma_total != votos_punto_total or resueltos_coma != resueltos_punto
    motivo = "según las otras columnas" if hay_pista else "sin referencias en el archivo"
    for col, sep_amb, ejemplo in sin_resolver:
        rol = "decimal" if decimal == sep_amb else "separador de miles"
        bitacora.append(
            f"Columna '{col}': valor ambiguo '{ejemplo}', {motivo}; "
            f"se asumió {rol} (decimal '{decimal}')."
        )

    return decimal, bitacora


def _convertir_valor_numerico(valor: object, decimal: str) -> float:
    if isinstance(valor, (int, float, np.number)):
        return float(valor)
    s = _RE_SIMBOLOS.sub("", str(valor))
    if s.lower() in VALORES_VACIOS:
        return np.nan
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif decimal == ",":
        if "," in s:
            s = s.replace(",", ".")
        elif _RE_SOLO_MILES_PUNTO.match(s):
            s = s.replace(".", "")
    else:
        if _RE_SOLO_MILES_COMA.match(s):
            s = s.replace(",", "")
        elif _RE_UNA_COMA.match(s):
            s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return np.nan


def _convertir_serie_numerica(serie: pd.Series, decimal: str) -> pd.Series:
    if pd.api.types.is_numeric_dtype(serie):
        return pd.to_numeric(serie, errors="coerce").astype(float)
    convertidos = [_convertir_valor_numerico(v, decimal) for v in serie]
    return pd.Series(convertidos, index=serie.index, dtype=float)


def _saltar_titulos(texto: str) -> tuple[str, str, int]:
    """Salta títulos o líneas sueltas antes de la cabecera. Devuelve (texto, separador, líneas saltadas)."""
    lineas = texto.splitlines(keepends=True)
    primer_error: SerieInvalidaError | None = None
    for salto in range(min(MAX_LINEAS_TITULO, len(lineas) - 1) + 1):
        candidato = "".join(lineas[salto:])
        try:
            separador = _detectar_separador(candidato)
        except SerieInvalidaError as error:
            primer_error = primer_error or error
            continue
        cabecera = next((f for f in csv.reader(io.StringIO(candidato), delimiter=separador)
                         if any(c.strip() for c in f)), [])
        if any(_clasificar_fecha(c.strip()) for c in cabecera):   # ya es una fila de datos: la cabecera quedó atrás
            break
        if sum(bool(c.strip()) for c in cabecera) >= 2:   # "Reporte;;" no es una cabecera
            return candidato, separador, salto
    raise primer_error or SerieInvalidaError("No encuentro una cabecera con al menos dos columnas con nombre.")


def leer_csv(contenido: bytes, decimal: str | None = None) -> TablaLeida:
    """Lee un CSV en bytes preservando textos crudos y detecta codificación, separador y decimal."""
    texto, codificacion, bitacora = _decodificar_csv(contenido)
    texto, separador, saltadas = _saltar_titulos(texto)
    if saltadas:
        bitacora.append(f"{saltadas} línea(s) antes de la cabecera ignoradas.")
    try:
        df = pd.read_csv(io.StringIO(texto), sep=separador, dtype=str, keep_default_na=False, index_col=False)
    except (pd.errors.ParserError, pd.errors.EmptyDataError, UnicodeError) as error:
        raise SerieInvalidaError(f"No se pudo leer el CSV con separador '{separador}': {error}") from error

    df.columns = [str(c).strip() for c in df.columns]
    # Quita columnas vacías sin nombre producto de un separador sobrante al final de cada línea
    cols_vacias_sin_nombre = [
        c for c in df.columns
        if c.startswith("Unnamed:") and df[c].astype(str).str.strip().eq("").all()
    ]
    if cols_vacias_sin_nombre:
        df = df.drop(columns=cols_vacias_sin_nombre)

    if df.empty:
        raise SerieInvalidaError("El CSV solo tiene encabezado (sin filas de datos).")
    if df.shape[1] < 2:
        raise SerieInvalidaError(
            "El CSV tiene una sola columna. Se necesitan al menos una columna de fecha y una de valor."
        )

    dudoso = False
    if decimal is None:
        decimal, bitacora_decimal = _detectar_decimal_tabla(df, separador)
        bitacora.extend(bitacora_decimal)
        dudoso = any("sin referencias en el archivo" in linea for linea in bitacora_decimal)
    else:
        bitacora.append(f"Decimal '{decimal}' elegido por el usuario.")
    return TablaLeida(df=df, separador=separador, decimal=decimal, codificacion=codificacion,
                      bitacora=bitacora, decimal_dudoso=dudoso)


def _expandir_anio(anio_txt: str) -> int:
    anio = int(anio_txt)
    if len(anio_txt) == 2:
        return 2000 + anio if anio <= 68 else 1900 + anio
    return anio


def _normalizar_mes_es(texto: str) -> int | None:
    return MESES_ES.get(texto.strip().lower().rstrip("."))


def _timestamp_seguro(anio: int, mes: int, dia: int):
    try:
        return pd.Timestamp(anio, mes, dia)
    except ValueError:
        return pd.NaT


def _clasificar_fecha(texto: str) -> tuple | None:
    m = _RE_ISO.match(texto)
    if m:
        return ("iso", m.group(2))
    m = _RE_DMY_MDY.match(texto)
    if m:
        return ("dmy_mdy", m.group(2), len(m.group(4)))
    m = _RE_ANIO_MES.match(texto)
    if m:
        return ("anio_mes", m.group(2))
    m = _RE_MES_ANIO.match(texto)
    if m:
        return ("mes_anio", m.group(2))
    m = _RE_DIA_MES_ES_ANIO.match(texto)
    if m and _normalizar_mes_es(m.group(2)) is not None:
        return ("dia_mes_es_anio",)
    m = _RE_MES_ES_ANIO.match(texto)
    if m and _normalizar_mes_es(m.group(1)) is not None:
        return ("mes_es_anio",)
    m = _RE_ANIO_MES_ES.match(texto)
    if m and _normalizar_mes_es(m.group(2)) is not None:
        return ("anio_mes_es",)
    return None


def _es_frecuencia_regular(fechas: pd.Series) -> bool:
    validas = fechas.dropna()
    if validas.empty:
        return False
    idx = pd.DatetimeIndex(validas.unique()).sort_values()
    if len(idx) < 3:
        return False
    if pd.infer_freq(idx) is not None:
        return True
    # Mensual o trimestral en día fijo distinto al 1 (p. ej. día 5 o 15 de cada mes)
    meses_abs = idx.year * 12 + idx.month
    pasos_mes = np.diff(meses_abs)
    dia_consistente = idx.day.nunique() == 1 or bool((idx.day >= 28).all())
    if dia_consistente and np.all(pasos_mes >= 1):
        if (pasos_mes == 1).mean() >= 0.85 and pasos_mes.max() <= 3:
            return True
        if (pasos_mes == 3).mean() >= 0.85 and pasos_mes.max() <= 6:
            return True
    return False


def _parsear_dmy_mdy(textos: list[str], sep: str, len_anio: int, orden: str, index: pd.Index) -> pd.Series:
    resultados = []
    for t in textos:
        m = _RE_DMY_MDY.match(t)
        if not m or m.group(2) != sep or len(m.group(4)) != len_anio:
            resultados.append(pd.NaT)
            continue
        a, b, anio = int(m.group(1)), int(m.group(3)), _expandir_anio(m.group(4))
        dia, mes = (a, b) if orden == "dmy" else (b, a)
        resultados.append(_timestamp_seguro(anio, mes, dia))
    return pd.Series(pd.DatetimeIndex(resultados), index=index)


def interpretar_fechas(serie_texto: pd.Series) -> tuple[pd.Series, str, list[str]]:
    """Interpreta una columna de fechas usando UN solo formato para toda la columna."""
    serie = serie_texto if isinstance(serie_texto, pd.Series) else pd.Series(serie_texto)
    if pd.api.types.is_datetime64_any_dtype(serie):
        return pd.to_datetime(serie, errors="coerce"), "datetime", []

    textos = [
        "" if pd.isna(v) or str(v).strip().lower() in VALORES_VACIOS else str(v).strip()
        for v in serie
    ]
    no_vacios = [t for t in textos if t]
    if not no_vacios:
        raise SerieInvalidaError("La columna de fecha no tiene valores.")

    conteos: dict[tuple, int] = {}
    for t in no_vacios:
        clave = _clasificar_fecha(t)
        if clave is not None:
            conteos[clave] = conteos.get(clave, 0) + 1

    if not conteos:
        raise SerieInvalidaError(
            "No se reconoció ningún formato de fecha válido. Formatos admitidos: "
            "aaaa-mm-dd, dd/mm/aaaa, mm/dd/aaaa, dd-mm-aaaa, aaaa-mm, mm/aaaa y meses en español (ej. Ene.2024 o ene-24)."
        )
    if len(conteos) > 1:
        raise SerieInvalidaError(
            "La columna de fecha mezcla varios formatos distintos. Usa un solo formato en toda la columna."
        )

    familia = next(iter(conteos))
    bitacora: list[str] = []
    tipo = familia[0]

    if tipo == "iso":
        sep = familia[1]
        formato = f"aaaa{sep}mm{sep}dd"
        resultados = []
        for t in textos:
            m = _RE_ISO.match(t)
            if not m or m.group(2) != sep:
                resultados.append(pd.NaT)
                continue
            # ISO nunca invierte mes y día: si mes > 12 queda inválido (NaT)
            resultados.append(_timestamp_seguro(int(m.group(1)), int(m.group(3)), int(m.group(4))))
        fechas = pd.Series(pd.DatetimeIndex(resultados), index=serie.index)
        if fechas.notna().sum() == 0:
            raise SerieInvalidaError(
                f"Las fechas en formato ISO ({formato}) tienen mes > 12 o días inválidos. ISO nunca se invierte."
            )
        return fechas, formato, bitacora

    if tipo == "dmy_mdy":
        _, sep, len_anio = familia
        sufijo_anio = "aaaa" if len_anio == 4 else "aa"
        pares = []
        for t in no_vacios:
            m = _RE_DMY_MDY.match(t)
            if m and m.group(2) == sep and len(m.group(4)) == len_anio:
                pares.append((int(m.group(1)), int(m.group(3))))
        primero_gt_12 = any(a > 12 for a, _ in pares)
        segundo_gt_12 = any(b > 12 for _, b in pares)

        if primero_gt_12 and segundo_gt_12:
            raise SerieInvalidaError(
                f"La columna de fecha mezcla dd{sep}mm y mm{sep}dd "
                "(hay valores con el primer número > 12 y otros con el segundo > 12). "
                "Usa un solo formato en toda la columna."
            )
        if primero_gt_12:
            formato = f"dd{sep}mm{sep}{sufijo_anio}"
            fechas = _parsear_dmy_mdy(textos, sep, len_anio, "dmy", serie.index)
        elif segundo_gt_12:
            formato = f"mm{sep}dd{sep}{sufijo_anio}"
            fechas = _parsear_dmy_mdy(textos, sep, len_anio, "mdy", serie.index)
        else:
            fechas_dmy = _parsear_dmy_mdy(textos, sep, len_anio, "dmy", serie.index)
            fechas_mdy = _parsear_dmy_mdy(textos, sep, len_anio, "mdy", serie.index)
            if _es_frecuencia_regular(fechas_mdy) and not _es_frecuencia_regular(fechas_dmy):
                formato = f"mm{sep}dd{sep}{sufijo_anio}"
                fechas = fechas_mdy
                bitacora.append(
                    f"Fechas ambiguas (todos los números ≤ 12): se eligió {formato} "
                    "porque es el único orden con frecuencia regular."
                )
            else:
                formato = f"dd{sep}mm{sep}{sufijo_anio}"
                fechas = fechas_dmy
                bitacora.append(
                    f"Fechas ambiguas (todos los números ≤ 12): se asumió {formato} (convención Perú)."
                )
        if fechas.notna().sum() == 0:
            raise SerieInvalidaError(f"Ninguna fecha resultó válida con el formato {formato}.")
        return fechas, formato, bitacora

    if tipo == "anio_mes":
        sep = familia[1]
        formato = f"aaaa{sep}mm"
        resultados = [
            _timestamp_seguro(int(m.group(1)), int(m.group(3)), 1)
            if (m := _RE_ANIO_MES.match(t)) and m.group(2) == sep else pd.NaT
            for t in textos
        ]
    elif tipo == "mes_anio":
        sep = familia[1]
        formato = f"mm{sep}aaaa"
        resultados = [
            _timestamp_seguro(int(m.group(3)), int(m.group(1)), 1)
            if (m := _RE_MES_ANIO.match(t)) and m.group(2) == sep else pd.NaT
            for t in textos
        ]
    elif tipo == "mes_es_anio":
        formato = "mes-español"
        resultados = []
        for t in textos:
            m = _RE_MES_ES_ANIO.match(t)
            mes = _normalizar_mes_es(m.group(1)) if m else None
            resultados.append(_timestamp_seguro(_expandir_anio(m.group(2)), mes, 1) if m and mes else pd.NaT)
    elif tipo == "anio_mes_es":
        formato = "mes-español"
        resultados = []
        for t in textos:
            m = _RE_ANIO_MES_ES.match(t)
            mes = _normalizar_mes_es(m.group(2)) if m else None
            resultados.append(_timestamp_seguro(int(m.group(1)), mes, 1) if m and mes else pd.NaT)
    else:  # dia_mes_es_anio
        formato = "mes-español"
        resultados = []
        for t in textos:
            m = _RE_DIA_MES_ES_ANIO.match(t)
            mes = _normalizar_mes_es(m.group(2)) if m else None
            resultados.append(
                _timestamp_seguro(_expandir_anio(m.group(3)), mes, int(m.group(1))) if m and mes else pd.NaT
            )

    fechas = pd.Series(pd.DatetimeIndex(resultados), index=serie.index)
    if fechas.notna().sum() == 0:
        raise SerieInvalidaError(f"Ninguna fecha resultó válida con el formato {formato}.")
    return fechas, formato, bitacora


def detectar_columna_fecha(df: pd.DataFrame) -> str | None:
    """Devuelve el nombre de la columna que parece contener fechas, o None si ninguna sirve."""
    candidatas: list[str] = []
    for col in df.columns:
        serie = df[col]
        if pd.api.types.is_datetime64_any_dtype(serie):
            candidatas.append(col)
            continue
        muestra = serie[~serie.astype(str).str.strip().str.lower().isin(VALORES_VACIOS)].head(100)
        if muestra.empty:
            continue
        try:
            fechas, _, _ = interpretar_fechas(muestra)
        except SerieInvalidaError:
            continue
        if fechas.notna().mean() >= 0.7:
            candidatas.append(col)

    if not candidatas:
        return None
    for col in candidatas:
        if col.strip().lower() in NOMBRES_FECHA_COMUNES:
            return col
    return candidatas[0]


def _es_columna_numerica(serie: pd.Series, decimal: str) -> bool:
    if pd.api.types.is_numeric_dtype(serie):
        return bool(serie.notna().any())
    no_vacios = [v for v in serie.astype(str) if v.strip().lower() not in VALORES_VACIOS]
    if not no_vacios:
        return False
    validos = sum(not np.isnan(_convertir_valor_numerico(v, decimal)) for v in no_vacios)
    return validos / len(no_vacios) >= 0.7


def _asegurar_tabla(tabla: TablaLeida | pd.DataFrame) -> TablaLeida:
    if isinstance(tabla, TablaLeida):
        return tabla
    decimal, bitacora = _detectar_decimal_tabla(tabla, ",")
    return TablaLeida(df=tabla, separador=",", decimal=decimal, codificacion="memoria", bitacora=bitacora)


def _resolver_estructura_tabla(
    tabla: TablaLeida,
    columna_fecha: str | None = None,
    columnas_valor: list[str] | None = None,
    columna_serie: str | None = None,
) -> tuple[str, str, str | None, list[str]]:
    """Devuelve (columna_fecha, 'ancho'|'largo', columna_serie, columnas_valor)."""
    df = tabla.df
    if columna_fecha is None:
        columna_fecha = detectar_columna_fecha(df)
        if columna_fecha is None:
            raise SerieInvalidaError(
                f"No se encontró ninguna columna de fecha válida. Columnas disponibles: {list(df.columns)}"
            )
    elif columna_fecha not in df.columns:
        raise SerieInvalidaError(
            f"No encuentro la columna de fecha '{columna_fecha}'. Columnas disponibles: {list(df.columns)}"
        )

    if columna_serie is not None:
        if columna_serie not in df.columns:
            raise SerieInvalidaError(
                f"No encuentro la columna de serie '{columna_serie}'. Columnas disponibles: {list(df.columns)}"
            )
        if columna_serie == columna_fecha:
            raise SerieInvalidaError("La columna de serie no puede ser igual a la columna de fecha.")

    if columnas_valor is not None:
        if isinstance(columnas_valor, str):
            columnas_valor = [columnas_valor]
        faltantes = [c for c in columnas_valor if c not in df.columns]
        if faltantes:
            raise SerieInvalidaError(
                f"No encuentro las columnas de valor {faltantes}. Columnas disponibles: {list(df.columns)}"
            )
        if not columnas_valor:
            raise SerieInvalidaError("Debes indicar al menos una columna de valor.")
        if columna_fecha in columnas_valor:
            raise SerieInvalidaError("La columna de fecha no puede usarse también como columna de valor.")

    otras = [c for c in df.columns if c != columna_fecha]
    if not otras:
        raise SerieInvalidaError("La tabla solo tiene columna de fecha y ninguna columna de valor.")

    if columna_serie is not None:
        cols_val = (
            list(columnas_valor)
            if columnas_valor is not None
            else [c for c in otras if c != columna_serie and _es_columna_numerica(df[c], tabla.decimal)]
        )
        if not cols_val:
            raise SerieInvalidaError(
                f"No se encontró ninguna columna numérica de valor además de '{columna_fecha}' y '{columna_serie}'."
            )
        return columna_fecha, "largo", columna_serie, cols_val

    fechas_txt = df[columna_fecha].astype(str).str.strip()
    dups_fecha = int(fechas_txt.duplicated().sum())

    if columnas_valor is not None:
        if len(columnas_valor) == 1:
            restantes_texto = [
                c for c in otras
                if c not in columnas_valor and not _es_columna_numerica(df[c], tabla.decimal)
            ]
            for col_t in restantes_texto:
                etiquetas = df[col_t].astype(str).str.strip()
                n_unicos = int(etiquetas[~etiquetas.str.lower().isin(VALORES_VACIOS)].nunique())
                dups_con = int(df.assign(_f=fechas_txt, _s=etiquetas).duplicated(subset=["_f", "_s"]).sum())
                if dups_fecha > 0 and dups_con < dups_fecha and n_unicos >= 2:
                    return columna_fecha, "largo", col_t, list(columnas_valor)
        return columna_fecha, "ancho", None, list(columnas_valor)

    cols_num = [c for c in otras if _es_columna_numerica(df[c], tabla.decimal)]
    cols_texto = [
        c for c in otras
        if c not in cols_num and df[c].astype(str).str.strip().ne("").any()
    ]
    if not cols_num:
        raise SerieInvalidaError(
            f"No se encontró ninguna columna numérica de valor. Columnas disponibles: {list(df.columns)}"
        )

    candidatas_largo: list[tuple[int, int, str]] = []
    for col_t in cols_texto:
        etiquetas = df[col_t].astype(str).str.strip()
        n_unicos = int(etiquetas[~etiquetas.str.lower().isin(VALORES_VACIOS)].nunique())
        dups_con = int(df.assign(_f=fechas_txt, _s=etiquetas).duplicated(subset=["_f", "_s"]).sum())
        explica_repetidas = dups_fecha > 0 and dups_con < dups_fecha and n_unicos >= 2
        es_largo_clasico = len(cols_num) == 1 and (
            n_unicos >= 2 or col_t.strip().lower() in NOMBRES_SERIE_COMUNES
        )
        if explica_repetidas or es_largo_clasico:
            prioridad_nombre = 0 if col_t.strip().lower() in NOMBRES_SERIE_COMUNES else 1
            candidatas_largo.append((dups_con, prioridad_nombre, col_t))

    if candidatas_largo:
        candidatas_largo.sort()
        return columna_fecha, "largo", candidatas_largo[0][2], cols_num

    # Caso especial: formato largo donde el identificador de serie es numérico (p. ej. columna 'sku')
    if len(cols_num) >= 2 and dups_fecha > 0:
        for col_id in cols_num:
            if col_id.strip().lower() in NOMBRES_SERIE_COMUNES:
                etiquetas = df[col_id].astype(str).str.strip()
                n_unicos = int(etiquetas.nunique())
                dups_con = int(df.assign(_f=fechas_txt, _s=etiquetas).duplicated(subset=["_f", "_s"]).sum())
                if dups_con < dups_fecha and n_unicos >= 2:
                    return columna_fecha, "largo", col_id, [c for c in cols_num if c != col_id]

    return columna_fecha, "ancho", None, cols_num


def series_disponibles(
    tabla: TablaLeida | pd.DataFrame,
    columna_fecha: str | None = None,
    columnas_valor: list[str] | None = None,
    columna_serie: str | None = None,
) -> list[str]:
    """Devuelve los nombres de las series disponibles en una tabla en formato ancho o largo."""
    tabla_norm = _asegurar_tabla(tabla)
    _, formato, col_serie, cols_val = _resolver_estructura_tabla(
        tabla_norm, columna_fecha, columnas_valor, columna_serie
    )
    if formato == "ancho":
        return list(cols_val)
    assert col_serie is not None
    etiquetas = [
        et for et in tabla_norm.df[col_serie].astype(str).str.strip().unique()
        if et.lower() not in VALORES_VACIOS
    ]
    if len(cols_val) == 1:
        return etiquetas
    return [f"{et} · {col}" for et in etiquetas for col in cols_val]


def separar_series(
    tabla: TablaLeida | pd.DataFrame,
    columna_fecha: str | None = None,
    columnas_valor: list[str] | None = None,
    columna_serie: str | None = None,
) -> tuple[dict[str, pd.DataFrame], list[str]]:
    """Separa una tabla (ancho o largo) en dict[nombre -> DataFrame[fecha, valor]] y bitácora."""
    tabla_norm = _asegurar_tabla(tabla)
    df = tabla_norm.df
    col_fecha, formato, col_serie, cols_val = _resolver_estructura_tabla(
        tabla_norm, columna_fecha, columnas_valor, columna_serie
    )
    bitacora: list[str] = []

    fechas, formato_fecha, bitacora_fechas = interpretar_fechas(df[col_fecha])
    bitacora.extend(bitacora_fechas)

    invalidas = int(fechas.isna().sum())
    if invalidas:
        bitacora.append(f"{invalidas} filas con fecha ilegible descartadas.")
    mascara_validas = fechas.notna()

    df_valido = df.loc[mascara_validas].reset_index(drop=True)
    fechas_validas = fechas.loc[mascara_validas].reset_index(drop=True)

    series: dict[str, pd.DataFrame] = {}
    if formato == "ancho":
        for col in cols_val:
            valores = _convertir_serie_numerica(df_valido[col], tabla_norm.decimal)
            series[col] = pd.DataFrame({"fecha": fechas_validas, "valor": valores})
        if len(cols_val) > 1:
            bitacora.append(f"Formato ancho detectado ({len(cols_val)} series, fechas {formato_fecha}).")
    else:
        assert col_serie is not None
        etiquetas = df_valido[col_serie].astype(str).str.strip()
        orden_etiquetas = [et for et in etiquetas.unique() if et.lower() not in VALORES_VACIOS]
        if not orden_etiquetas:
            raise SerieInvalidaError(f"La columna de serie '{col_serie}' no tiene nombres válidos.")
        for et in orden_etiquetas:
            mascara_et = etiquetas == et
            for col in cols_val:
                nombre = et if len(cols_val) == 1 else f"{et} · {col}"
                valores = _convertir_serie_numerica(df_valido.loc[mascara_et, col], tabla_norm.decimal)
                series[nombre] = pd.DataFrame({
                    "fecha": fechas_validas.loc[mascara_et].reset_index(drop=True),
                    "valor": valores.reset_index(drop=True),
                })
        bitacora.append(
            f"Formato largo detectado (columna '{col_serie}', {len(series)} series, fechas {formato_fecha})."
        )

    return series, bitacora


def cargar_tabla(
    contenido: bytes,
    columna_fecha: str | None = None,
    columnas_valor: list[str] | None = None,
    columna_serie: str | None = None,
    decimal: str | None = None,
) -> tuple[dict[str, pd.DataFrame], list[str]]:
    """Lee un CSV en bytes, detecta formato ancho/largo y devuelve (series, bitácora)."""
    tabla = leer_csv(contenido, decimal=decimal)
    series, bitacora_sep = separar_series(
        tabla,
        columna_fecha=columna_fecha,
        columnas_valor=columnas_valor,
        columna_serie=columna_serie,
    )
    return series, tabla.bitacora + bitacora_sep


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
    return None


def minimo_por_frecuencia(frecuencia: str) -> int:
    """Mínimo de períodos para correr al menos 1 ventana de backtest (≥12 entrenamiento + horizonte)."""
    horizonte = config.HORIZONTE_POR_FRECUENCIA.get(frecuencia, 4)
    return config.N_MINIMO_PARA_DIAGNOSTICO + horizonte


def limpiar_serie(
    df: pd.DataFrame,
    columna_fecha: str,
    columna_valor: str,
    relleno: str = "cero",
) -> SerieLimpia:
    """Convierte un DataFrame crudo en una serie regular lista para diagnosticar."""
    if relleno not in ("cero", "interpolar"):
        raise ValueError(f"Modo de relleno desconocido: {relleno!r}. Usa 'cero' o 'interpolar'.")

    bitacora: list[str] = []
    faltantes = {columna_fecha, columna_valor} - set(df.columns)
    if faltantes:
        raise SerieInvalidaError(
            f"No encuentro las columnas {sorted(faltantes)}. Columnas disponibles: {list(df.columns)}"
        )

    crudo = df[[columna_fecha, columna_valor]].copy()
    filas_entrada = len(crudo)

    if pd.api.types.is_datetime64_any_dtype(crudo[columna_fecha]):
        crudo[columna_fecha] = pd.to_datetime(crudo[columna_fecha], errors="coerce")
    else:
        fechas, _, bitacora_fechas = interpretar_fechas(crudo[columna_fecha])
        crudo[columna_fecha] = fechas
        bitacora.extend(bitacora_fechas)

    if pd.api.types.is_numeric_dtype(crudo[columna_valor]):
        crudo[columna_valor] = pd.to_numeric(crudo[columna_valor], errors="coerce")
    else:
        dec_col, bitacora_dec = _detectar_decimal_tabla(crudo[[columna_valor]], ",")
        bitacora.extend(bitacora_dec)
        crudo[columna_valor] = _convertir_serie_numerica(crudo[columna_valor], dec_col)

    fechas_invalidas = int(crudo[columna_fecha].isna().sum())
    if fechas_invalidas:
        bitacora.append(f"{fechas_invalidas} filas con fecha ilegible descartadas.")
    crudo = crudo.dropna(subset=[columna_fecha])

    duplicados = int(crudo.duplicated(subset=[columna_fecha]).sum())
    if duplicados:
        if relleno == "interpolar":
            bitacora.append(f"{duplicados} fechas repetidas: se promediaron (serie de precio, tasa o índice).")
        else:
            bitacora.append(f"{duplicados} fechas repetidas: se sumaron (se asume que son líneas del mismo período).")

    if relleno == "interpolar":
        serie = crudo.groupby(columna_fecha)[columna_valor].mean().sort_index()
    else:
        serie = crudo.groupby(columna_fecha)[columna_valor].sum(min_count=1).sort_index()

    # Quita períodos completamente vacíos; los huecos internos reaparecen con resample
    serie = serie.dropna()

    if len(serie) < 2:
        raise SerieInvalidaError(
            f"Solo hay {len(serie)} períodos válidos de {filas_entrada} filas. "
            f"El diagnóstico necesita al menos {config.N_MINIMO_PARA_DIAGNOSTICO} períodos "
            "(más el horizonte de backtest según frecuencia)."
        )

    frecuencia = _normalizar_frecuencia(pd.infer_freq(serie.index)) if len(serie) >= 3 else None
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
        bitacora.append(
            f"Fechas irregulares: se asumió frecuencia {frecuencia} por el salto mediano ({salto_mediano.days} días)."
        )

    horizonte = config.HORIZONTE_POR_FRECUENCIA.get(frecuencia, 4)
    minimo = minimo_por_frecuencia(frecuencia)

    if len(serie) < config.N_MINIMO_PARA_DIAGNOSTICO:
        raise SerieInvalidaError(
            f"Solo hay {len(serie)} períodos válidos de {filas_entrada} filas (frecuencia {frecuencia}). "
            f"El diagnóstico necesita al menos {minimo} períodos "
            f"({config.N_MINIMO_PARA_DIAGNOSTICO} de entrenamiento + {horizonte} de horizonte)."
        )

    regla_resample = {"D": "D", "W": "W-" + serie.index[0].day_name()[:3].upper(), "MS": "MS", "QS": "QS"}[frecuencia]
    if frecuencia in ("MS", "QS"):
        serie.index = serie.index.to_period(frecuencia[0]).to_timestamp()

    if frecuencia == "D":
        regular = serie.asfreq("D")
    elif relleno == "interpolar":
        regular = serie.resample(regla_resample).mean()
    else:
        regular = serie.resample(regla_resample).sum(min_count=1)

    if len(regular) < minimo:
        raise SerieInvalidaError(
            f"Solo hay {len(regular)} períodos (frecuencia {frecuencia}). "
            f"El diagnóstico necesita al menos {minimo} "
            f"({config.N_MINIMO_PARA_DIAGNOSTICO} de entrenamiento + {horizonte} de horizonte de backtest)."
        )

    huecos = int(regular.isna().sum())
    if huecos:
        if relleno == "interpolar":
            bitacora.append(
                f"{huecos} períodos sin dato dentro del rango. Se interpolaron linealmente "
                "(serie de precio, tasa o índice)."
            )
            regular = regular.interpolate(method="linear").bfill().ffill()
        else:
            bitacora.append(
                f"{huecos} períodos sin dato dentro del rango. Se rellenaron con 0 "
                "(supuesto de demanda: sin registro = sin venta). Si tu serie no es demanda, revisa este supuesto."
            )
            regular = regular.fillna(0.0)

    if (regular < 0).any():
        negativos = int((regular < 0).sum())
        bitacora.append(f"{negativos} valores negativos (¿devoluciones?). Se mantienen, pero Croston y log no aplican.")

    periodo = config.PERIODO_POR_FRECUENCIA.get(frecuencia, 1)
    return SerieLimpia(regular.astype(float), frecuencia, periodo, horizonte, bitacora)
