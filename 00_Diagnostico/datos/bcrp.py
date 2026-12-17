"""Conector en vivo para la API pública del BCRP con caché local y respaldo congelado.

Hechos verificados contra la API:
- URL: https://estadisticas.bcrp.gob.pe/estadisticas/series/api/{codigo}/json/{inicio}/{fin}
- Periodos de consulta: mensual `YYYY-M` (ej. 2018-1), diario `YYYY-M-D` (ej. 2018-1-1).
- Nombres de periodo en respuesta: mensual `Ene.2018` / `Jan.2018`, diario `01.Ene.18` / `01.Jan.18`.
  Existen tanto `Set` como `Sep`. Valor faltante: `n.d.`.
- La API puede responder HTML si se consulta muy seguido: esperar 2 s entre series y reintentar
  con esperas crecientes (2, 5, 10 s).
"""
from __future__ import annotations

import calendar
import json
import math
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

import pandas as pd
import yaml

CARPETA_DATOS = Path(__file__).resolve().parent
RUTA_CATALOGO = CARPETA_DATOS / "catalogo.yaml"
CARPETA_CACHE = CARPETA_DATOS / "cache"

URL_API_BCRP = "https://estadisticas.bcrp.gob.pe/estadisticas/series/api/{codigo}/json/{inicio}/{fin}"
ESPERAS_REINTENTO = (2, 5, 10)
PAUSA_ENTRE_SERIES = 2.0
TTL_CACHE_HORAS = 24
TIMEOUT_HTTP = 30

MESES = {
    # Español
    "Ene": 1, "Feb": 2, "Mar": 3, "Abr": 4, "May": 5, "Jun": 6,
    "Jul": 7, "Ago": 8, "Set": 9, "Sep": 9, "Oct": 10, "Nov": 11, "Dic": 12,
    # Inglés (respuestas con sufijo /ing)
    "Jan": 1, "Apr": 4, "Aug": 8, "Dec": 12,
}


class ErrorBCRP(Exception):
    """Error al consultar, parsear o resolver una serie del BCRP."""


class _ErrorTransitorio(ErrorBCRP):
    """Error temporal de red o protección HTML del BCRP susceptible de reintento."""


def cargar_catalogo(ruta: Path = RUTA_CATALOGO) -> list[dict]:
    """Carga y devuelve la lista de series definidas en catalogo.yaml."""
    if not ruta.is_file():
        raise ErrorBCRP(f"No encuentro el catálogo BCRP en {ruta}")
    with ruta.open("r", encoding="utf-8") as archivo:
        contenido = yaml.safe_load(archivo)
    if not isinstance(contenido, dict) or not isinstance(contenido.get("series"), list):
        raise ErrorBCRP(f"Formato inválido en {ruta}: se esperaba una clave 'series' con lista")
    return contenido["series"]


def buscar_en_catalogo(id_o_codigo: str, ruta: Path = RUTA_CATALOGO) -> dict | None:
    """Busca una serie por `id` o por `codigo` BCRP."""
    clave = id_o_codigo.strip()
    clave_may = clave.upper()
    for serie in cargar_catalogo(ruta):
        if serie.get("id") == clave or str(serie.get("codigo", "")).upper() == clave_may:
            return serie
    return None


def _parsear_anio(anio_txt: str) -> int:
    try:
        anio = int(anio_txt)
    except ValueError as exc:
        raise ErrorBCRP(f"Año inválido en periodo BCRP: {anio_txt!r}") from exc
    if len(anio_txt) == 2:
        return 2000 + anio if anio <= 68 else 1900 + anio
    if len(anio_txt) == 4:
        return anio
    raise ErrorBCRP(f"Año con formato no soportado en periodo BCRP: {anio_txt!r}")


def parsear_periodo(nombre: str) -> pd.Timestamp:
    """Convierte un periodo BCRP mensual (`Ene.2018`, `Jan.2018`) o diario (`01.Ene.18`, `01.Jan.18`)."""
    if not isinstance(nombre, str) or not nombre.strip():
        raise ErrorBCRP(f"Nombre de periodo BCRP vacío o inválido: {nombre!r}")

    partes = [p.strip() for p in nombre.strip().split(".")]
    if len(partes) == 2:
        dia = 1
        mes_txt, anio_txt = partes
    elif len(partes) == 3:
        dia_txt, mes_txt, anio_txt = partes
        try:
            dia = int(dia_txt)
        except ValueError as exc:
            raise ErrorBCRP(f"Día inválido en periodo BCRP: {nombre!r}") from exc
    else:
        raise ErrorBCRP(f"Formato de periodo BCRP no reconocido: {nombre!r}")

    mes = MESES.get(mes_txt.capitalize())
    if mes is None:
        raise ErrorBCRP(f"Mes no reconocido en periodo BCRP: {nombre!r}")

    anio = _parsear_anio(anio_txt)
    try:
        return pd.Timestamp(anio, mes, dia)
    except ValueError as exc:
        raise ErrorBCRP(f"Fecha fuera de rango en periodo BCRP: {nombre!r}") from exc


