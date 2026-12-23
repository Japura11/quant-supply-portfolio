"""Calidad del dato: revisa la serie antes de modelar, mide sus rasgos y dice qué métodos del atlas se acomodan.

Tres pasos, en este orden:
1. revisiones: ¿el dato está completo y es creíble? (fechas, huecos, valores pegados, errores de digitación, saltos)
2. rasgos: ¿cómo se comporta? (tendencia, estación, inercia, volatilidad, colas)
3. métodos: cada regla compara los rasgos con lo que el método exige. No mira si el método "salió bien" antes:
   el acierto de estas reglas se mide aparte, contra el banco de pruebas (banco/calidad.py).
"""
from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from scipy import stats
from statsmodels.stats.diagnostic import acorr_ljungbox, het_arch
from statsmodels.tsa.stattools import adfuller

from . import config
from .estructura_temporal import descomponer_stl

TIPOS = {"flujo": "Cantidad (demanda, ventas, importaciones)", "precio": "Precio o cotización", "indice": "Índice", "tasa": "Tasa en %"}
OK, REVISAR, GRAVE = "ok", "revisar", "grave"
SI, CUIDADO, NO = "se acomoda", "con cuidado", "no va"
UNIDAD_TIEMPO = {"D": "días", "W": "semanas", "MS": "meses", "QS": "trimestres"}
OTROS_DATOS = {   # métodos que una sola serie numérica no puede alimentar
    "DS-01": "pide una intervención (precio, campaña) y variables de control, no una serie sola",
    "DS-03": "pide una red de nodos conectados (proveedores, rutas)",
    "DS-10": "pide textos, no números",
    "QNT-02": "pide el volumen negociado junto con el precio",
}
DE_PANEL = {"PHY-02": 3, "PHY-05": 3, "QNT-08": 2, "QNT-09": 3}   # series que piden a la vez


def _frecuencia(fechas: pd.DatetimeIndex) -> str:
    salto = float(np.median(np.diff(fechas.values).astype("timedelta64[D]").astype(float)))
    return "D" if salto <= 3 else "W" if salto <= 10 else "MS" if salto <= 45 else "QS"


def _calendario(fechas: pd.DatetimeIndex, frec: str) -> tuple[pd.DatetimeIndex, int, bool]:
    """Fechas que deberían existir, período estacional y si es un calendario de días hábiles."""
    ini, fin = fechas[0], fechas[-1]
    if frec == "D":
        habiles = bool((fechas.dayofweek < 5).all())
        return pd.date_range(ini, fin, freq="B" if habiles else "D"), 5 if habiles else 7, habiles
    if frec == "W":
        return pd.date_range(ini, fin, freq="7D"), 52, False
    return pd.date_range(ini, fin, freq=frec), {"MS": 12, "QS": 4}[frec], False


def _z_robusto(x: np.ndarray) -> np.ndarray:
    centro = np.median(x)
    escala = 1.4826 * np.median(np.abs(x - centro)) or float(np.std(x)) or 1.0
    return (x - centro) / escala


def _cambios(s: pd.Series, tipo: str) -> pd.Series:
    if tipo == "tasa" or (s <= 0).any():
        return s.diff().dropna()
    return (np.log(s).diff() * 100).dropna()


def _sin_calendario(r: pd.Series, frec: str) -> pd.Series:
    if frec not in ("MS", "QS"):
        return r
    clave = r.index.month if frec == "MS" else r.index.quarter
    return r - r.groupby(clave).transform("median")


def _cuantos(n: int, nombre: str) -> str:
    return f"{n} {nombre if n == 1 else nombre + ('es' if nombre[-1] in 'lr' else 's')}"


def _lista_fechas(indice: pd.DatetimeIndex, frec: str, maximo: int = 5) -> str:
    formato = "%Y-%m" if frec in ("MS", "QS") else "%d/%m/%Y"
    textos = [f"{f:{formato}}" for f in indice[:maximo]]
    return ", ".join(textos) + (f" y {len(indice) - maximo} más" if len(indice) > maximo else "")


