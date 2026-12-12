"""Módulos A (profiling), C (distribución), F (outliers) y G (Syntetos-Boylan) de la spec v5.

Todos miran la serie "como bolsa de números": no les importa el orden temporal.
El orden temporal lo miran B y D en estructura_temporal.py.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

from . import config
from .resultado import Prueba, ResultadoModulo


def modulo_a_profiling(valores: pd.Series, periodo: int) -> ResultadoModulo:
    n = len(valores)
    media, mediana = float(valores.mean()), float(valores.median())
    desviacion = float(valores.std(ddof=1))
    cv = desviacion / media if media > 0 else np.inf
    pct_ceros = float((valores == 0).mean())
    asimetria = float(stats.skew(valores, bias=False))
    curtosis_pearson = float(stats.kurtosis(valores, fisher=False, bias=False))  # Normal = 3
    percentiles = {f"p{q}": float(np.percentile(valores, q)) for q in (5, 50, 75, 90, 95, 99)}
    ciclos = n / periodo if periodo > 1 else np.inf

    if n < config.N_HISTORIA_CORTA:
        veredicto = f"Historia corta (n={n}): solo modelos parsimoniosos. No forzar ARIMA."
    elif pct_ceros > config.PCT_CEROS_INTERMITENTE:
        veredicto = f"{pct_ceros:.0%} de períodos en cero: demanda intermitente. ARIMA y la Normal van a fallar; saltar a Syntetos-Boylan (módulo G)."
    elif cv < config.CV_ESTABLE:
        veredicto = f"CV {cv:.2f}: serie estable (clase X). Modelos simples deberían bastar."
    elif cv <= config.CV_VOLATIL:
        veredicto = f"CV {cv:.2f}: variabilidad moderada (clase Y)."
    else:
        veredicto = f"CV {cv:.2f}: muy variable (clase Z). Modelos robustos y más stock de seguridad."

    return ResultadoModulo(
        letra="A", titulo="Profiling inicial",
        pregunta="¿Cuántos datos tengo, cómo se ven y hay suficiente historia?",
        metricas=dict(n=n, media=media, mediana=mediana, desviacion=desviacion, cv=cv,
                      pct_ceros=pct_ceros, asimetria=asimetria, curtosis=curtosis_pearson,
                      ciclos_completos=ciclos, **percentiles),
        veredicto=veredicto,
    )


def _mejor_distribucion_por_aic(valores_positivos: np.ndarray) -> tuple[str, dict[str, float]]:
    """Ajusta Normal, Log-normal y Gamma; devuelve la de menor AIC y la tabla de AIC."""
    candidatas = {"Normal": stats.norm, "Log-normal": stats.lognorm, "Gamma": stats.gamma}
    tabla_aic: dict[str, float] = {}
    for nombre, distribucion in candidatas.items():
        try:
            parametros = distribucion.fit(valores_positivos) if nombre == "Normal" else distribucion.fit(valores_positivos, floc=0)
            log_verosimilitud = float(np.sum(distribucion.logpdf(valores_positivos, *parametros)))
            parametros_libres = len(parametros) - (0 if nombre == "Normal" else 1)
            tabla_aic[nombre] = 2 * parametros_libres - 2 * log_verosimilitud
        except (ValueError, RuntimeError, FloatingPointError):
            continue
    ganadora = min(tabla_aic, key=tabla_aic.get) if tabla_aic else "Normal"
    return ganadora, tabla_aic


def cola_gpd(datos: np.ndarray, cuantil_umbral: float = 0.90, nivel: float = 0.99) -> dict | None:
    """Picos sobre umbral (Pickands 1975): ajusta una Pareto generalizada a los excesos sobre el p90.

    Devuelve ξ (forma de la cola), β (escala), el umbral u y el cuantil al `nivel` por la fórmula POT:
    q = u + β/ξ·[((1-nivel)/(k/n))^(-ξ) - 1]. Con menos de 15 excesos no hay cola que ajustar.
    """
    umbral = float(np.quantile(datos, cuantil_umbral))
    excesos = datos[datos > umbral] - umbral
    if len(excesos) < 15:
        return None
    xi, _, beta = stats.genpareto.fit(excesos, floc=0)
    proporcion = len(excesos) / len(datos)
    if abs(xi) < 1e-6:
        cuantil = umbral + beta * np.log(proporcion / (1 - nivel))
    else:
        cuantil = umbral + beta / xi * (((1 - nivel) / proporcion) ** (-xi) - 1)
    return dict(xi=float(xi), beta=float(beta), umbral=umbral, n_excesos=int(len(excesos)),
                proporcion=float(proporcion), nivel=nivel, cuantil=float(cuantil),
                cuantil_normal=float(np.mean(datos) + stats.norm.ppf(nivel) * np.std(datos, ddof=1)),
                excesos=np.sort(excesos))


def modulo_c_distribucion(valores: pd.Series, metricas_a: dict) -> ResultadoModulo:
    datos = valores.to_numpy()
    pruebas: list[Prueba] = []

    muestra_shapiro = datos if len(datos) <= 5000 else np.random.default_rng(0).choice(datos, 5000, replace=False)
    w, p_shapiro = stats.shapiro(muestra_shapiro)
    pruebas.append(Prueba("Shapiro-Wilk", float(w), float(p_shapiro),
                          "Rechaza normalidad" if p_shapiro < config.ALFA else "No rechaza normalidad", "shapiro"))

    anderson = stats.anderson(datos, dist="norm")
    critico_5 = float(anderson.critical_values[list(anderson.significance_level).index(5.0)])
    pruebas.append(Prueba("Anderson-Darling", float(anderson.statistic), None,
                          f"{'Rechaza' if anderson.statistic > critico_5 else 'No rechaza'} normalidad (crítico 5% = {critico_5:.2f})",
                          "anderson"))

    jb, p_jb = stats.jarque_bera(datos)
    pruebas.append(Prueba("Jarque-Bera", float(jb), float(p_jb),
                          "Asimetría o colas significativas" if p_jb < config.ALFA else "Asimetría y colas compatibles con Normal",
                          "jarque_bera"))

    positivos = datos[datos > 0]
    distribucion_ganadora, tabla_aic = _mejor_distribucion_por_aic(positivos) if len(positivos) >= 10 else ("Normal", {})

    normal_aceptada = p_shapiro >= config.ALFA and anderson.statistic <= critico_5
    curtosis, asimetria, cv = metricas_a["curtosis"], metricas_a["asimetria"], metricas_a["cv"]

    # Traducción a stock de seguridad (por período, sin lead time): z·σ vs percentil empírico
    nivel = config.NIVEL_SERVICIO_DEFAULT
    z = float(stats.norm.ppf(nivel))
    ss_normal = z * metricas_a["desviacion"]
    ss_empirico = float(np.percentile(datos, nivel * 100) - np.median(datos))
    # Spec v5 C: SS cuantílico = Q90 − Q50 (sin suponer forma) y SS de cola por GPD cuando la curtosis > 5
    ss_cuantil_90 = float(np.percentile(datos, 90) - np.median(datos))
    gpd = cola_gpd(datos)

    if metricas_a["pct_ceros"] > config.PCT_CEROS_INTERMITENTE:
        veredicto = "Demanda intermitente: el stock de seguridad se calcula con la familia Croston/TSB, no con z·σ."
    elif normal_aceptada and cv < config.CV_ESTABLE:
        veredicto = "La Normal es defendible: SS = z·σ·√L es válido."
    elif curtosis > config.KURTOSIS_EVT:
        veredicto = f"Curtosis {curtosis:.1f} > 5: colas extremas. Para SS al 99% hace falta EVT (ver módulo 07)."
    elif asimetria > config.SKEW_COLA_DERECHA and distribucion_ganadora == "Log-normal":
        veredicto = "Cola derecha y gana la Log-normal: modelar log(y) y sacar el SS de su percentil."
    elif distribucion_ganadora == "Normal":
        veredicto = ("Los tests rechazan la Normal, pero ni Log-normal ni Gamma ajustan mejor: "
                     "la forma no es de manual. Usar percentiles empíricos para el SS.")
    else:
        veredicto = f"No es Normal; la mejor candidata es {distribucion_ganadora}. Usar percentiles empíricos para el SS."

    return ResultadoModulo(
        letra="C", titulo="Distribución y colas",
        pregunta="¿La demanda se comporta como una campana? Define cómo calcular el stock de seguridad.",
        metricas=dict(distribucion_ganadora=distribucion_ganadora, tabla_aic=tabla_aic,
                      normal_aceptada=normal_aceptada, ss_normal=ss_normal, ss_empirico=ss_empirico,
                      nivel_servicio=nivel, z=z, desviacion=float(metricas_a["desviacion"]),
                      shapiro_w=float(w), anderson_a2=float(anderson.statistic), anderson_critico_5=critico_5,
                      jb=float(jb), asimetria=float(asimetria), curtosis=float(curtosis),
                      ss_cuantil_90=ss_cuantil_90, gpd=gpd),
        pruebas=pruebas, veredicto=veredicto,
    )


def modulo_f_outliers(valores: pd.Series) -> ResultadoModulo:
    datos = valores.to_numpy()
    mediana = np.median(datos)
    mad = float(stats.median_abs_deviation(datos))
    z_modificado = 0.6745 * (datos - mediana) / mad if mad > 0 else np.zeros_like(datos)
    mascara_mad = np.abs(z_modificado) > config.Z_MODIFICADO_OUTLIER

    q1, q3 = np.percentile(datos, [25, 75])
    iqr = q3 - q1
    limite_inferior, limite_superior = q1 - config.IQR_FACTOR_EXTREMO * iqr, q3 + config.IQR_FACTOR_EXTREMO * iqr
    mascara_iqr = (datos < limite_inferior) | (datos > limite_superior)

    fechas_outlier = valores.index[mascara_mad | mascara_iqr]
    n_outliers = len(fechas_outlier)
    if mad == 0:
        veredicto = "MAD = 0 (más de la mitad de los valores son iguales, típico con muchos ceros): el z-score robusto no aplica; se usa solo IQR."
    elif n_outliers == 0:
        veredicto = "Sin outliers extremos. No hay nada que limpiar antes de modelar."
    else:
        veredicto = (f"{n_outliers} puntos extremos. Antes de modelar, clasifícalos: error de dato → imputar; "
                     "evento conocido (promo, quiebre) → mantener + dummy; desconocido → preguntar a comercial.")

    return ResultadoModulo(
        letra="F", titulo="Outliers",
        pregunta="¿Hay puntos extremos que sesguen el modelo y el stock de seguridad?",
        metricas=dict(n_outliers=n_outliers, fechas_outlier=list(fechas_outlier),
                      z_modificado=pd.Series(z_modificado, index=valores.index),
                      limite_superior_iqr=float(limite_superior), limite_inferior_iqr=float(limite_inferior)),
        veredicto=veredicto,
    )


def modulo_g_syntetos_boylan(valores: pd.Series) -> ResultadoModulo:
    datos = valores.to_numpy()
    posiciones_con_demanda = np.flatnonzero(datos > 0)
    if len(posiciones_con_demanda) < 2:
        return ResultadoModulo("G", "Tipo de demanda (Syntetos-Boylan)", "¿Qué familia de modelo le toca a esta serie?",
                               metricas=dict(cuadrante="Sin demanda suficiente", adi=np.inf, cv2=np.nan),
                               veredicto="Menos de 2 períodos con demanda: no hay patrón que modelar.")

    adi = float(len(datos) / len(posiciones_con_demanda))  # períodos por cada período con demanda
    tamanos = datos[posiciones_con_demanda]
    cv2 = float((tamanos.std(ddof=1) / tamanos.mean()) ** 2) if len(tamanos) > 1 else 0.0

    intermitente, erratica = adi > config.ADI_CORTE, cv2 > config.CV2_CORTE
    cuadrante = {(False, False): "Smooth", (False, True): "Erratic",
                 (True, False): "Intermittent", (True, True): "Lumpy"}[(intermitente, erratica)]
    familia = {"Smooth": "ETS / ARIMA", "Erratic": "modelos robustos y más SS",
               "Intermittent": "Croston / SBA", "Lumpy": "TSB / IMAPA; evaluar si conviene tener stock"}[cuadrante]

    return ResultadoModulo(
        letra="G", titulo="Tipo de demanda (Syntetos-Boylan)",
        pregunta="¿Qué familia de modelo le toca a esta serie?",
        metricas=dict(adi=adi, cv2=cv2, cuadrante=cuadrante, familia=familia),
        veredicto=f"Cuadrante {cuadrante} (ADI {adi:.2f}, CV² {cv2:.2f}) → {familia}.",
    )