def parsear_respuesta(payload: dict) -> pd.DataFrame:
    """Parsea el JSON devuelto por la API del BCRP a un DataFrame [fecha, valor] limpio y ordenado."""
    if not isinstance(payload, dict) or "periods" not in payload:
        raise ErrorBCRP("La respuesta del BCRP no trae el campo 'periods' (¿cambió el formato de la API?).")

    periodos = payload["periods"]
    if not isinstance(periodos, list):
        raise ErrorBCRP("El campo 'periods' del BCRP no es una lista.")

    filas: list[tuple[pd.Timestamp, float]] = []
    for periodo in periodos:
        if not isinstance(periodo, dict) or "name" not in periodo or "values" not in periodo:
            raise ErrorBCRP(f"Periodo con estructura inesperada en respuesta del BCRP: {periodo!r}")
        valores = periodo["values"]
        if not isinstance(valores, list) or not valores:
            continue
        valor_txt = valores[0]
        if valor_txt is None or str(valor_txt).strip().lower() in ("n.d.", "", "nan", "null"):
            continue
        try:
            valor = float(valor_txt)
        except (TypeError, ValueError) as exc:
            raise ErrorBCRP(f"Valor numérico inválido en periodo {periodo['name']!r}: {valor_txt!r}") from exc
        if not math.isfinite(valor):
            continue
        filas.append((parsear_periodo(periodo["name"]), valor))

    if not filas:
        raise ErrorBCRP("La respuesta del BCRP no contiene observaciones válidas (todas faltantes o vacías).")

    serie = pd.DataFrame(filas, columns=["fecha", "valor"])
    serie["fecha"] = pd.to_datetime(serie["fecha"])
    serie["valor"] = serie["valor"].astype(float)
    serie = serie.dropna(subset=["fecha", "valor"]).sort_values("fecha").reset_index(drop=True)
    return serie


def _es_serie_diaria(codigo: str, desde: str) -> bool:
    return codigo.strip().upper().endswith("D") or desde.strip().count("-") == 2


def _formatear_fecha_api(
    periodo: str | None,
    es_diaria: bool,
    *,
    es_fin: bool = False,
    hoy: date | None = None,
) -> str:
    if periodo is None:
        ref = hoy or date.today()
        return f"{ref.year}-{ref.month}-{ref.day}" if es_diaria else f"{ref.year}-{ref.month}"

    partes = [p.strip() for p in periodo.strip().split("-")]
    if len(partes) not in (2, 3):
        raise ErrorBCRP(f"Periodo de consulta inválido ({periodo!r}): usa YYYY-M o YYYY-M-D.")
    try:
        nums = [int(p) for p in partes]
    except ValueError as exc:
        raise ErrorBCRP(f"Periodo de consulta no numérico ({periodo!r}): usa YYYY-M o YYYY-M-D.") from exc

    anio, mes = nums[0], nums[1]
    if not (1 <= mes <= 12):
        raise ErrorBCRP(f"Mes fuera de rango en periodo de consulta: {periodo!r}")

    if es_diaria:
        ultimo_dia = calendar.monthrange(anio, mes)[1]
        dia = nums[2] if len(nums) == 3 else (ultimo_dia if es_fin else 1)
        if not (1 <= dia <= ultimo_dia):
            raise ErrorBCRP(f"Día fuera de rango en periodo de consulta: {periodo!r}")
        return f"{anio}-{mes}-{dia}"

    return f"{anio}-{mes}"


def _descargar_texto(url: str, timeout: int = TIMEOUT_HTTP) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as respuesta:
        crudo = respuesta.read()
    try:
        return crudo.decode("utf-8")
    except UnicodeDecodeError:
        return crudo.decode("latin-1")