def _revisar(crudo: pd.DataFrame, tipo: str, hoy: pd.Timestamp, filas_sin_fecha: int) -> tuple[list[dict], pd.Series, str, int]:
    rev: list[dict] = []

    def anota(nombre: str, estado: str, detalle: str, accion: str = "", fechas=()) -> None:
        rev.append(dict(nombre=nombre, estado=estado, detalle=detalle, accion=accion, fechas=[f"{f:%Y-%m-%d}" for f in fechas]))

    filas = len(crudo) + filas_sin_fecha
    fechas = pd.to_datetime(crudo["fecha"], errors="coerce")
    valores = pd.to_numeric(crudo["valor"], errors="coerce")
    sin_fecha, sin_valor = int(fechas.isna().sum()) + filas_sin_fecha, int((valores.isna() & fechas.notna()).sum())
    df = pd.DataFrame({"fecha": fechas, "valor": valores}).dropna()
    repetidas = int(df.duplicated("fecha").sum())
    grupos = df.groupby("fecha")["valor"]
    s = (grupos.sum() if tipo == "flujo" else grupos.mean()).sort_index()
    if len(s) < config.N_MINIMO_PARA_DIAGNOSTICO:
        anota("Cantidad de datos", GRAVE, f"Solo {len(s)} datos válidos de {filas} filas.", f"Junta al menos {config.N_MINIMO_PARA_DIAGNOSTICO}.")
        return rev, s, "", 1

    frec = _frecuencia(s.index)
    if frec in ("MS", "QS"):
        s.index = s.index.to_period(frec[0]).to_timestamp()
        s = s[~s.index.duplicated()]
    esperado, periodo, habiles = _calendario(s.index, frec)
    u, n = UNIDAD_TIEMPO[frec], len(s)

    anota("Cantidad de datos", GRAVE if n < 24 else REVISAR if n < 60 else OK, f"{n} {u}, de {s.index[0]:%d/%m/%Y} a {s.index[-1]:%d/%m/%Y}.",
          "" if n >= 60 else "Con menos de 60 datos solo sirven métodos simples; busca más historia.")
    malos = sin_fecha + sin_valor
    anota("Celdas ilegibles", OK if not malos else GRAVE if malos > 0.05 * filas else REVISAR,
          "Todas las fechas y valores se leen." if not malos else f"No se leen {_cuantos(sin_fecha, 'fecha')} y {_cuantos(sin_valor, 'valor')}, de {filas} filas.",
          "" if not malos else "Corrige esas filas en el archivo de origen.")
    anota("Fechas repetidas", REVISAR if repetidas else OK, f"{_cuantos(repetidas, 'fila')} con una fecha que ya estaba." if repetidas else "Cada fecha aparece una vez.",
          ("Se sumaron" if tipo == "flujo" else "Se promediaron") + ": confirma que es lo correcto." if repetidas else "")

    huecos = esperado.difference(s.index) if frec != "W" else pd.DatetimeIndex([])
    if frec == "W":
        saltos = int((np.diff(s.index.values) > np.timedelta64(10, "D")).sum())
        pct, cuantos, cuales = saltos / n, saltos, ""
    else:
        pct, cuantos, cuales = len(huecos) / len(esperado), len(huecos), _lista_fechas(huecos, frec, 3)
    feriados = habiles and pct <= 0.07   # Perú tiene unos 12 a 16 feriados por año: hasta 7% de los días hábiles
    anota("Huecos en el calendario", OK if not cuantos or feriados else GRAVE if pct > 0.20 else REVISAR,
          "No falta ningún período." if not cuantos else f"Faltan {cuantos} {'días hábiles' if habiles else u} ({pct:.1%})"
          + (", una cantidad normal de feriados." if feriados else f": {cuales}." if cuales else "."),
          "" if not cuantos or feriados else "Completa los huecos o di qué significan: sin venta no es lo mismo que sin registro.")

    igual = s.diff().eq(0) & s.ne(0)
    racha = int(igual.groupby((~igual).cumsum()).sum().max()) + 1 if igual.any() else 1
    anota("Valores pegados", REVISAR if racha >= max(4, 0.03 * n) else OK, f"{racha} {u} seguidos con el mismo valor exacto." if racha > 1 else "No hay valores copiados de un período a otro.",
          "Confirma que no se arrastró el último dato." if racha >= max(4, 0.03 * n) else "")

    negativos, ceros = int((s < 0).sum()), int((s == 0).sum())
    if tipo in ("precio", "indice"):
        anota("Ceros y negativos", GRAVE if negativos + ceros else OK, f"{ceros} ceros y {negativos} negativos: un {tipo} no debería tenerlos." if negativos + ceros else "Todos los valores son positivos.",
              "Bórralos o corrígelos antes de seguir." if negativos + ceros else "")
    else:
        raro = negativos > 0 and tipo == "flujo"
        anota("Ceros y negativos", REVISAR if raro or ceros > 0.3 * n else OK,
              f"{ceros} ceros y {negativos} negativos." if ceros + negativos else "Todos los valores son positivos.",
              "Los negativos suelen ser devoluciones: sepáralas." if raro else "Demanda intermitente: usa Croston o SBA." if ceros > 0.3 * n else "")

    # Error de digitación: un dato suelto que salta muy lejos y al siguiente período vuelve donde estaba
    r = _cambios(s, tipo)
    adj = _sin_calendario(r, frec)
    z = pd.Series(_z_robusto(adj.to_numpy()), index=adj.index)
    vuelve = (z.abs() > 8) & (z.shift(-1).abs() > 8) & (np.sign(z) != np.sign(z.shift(-1))) & ((z + z.shift(-1)).abs() < 3)
    sueltos = z.index[vuelve.fillna(False)]
    fuera = 0 < len(sueltos) <= max(3, 0.02 * n)   # si son más, ya no son errores sueltos: es parte de la serie (campañas)
    anota("Errores de digitación", REVISAR if len(sueltos) else OK,
          "Ningún dato salta y vuelve de inmediato." if not len(sueltos) else "Salta y vuelve al período siguiente: " + "; ".join(f"{_lista_fechas(pd.DatetimeIndex([f]), frec)} ({s[f]:,.2f})" for f in sueltos[:4]) + ".",
          "" if not len(sueltos) else ("Compáralo con la fuente: puede ser una promoción o un error." if tipo == "flujo" else "Compáralo con la fuente.")
          + (" Para medir los rasgos se dejó fuera." if fuera else ""), sueltos)
    if fuera:
        s = s.drop(sueltos)
        z = pd.Series(_z_robusto(_sin_calendario(_cambios(s, tipo), frec).to_numpy()), index=_cambios(s, tipo).index)

    extremos = z.index[z.abs() > 6]
    anota("Períodos extremos", REVISAR if len(extremos) else OK, f"{len(extremos)} cambio{'s' if len(extremos) > 1 else ''} fuera de lo común: {_lista_fechas(extremos, frec)}." if len(extremos) else "Ningún cambio se sale de lo común.",
          "Si hay una causa conocida (pandemia, huelga), márcala; no borres el dato." if len(extremos) else "", extremos)

    atraso = (hoy - s.index[-1]).days / {"D": 1, "W": 7, "MS": 30.4, "QS": 91.3}[frec]
    limite = {"D": 10, "W": 4, "MS": 4, "QS": 3}[frec]
    anota("Actualidad", REVISAR if atraso > limite else OK, f"El último dato es de {s.index[-1]:%d/%m/%Y}.",
          f"Tiene unos {atraso:.0f} {u} de atraso: actualízalo." if atraso > limite else "")
    return rev, s, frec, periodo