def descargar_bcrp(
    codigo: str,
    desde: str,
    hasta: str | None = None,
    *,
    descargar_fn: Callable[[str], str] | None = None,
    esperar_fn: Callable[[float], None] | None = None,
    esperas: tuple[float, ...] = ESPERAS_REINTENTO,
) -> pd.DataFrame:
    """Descarga una serie del BCRP como DataFrame [fecha, valor] ordenado y sin nulos.

    Reintenta con espera creciente (2, 5, 10 s) si la red falla o si la API responde HTML.
    """
    codigo_limpio = codigo.strip().upper()
    if not codigo_limpio:
        raise ErrorBCRP("El código de serie BCRP no puede estar vacío.")

    diaria = _es_serie_diaria(codigo_limpio, desde)
    inicio_api = _formatear_fecha_api(desde, diaria, es_fin=False)
    fin_api = _formatear_fecha_api(hasta, diaria, es_fin=True)
    url = URL_API_BCRP.format(codigo=codigo_limpio, inicio=inicio_api, fin=fin_api)

    obtener_texto = descargar_fn or _descargar_texto
    esperar = esperar_fn or time.sleep
    intentos_totales = len(esperas) + 1

    for intento in range(intentos_totales):
        try:
            texto = obtener_texto(url)
            if texto.lstrip().startswith("<"):
                raise _ErrorTransitorio(
                    f"{codigo_limpio}: la API del BCRP devolvió HTML en vez de JSON "
                    "(protección por consultas seguidas)."
                )
            try:
                payload = json.loads(texto)
            except json.JSONDecodeError as exc:
                raise _ErrorTransitorio(
                    f"{codigo_limpio}: la API del BCRP devolvió un JSON inválido ({exc})."
                ) from exc
        except (urllib.error.URLError, TimeoutError, OSError, _ErrorTransitorio) as exc:
            if intento < len(esperas):
                esperar(esperas[intento])
                continue
            raise ErrorBCRP(
                f"{codigo_limpio}: no se pudo descargar del BCRP tras {intentos_totales} intentos: {exc}"
            ) from exc

        try:
            return parsear_respuesta(payload)
        except ErrorBCRP as exc:
            raise ErrorBCRP(f"{codigo_limpio}: {exc}") from exc

    raise ErrorBCRP(f"{codigo_limpio}: error inesperado al descargar del BCRP.")


def _leer_csv_serie(ruta: Path) -> pd.DataFrame:
    df = pd.read_csv(ruta)
    if "fecha" not in df.columns or "valor" not in df.columns:
        raise ErrorBCRP(f"El archivo {ruta.name} no tiene columnas 'fecha' y 'valor'.")
    df = df[["fecha", "valor"]].copy()
    df["fecha"] = pd.to_datetime(df["fecha"], errors="coerce")
    df["valor"] = pd.to_numeric(df["valor"], errors="coerce")
    df = df.dropna(subset=["fecha", "valor"]).sort_values("fecha").reset_index(drop=True)
    if df.empty:
        raise ErrorBCRP(f"El archivo {ruta.name} no contiene observaciones válidas.")
    return df


def _normalizar_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _leer_cache(ruta_csv: Path) -> tuple[pd.DataFrame, datetime, str | None] | None:
    if not ruta_csv.is_file():
        return None
    try:
        df = _leer_csv_serie(ruta_csv)
    except (OSError, ValueError, ErrorBCRP):
        return None

    ruta_meta = ruta_csv.with_suffix(".meta.json")
    descargado: datetime | None = None
    desde_cache: str | None = None
    if ruta_meta.is_file():
        try:
            meta = json.loads(ruta_meta.read_text(encoding="utf-8"))
            if isinstance(meta, dict) and meta.get("descargado"):
                descargado = _normalizar_utc(datetime.fromisoformat(meta["descargado"]))
                desde_cache = meta.get("desde")
        except (OSError, ValueError, TypeError):
            descargado = None

    if descargado is None:
        descargado = datetime.fromtimestamp(ruta_csv.stat().st_mtime, tz=timezone.utc)

    return df, descargado, desde_cache


def _guardar_cache(ruta_csv: Path, df: pd.DataFrame, descargado: datetime, desde: str) -> None:
    ruta_csv.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(ruta_csv, index=False)
    meta = {
        "descargado": _normalizar_utc(descargado).isoformat(timespec="seconds"),
        "desde": desde,
    }
    ruta_csv.with_suffix(".meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def _construir_info(
    origen: str,
    descargado: str | None,
    df: pd.DataFrame,
    codigo: str,
    etiqueta: str,
    unidad: str,
    aviso: str | None,
) -> dict:
    ultimo = pd.Timestamp(df["fecha"].max()).date().isoformat()
    return {
        "origen": origen,
        "descargado": descargado,
        "ultimo_dato": ultimo,
        "codigo": codigo,
        "etiqueta": etiqueta,
        "unidad": unidad,
        "aviso": aviso,
    }


def obtener_serie(
    id_o_codigo: str,
    desde: str = "2010-1",
    forzar: bool = False,
    *,
    carpeta_datos: Path = CARPETA_DATOS,
    carpeta_cache: Path = CARPETA_CACHE,
    descargar_fn: Callable[[str], str] | None = None,
    esperar_fn: Callable[[float], None] | None = None,
    ahora_fn: Callable[[], datetime] | None = None,
) -> tuple[pd.DataFrame, dict]:
    """Obtiene una serie BCRP usando caché de 24 h, descarga en vivo y respaldo local.

    Orden de resolución:
    1. Caché local en `datos/cache/{codigo}.csv` si tiene menos de 24 h y `forzar=False`.
    2. Descarga en vivo desde la API del BCRP (y actualiza el caché).
    3. Si la red falla: caché local previo (aunque vencido) o CSV congelado en `datos/`.
    Nunca simula datos: si no hay red ni respaldo local, lanza `ErrorBCRP`.
    """
    ruta_catalogo = carpeta_datos / "catalogo.yaml"
    if not ruta_catalogo.is_file():
        ruta_catalogo = RUTA_CATALOGO

    entrada = buscar_en_catalogo(id_o_codigo, ruta=ruta_catalogo)
    if entrada is not None:
        codigo = str(entrada["codigo"]).upper()
        etiqueta = str(entrada["etiqueta"])
        unidad = str(entrada["unidad"])
        archivo_congelado = entrada.get("archivo")
    else:
        codigo = id_o_codigo.strip().upper()
        if not codigo:
            raise ErrorBCRP("Debes indicar un id del catálogo o un código BCRP válido.")
        etiqueta = codigo
        unidad = ""
        archivo_congelado = None

    ahora = _normalizar_utc((ahora_fn or (lambda: datetime.now(timezone.utc)))())
    ruta_cache = carpeta_cache / f"{codigo}.csv"
    cache = _leer_cache(ruta_cache)

    if not forzar and cache is not None:
        df_cache, descargado_dt, desde_cache = cache
        edad = ahora - descargado_dt
        mismo_inicio = desde_cache is None or desde_cache == desde
        if edad < timedelta(hours=TTL_CACHE_HORAS) and mismo_inicio:
            info = _construir_info(
                origen="cache",
                descargado=descargado_dt.isoformat(timespec="seconds"),
                df=df_cache,
                codigo=codigo,
                etiqueta=etiqueta,
                unidad=unidad,
                aviso=None,
            )
            return df_cache, info

    try:
        df_vivo = descargar_bcrp(
            codigo,
            desde=desde,
            hasta=None,
            descargar_fn=descargar_fn,
            esperar_fn=esperar_fn,
        )
        _guardar_cache(ruta_cache, df_vivo, ahora, desde)
        info = _construir_info(
            origen="vivo",
            descargado=ahora.isoformat(timespec="seconds"),
            df=df_vivo,
            codigo=codigo,
            etiqueta=etiqueta,
            unidad=unidad,
            aviso=None,
        )
        return df_vivo, info
    except ErrorBCRP as exc:
        if cache is not None:
            df_cache, descargado_dt, _ = cache
            aviso = (
                f"Sin conexión al BCRP ({exc}). "
                f"Se usa caché local del {descargado_dt.date().isoformat()}."
            )
            info = _construir_info(
                origen="cache",
                descargado=descargado_dt.isoformat(timespec="seconds"),
                df=df_cache,
                codigo=codigo,
                etiqueta=etiqueta,
                unidad=unidad,
                aviso=aviso,
            )
            return df_cache, info

        if archivo_congelado:
            ruta_congelado = carpeta_datos / archivo_congelado
            if ruta_congelado.is_file():
                df_congelado = _leer_csv_serie(ruta_congelado)
                aviso = (
                    f"Sin conexión al BCRP ({exc}). "
                    f"Se usa CSV congelado ({archivo_congelado})."
                )
                info = _construir_info(
                    origen="congelado",
                    descargado=None,
                    df=df_congelado,
                    codigo=codigo,
                    etiqueta=etiqueta,
                    unidad=unidad,
                    aviso=aviso,
                )
                return df_congelado, info

        raise ErrorBCRP(
            f"{codigo}: falló la descarga en vivo y no existe caché ni CSV congelado ({exc})."
        ) from exc