def _medir(s: pd.Series, tipo: str, frec: str, periodo: int) -> dict:
    n = len(s)
    y = s if tipo == "tasa" or (s <= 0).any() else np.log(s)
    r = _cambios(s, tipo)
    adj = _sin_calendario(r, frec)
    z = _z_robusto(adj.to_numpy())
    usa_stl = frec in ("MS", "QS", "W")
    # la estación se mide sobre el calendario completo: un mes que falta correría todos los que siguen
    completa = y.reindex(_calendario(s.index, frec)[0]).interpolate() if frec in ("MS", "QS") else y
    partes, fs, _ = descomponer_stl(completa, periodo) if usa_stl else (None, float("nan"), float("nan"))
    raros = adj.index[np.abs(z) > 6].year.unique()
    if partes is not None and len(raros):   # un año como 2020 infla el ruido y esconde la estación: la fuerza se mide sin él
        quedan = partes[~partes.index.year.isin(raros)]
        if len(quedan) >= 0.8 * n:
            fs = max(0.0, 1 - np.var(quedan["residuo"]) / np.var(quedan["estacional"] + quedan["residuo"]))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        p_adf = float(adfuller(y.to_numpy(), autolag="AIC")[1])
        p_arch = float(het_arch(adj.to_numpy() - adj.mean(), nlags=min(5, max(2, n // 20)))[1])
        p_lb = float(acorr_ljungbox(r.to_numpy(), lags=[min(10, len(r) // 5)])["lb_pvalue"].iloc[0])
    t = np.arange(n)
    recta = stats.linregress(t, y.to_numpy())
    mitad = len(adj) // 2
    a, b = adj.iloc[:mitad], adj.iloc[mitad:]
    sube1, sube2 = float((r.iloc[:mitad] > 0).mean()), float((r.iloc[mitad:] > 0).mean())
    p_sube = float(stats.fisher_exact([[int((r.iloc[:mitad] > 0).sum()), int((r.iloc[:mitad] <= 0).sum())],
                                       [int((r.iloc[mitad:] > 0).sum()), int((r.iloc[mitad:] <= 0).sum())]])[1])
    pasos = s.diff().abs().dropna()
    cuarto = len(pasos) // 4
    escala = float(pasos.iloc[-cuarto:].median() / (pasos.iloc[-2 * cuarto:-cuarto].median() or np.nan))
    return dict(
        n=n, frecuencia=frec, periodo=periodo, tipo=tipo, fuerza_estacional=float(fs),
        r2_recta=float(recta.rvalue ** 2), p_adf=p_adf, inercia=float(adj.autocorr(1)), banda=float(1.96 / np.sqrt(len(adj))),
        p_memoria=p_lb, p_arch=p_arch, curtosis=float(stats.kurtosis(adj, fisher=True)), atipicos=int((np.abs(z) > 3).sum()),
        extremos=int((np.abs(z) > 6).sum()), vol_mitades=float(b.std() / a.std()) if a.std() else float("nan"),
        paso_reciente=escala, sube_antes=sube1, sube_despues=sube2, p_sube=p_sube, positivos=bool((s > 0).all()),
    )


def _describir(m: dict) -> list[dict]:
    fs, u = m["fuerza_estacional"], UNIDAD_TIEMPO[m["frecuencia"]]
    filas = [
        ("Tendencia", f"una recta explica {m['r2_recta']:.0%}", "Marcada" if m["r2_recta"] > 0.7 else "Parcial" if m["r2_recta"] > 0.3 else "Débil"),
        ("Estación del año", "no se mide en esta frecuencia" if np.isnan(fs) else f"fuerza {fs:.2f} de 1",
         "Sin medir" if np.isnan(fs) else "Fuerte" if fs > 0.6 else "Media" if fs > 0.3 else "Débil"),
        ("Centro estable", f"ADF p = {m['p_adf']:.3f}", "Vuelve a su media" if m["p_adf"] < 0.05 else "Deriva, no tiene centro fijo"),
        ("Inercia de los cambios", f"correlación con el cambio anterior {m['inercia']:+.2f}",
         "Se compensan" if m["inercia"] < -m["banda"] else "Se arrastran" if m["inercia"] > m["banda"] else "No hay"),
        ("Volatilidad", f"ARCH p = {m['p_arch']:.3f}", "Viene en racimos" if m["p_arch"] < 0.05 else "Pareja"),
        ("Colas", f"curtosis en exceso {m['curtosis']:.1f}", "Muy pesadas" if m["curtosis"] > 5 else "Pesadas" if m["curtosis"] > 1 else "Normales"),
        ("Cambios atípicos", f"{m['atipicos']} de {m['n'] - 1} {u}", "Muchos" if m["atipicos"] > 0.05 * m["n"] else "Algunos" if m["atipicos"] else "Ninguno"),
    ]
    return [dict(nombre=a, medida=b, lectura=c) for a, b, c in filas]


def _metodos(m: dict, n_series: int) -> dict[str, tuple[str, str]]:
    """Una regla por método: lo que exige contra lo que tiene la serie."""
    n, frec, fs, tipo = m["n"], m["frecuencia"], m["fuerza_estacional"], m["tipo"]
    u = UNIDAD_TIEMPO[frec]
    estacional, inercia = fs > config.FUERZA_ESTACIONAL_DEBIL, m["inercia"]   # con fs = NaN la comparación da False
    racimos, memoria = m["p_arch"] < 0.05, m["p_memoria"] < 0.05
    v: dict[str, tuple[str, str]] = {k: (NO, t) for k, t in OTROS_DATOS.items()}

    def corto(minimo: int) -> tuple[str, str]:
        return NO, f"pide al menos {minimo} datos y hay {n}"

    v["DS-02"] = corto(24) if n < 24 else (CUIDADO, f"los cambios se arrastran ({inercia:+.2f}): puede confundir una subida lenta con un quiebre") if inercia > 0.3 else (SI, "los cambios no se arrastran: un quiebre se distingue bien")
    v["DS-04"] = corto(60) if n < 60 else (CUIDADO, f"los pasos recientes son {m['paso_reciente']:.1f} veces los previos: la banda puede quedar mal medida") if not 0.5 < m["paso_reciente"] < 1.8 else (SI, "el tamaño de los pasos es parecido a lo largo del tiempo")
    v["DS-05"] = corto(100) if n < 100 else (SI, f"hay patrón que aprender (memoria p = {m['p_memoria']:.3f})") if estacional or memoria else (NO, "los cambios no tienen patrón que aprender")
    v["DS-06"] = corto(60) if n < 60 else (NO, f"la estación es clara (fuerza {fs:.2f}): encoger los meses hacia el promedio borra señal") if fs > 0.6 else (SI, "los grupos de calendario se parecen entre sí: conviene acercarlos al promedio")
    v["DS-07"] = corto(30) if n < 30 else (SI, "hay rachas suficientes para medir cuánto duran")
    v["DS-08"] = (NO, "decide pedidos: pide una demanda, no un precio, índice o tasa") if tipo != "flujo" else corto(30) if n < 30 else (CUIDADO, "corre, pero con un solo producto una regla (s,S) suele bastar")
    v["DS-09"] = corto(100) if n < 100 else (SI, f"hay {m['atipicos']} cambios atípicos que buscar") if m["atipicos"] >= 0.015 * n else (CUIDADO, f"casi no hay atípicos ({m['atipicos']}): marcaría ruido común")
    v["FND-01"] = corto(30) if n < 30 else (CUIDADO, f"la frecuencia de subidas cambió de {m['sube_antes']:.0%} a {m['sube_despues']:.0%}") if m["p_sube"] < 0.05 else (SI, f"la frecuencia de subidas es estable ({m['sube_antes']:.0%} y {m['sube_despues']:.0%})")
    v["FND-02"] = corto(30) if n < 30 else (SI, f"los cambios se compensan ({inercia:+.2f}): hay ruido que limpiar") if inercia < -m["banda"] else (NO, f"los cambios no se compensan ({inercia:+.2f}): no hay ruido que limpiar")
    v["FND-03"] = corto(100) if n < 100 else (SI, "el período anterior dice algo del siguiente") if memoria or estacional else (NO, "el período anterior no dice nada del siguiente")
    v["FND-04"] = (SI, f"una recta explica {m['r2_recta']:.0%} de la serie") if m["r2_recta"] > 0.3 else (CUIDADO, f"una recta explica solo {m['r2_recta']:.0%}: sirve como referencia, no como modelo")
    v["FND-05"] = corto(100) if n < 100 else (NO, f"colas muy pesadas (curtosis {m['curtosis']:.1f}): el promedio tarda demasiado en volverse campana") if m["curtosis"] > 10 else (SI, "al sumar períodos la forma se acerca a una campana")
    v["PHY-01"] = (NO, "busca ciclos del año: pide datos mensuales o trimestrales") if frec not in ("MS", "QS") else (SI, f"hay un patrón que se repite (fuerza {fs:.2f})") if estacional else (NO, f"no hay patrón estable que se repita (fuerza {fs:.2f})")
    v["PHY-03"] = corto(30) if n < 30 else (SI, f"vuelve a su media (ADF p = {m['p_adf']:.3f})") if m["p_adf"] < 0.05 else (NO, f"no tiene un centro al que volver (ADF p = {m['p_adf']:.3f})")
    v["PHY-04"] = (NO, "modela la adopción de un producto nuevo que se satura") if tipo != "flujo" else (CUIDADO, "solo si es la venta de un producto nuevo, desde su lanzamiento")
    v["QNT-01"] = (NO, "sus señales son para precios de mercado") if tipo != "precio" else corto(100) if n < 100 else (SI, f"los cambios se arrastran ({inercia:+.2f}): hay impulso que seguir") if inercia > m["banda"] else (NO, f"los cambios no se arrastran ({inercia:+.2f}): no hay impulso que seguir")
    v["QNT-03"] = corto(30) if n < 30 else (CUIDADO, f"{m['extremos']} cambios extremos: el segundo régimen puede ser solo ese episodio") if 0 < m["extremos"] < 0.05 * n else (SI, "alterna entre calma y tensión") if racimos or m["curtosis"] > 1 else (NO, "la volatilidad es pareja: un solo régimen basta")
    v["QNT-04"] = corto(50) if n < 50 else (NO, f"la volatilidad es pareja (ARCH p = {m['p_arch']:.3f})") if not racimos else (CUIDADO, f"la volatilidad viene en racimos, pero {n} {u} es poco para medirla bien") if n < 100 else (SI, f"la volatilidad viene en racimos (ARCH p = {m['p_arch']:.3f})")
    v["QNT-05"] = (NO, "pide datos diarios") if frec != "D" else corto(500) if n < 500 else (SI, "hay volatilidad diaria con memoria") if racimos else (NO, "la volatilidad diaria no tiene memoria")
    v["QNT-06"] = corto(100) if n < 100 else (CUIDADO, f"colas muy pesadas (curtosis {m['curtosis']:.1f}): unos pocos datos mandan en la medida") if m["curtosis"] > 10 else (SI, "historia suficiente y sin extremos que dominen")
    v["QNT-07"] = corto(250) if n < 250 else (SI, f"colas pesadas (curtosis {m['curtosis']:.1f}) y datos suficientes") if m["curtosis"] > 1 else (CUIDADO, "las colas son normales: la campana ya alcanza")
    v["QNT-10"] = corto(60) if n < 60 else (SI, "hay estación o memoria que un pronóstico puede usar") if estacional or memoria else (NO, "se mueve sin patrón: repetir el último dato es difícil de superar")
    for k, minimo in DE_PANEL.items():
        v[k] = (CUIDADO, f"compara series: tienes {n_series}, prueba con todas a la vez") if n_series >= minimo else (NO, f"compara series entre sí: pide al menos {minimo} y hay {n_series}")
    return dict(sorted(v.items()))


def analizar_calidad(datos: pd.DataFrame, tipo: str = "flujo", n_series: int = 1, hoy: pd.Timestamp | None = None,
                     filas_sin_fecha: int = 0) -> dict:
    """datos: columnas `fecha` y `valor`, tal como salen del archivo; filas_sin_fecha: las que la lectura ya descartó. Devuelve revisiones, rasgos y métodos en tipos simples."""
    if tipo not in TIPOS:
        raise ValueError(f"Tipo desconocido: {tipo!r}. Usa uno de {list(TIPOS)}.")
    hoy = pd.Timestamp(hoy) if hoy is not None else pd.Timestamp.now().normalize()
    revisiones, serie, frec, periodo = _revisar(datos, tipo, hoy, filas_sin_fecha)
    graves, dudas = (sum(r["estado"] == e for r in revisiones) for e in (GRAVE, REVISAR))
    puntos = f"{dudas} punto{'s' if dudas != 1 else ''} por revisar"
    veredicto = (f"No la uses todavía: {graves} problema{'s' if graves != 1 else ''} grave{'s' if graves != 1 else ''}." if graves
                 else f"Se puede usar, con {puntos}." if dudas else "Lista para modelar.")
    informe = dict(veredicto=veredicto, estado=GRAVE if graves else REVISAR if dudas else OK, revisiones=revisiones, rasgos=[], metodos=[], medidas={})
    if len(serie) < 24 or serie.nunique() < 5:
        return informe
    medidas = _medir(serie, tipo, frec, periodo)
    informe["medidas"] = {k: (None if isinstance(x, float) and not np.isfinite(x) else x) for k, x in medidas.items()}
    informe["rasgos"] = _describir(medidas)
    informe["metodos"] = [dict(id=k, veredicto=a, razon=b) for k, (a, b) in _metodos(medidas, n_series).items()]
    return informe
