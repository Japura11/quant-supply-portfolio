"""Gráficos del diagnóstico. Cada uno anota sobre la propia figura lo que el test vio."""
from __future__ import annotations

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy import stats

from . import config
from .recomendador import Diagnostico

TINTA, SUAVE, ACENTO, ALERTA = "#26262a", "#9a9aa0", "#3e63dd", "#e5484d"


def _ejes(ancho: float = 9, alto: float = 3.2, filas: int = 1, columnas: int = 1):
    figura, ejes = plt.subplots(filas, columnas, figsize=(ancho, alto), squeeze=False)
    for eje in ejes.flat:
        eje.spines[["top", "right"]].set_visible(False)
        eje.spines[["left", "bottom"]].set_color(SUAVE)
        eje.tick_params(colors=SUAVE, labelsize=8)
        eje.title.set_fontsize(10)
    figura.tight_layout()
    return figura, ejes


def serie_anotada(diag: Diagnostico):
    """Módulos A, B y F sobre la serie: media móvil, quiebre y outliers."""
    valores = diag.serie.valores
    ventana = max(3, diag.serie.periodo_estacional if diag.serie.periodo_estacional <= 13 else 13)
    figura, ejes = _ejes(alto=3.4)
    eje = ejes[0, 0]
    eje.plot(valores.index, valores, color=TINTA, lw=1)
    eje.plot(valores.index, valores.rolling(ventana, center=True).mean(), color=ACENTO, lw=1.6, label=f"media móvil {ventana}")
    fechas_outlier = diag.modulos["F"].metricas["fechas_outlier"]
    if fechas_outlier:
        eje.scatter(fechas_outlier, valores.loc[fechas_outlier], s=30, facecolors="none", edgecolors=ALERTA, lw=1.4,
                    label=f"{len(fechas_outlier)} outliers (MAD/IQR)", zorder=3)
    b = diag.modulos["B"].metricas
    if b["hay_quiebre"]:
        eje.axvline(b["fecha_quiebre"], color=ALERTA, ls="--", lw=1)
        eje.annotate(f"quiebre QLR\n{b['fecha_quiebre']:%Y-%m}", xy=(b["fecha_quiebre"], valores.max()),
                     xytext=(8, -4), textcoords="offset points", color=ALERTA, fontsize=8, va="top")
    eje.legend(frameon=False, fontsize=8, loc="upper left")
    eje.set_title("La serie y lo que A, B y F vieron en ella", loc="left", color=TINTA)
    return figura


def descomposicion(diag: Diagnostico):
    componentes = diag.modulos["D"].metricas["componentes"]
    if componentes is None:
        return None
    figura, ejes = _ejes(alto=5.2, filas=3)
    fs, ft = diag.modulos["D"].metricas["fuerza_estacional"], diag.modulos["D"].metricas["fuerza_tendencia"]
    for eje, (columna, rotulo) in zip(ejes[:, 0], [("tendencia", f"Tendencia · Ft={ft:.2f}"),
                                                    ("estacional", f"Estacionalidad · Fs={fs:.2f}"),
                                                    ("residuo", "Residuo (lo que ningún patrón explica)")]):
        eje.plot(componentes.index, componentes[columna], color=ACENTO if columna == "estacional" else TINTA, lw=1)
        eje.set_title(rotulo, loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def correlogramas(diag: Diagnostico):
    d = diag.modulos["D"].metricas
    figura, ejes = _ejes(alto=3, columnas=2)
    periodo = diag.serie.periodo_estacional
    for eje, nombre in zip(ejes[0], ("acf", "pacf")):
        valores = d[nombre]
        rezagos = np.arange(len(valores))
        eje.vlines(rezagos[1:], 0, valores[1:], color=TINTA, lw=1)
        eje.axhspan(-d["banda"], d["banda"], color=SUAVE, alpha=0.2, lw=0)
        eje.axhline(0, color=SUAVE, lw=0.6)
        if 1 < periodo < len(valores):
            eje.vlines(periodo, 0, valores[periodo], color=ACENTO, lw=2.2)
            eje.annotate(f"lag {periodo}", xy=(periodo, valores[periodo]), xytext=(4, 4), textcoords="offset points",
                         color=ACENTO, fontsize=8)
        eje.set_title(nombre.upper() + " · barras fuera de la franja = memoria real", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def distribucion(diag: Diagnostico):
    datos = diag.serie.valores.to_numpy()
    c = diag.modulos["C"].metricas
    figura, ejes = _ejes(alto=3.2, columnas=2)
    eje_hist, eje_qq = ejes[0]
    eje_hist.hist(datos, bins=min(40, max(10, len(datos) // 6)), color=SUAVE, edgecolor="white", density=True)
    malla = np.linspace(datos.min(), datos.max(), 200)
    eje_hist.plot(malla, stats.norm.pdf(malla, datos.mean(), datos.std(ddof=1)), color=ACENTO, lw=1.4, label="Normal")
    p95 = np.percentile(datos, c["nivel_servicio"] * 100)
    eje_hist.axvline(p95, color=ALERTA, lw=1, ls="--")
    eje_hist.annotate(f"p{c['nivel_servicio']*100:.0f} empírico", xy=(p95, eje_hist.get_ylim()[1] * 0.9), xytext=(4, 0),
                      textcoords="offset points", color=ALERTA, fontsize=8)
    eje_hist.legend(frameon=False, fontsize=8)
    eje_hist.set_title(f"Forma real vs campana · gana: {c['distribucion_ganadora']}", loc="left", color=TINTA)
    (teoricos, ordenados), (pendiente, intercepto, _) = stats.probplot(datos, dist="norm")
    eje_qq.scatter(teoricos, ordenados, s=6, color=TINTA)
    eje_qq.plot(teoricos, pendiente * teoricos + intercepto, color=ACENTO, lw=1.2)
    eje_qq.set_title("Q-Q: si los extremos se despegan, colas pesadas", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def cuadrante_syntetos_boylan(diag: Diagnostico):
    g = diag.modulos["G"].metricas
    figura, ejes = _ejes(ancho=4.6, alto=3.6)
    eje = ejes[0, 0]
    eje.axvline(config.ADI_CORTE, color=SUAVE, lw=1)
    eje.axhline(config.CV2_CORTE, color=SUAVE, lw=1)
    for (x, y), nombre in {(1.1, 0.2): "Smooth", (1.1, 1.2): "Erratic", (2.6, 0.2): "Intermittent", (2.6, 1.2): "Lumpy"}.items():
        eje.text(x, y, nombre, color=SUAVE, fontsize=9)
    adi = min(g["adi"], 4) if np.isfinite(g["adi"]) else 4
    cv2 = min(g["cv2"], 1.5) if g["cv2"] == g["cv2"] else 0
    eje.scatter([adi], [cv2], s=80, color=ACENTO, zorder=3)
    eje.annotate("tu serie", xy=(adi, cv2), xytext=(6, 6), textcoords="offset points", color=ACENTO, fontsize=9)
    eje.set_xlim(1, 4)
    eje.set_ylim(0, 1.5)
    eje.set_xlabel("ADI: períodos entre demandas", color=SUAVE, fontsize=8)
    eje.set_ylabel("CV² del tamaño", color=SUAVE, fontsize=8)
    eje.set_title(f"Syntetos-Boylan · {g['cuadrante']}", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def backtest_ultima_ventana(diag: Diagnostico):
    r = diag.resultado_backtest
    valores = diag.serie.valores
    horizonte = len(r.real_ultima_ventana)
    historia = valores.iloc[-(horizonte + min(len(valores) - horizonte, 4 * horizonte)):]
    futuro = valores.index[-horizonte:]
    figura, ejes = _ejes(alto=3.2)
    eje = ejes[0, 0]
    eje.plot(historia.index, historia, color=TINTA, lw=1, label="real")
    for nombre, pronostico in r.pronosticos_ultima_ventana.items():
        destacado = nombre == r.ganador
        eje.plot(futuro, pronostico, lw=2 if destacado else 1, ls="-" if destacado else ":",
                 color=ACENTO if destacado else SUAVE, label=nombre + (" ← gana" if destacado else ""))
    eje.axvspan(futuro[0], futuro[-1], color=SUAVE, alpha=0.12, lw=0)
    eje.legend(frameon=False, fontsize=8, loc="upper left", ncol=3)
    eje.set_title("Última ventana del backtest: cada modelo pronosticó sin ver la zona sombreada", loc="left", color=TINTA)
    return figura


def medias_moviles(diag: Diagnostico):
    """Módulo B: media y desviación móviles en tres ventanas (mes, trimestre, año en datos semanales)."""
    valores = diag.serie.valores
    periodo = diag.serie.periodo_estacional
    ventanas = [4, 13, 52] if periodo == 52 else [3, 6, 12]
    figura, ejes = _ejes(alto=4.6, filas=2)
    tonos = [SUAVE, TINTA, ACENTO]
    ejes[0, 0].plot(valores.index, valores, color=SUAVE, lw=0.6, alpha=0.6)
    for ventana, tono in zip(ventanas, tonos):
        if ventana < len(valores) // 2:
            ejes[0, 0].plot(valores.index, valores.rolling(ventana).mean(), color=tono, lw=1.3, label=f"media {ventana}")
            ejes[1, 0].plot(valores.index, valores.rolling(ventana).std(), color=tono, lw=1.3, label=f"desviación {ventana}")
    ejes[0, 0].set_title("Media móvil: si se desplaza, el centro no está quieto (tendencia)", loc="left", color=TINTA)
    ejes[1, 0].set_title("Desviación móvil: si cambia, el stock de seguridad fijo no sirve", loc="left", color=TINTA)
    for eje in ejes[:, 0]:
        eje.legend(frameon=False, fontsize=8, loc="upper left", ncol=3)
    figura.tight_layout()
    return figura


def grafico_estacional(diag: Diagnostico):
    """Seasonal plot: un trazo por año, eje x = mes o semana del año."""
    valores = diag.serie.valores
    periodo = diag.serie.periodo_estacional
    if periodo not in (12, 52) or len(valores) < 2 * periodo or diag.modulos["A"].metricas["pct_ceros"] > config.PCT_CEROS_INTERMITENTE:
        return None
    marco = valores.to_frame("v")
    marco["anio"] = marco.index.year
    marco["pos"] = marco.index.month if periodo == 12 else marco.index.isocalendar().week.clip(upper=52).to_numpy()
    anios = sorted(marco.anio.unique())
    figura, ejes = _ejes(alto=3.4)
    eje = ejes[0, 0]
    mapa = plt.get_cmap("Blues")
    for i, anio in enumerate(anios):
        tramo = marco[marco.anio == anio]
        ultimo = i == len(anios) - 1
        eje.plot(tramo.pos, tramo.v, color=ACENTO if ultimo else mapa(0.25 + 0.6 * i / max(1, len(anios) - 1)),
                 lw=1.8 if ultimo else 0.8, label=str(anio) if ultimo or i == 0 else None)
    eje.legend(frameon=False, fontsize=8)
    eje.set_xlabel("mes" if periodo == 12 else "semana del año", color=SUAVE, fontsize=8)
    eje.set_title("Seasonal plot: si los años dibujan la misma forma, la estación es estable", loc="left", color=TINTA)
    return figura


def hurst_loglog(diag: Diagnostico):
    b = diag.modulos["B"].metricas
    x, y = np.asarray(b["log_tamano_hurst"]), np.asarray(b["log_rs_hurst"])
    if len(x) < 3:
        return None
    figura, ejes = _ejes(ancho=4.8, alto=3.4)
    eje = ejes[0, 0]
    eje.scatter(x, y, s=18, color=TINTA, zorder=3)
    pendiente, intercepto = np.polyfit(x, y, 1)
    eje.plot(x, intercepto + pendiente * x, color=ACENTO, lw=1.6, label=f"H = {pendiente:.2f}")
    eje.plot(x, intercepto + 0.5 * (x - x[0]) + pendiente * x[0], color=SUAVE, ls="--", lw=1, label="H = 0.5 (sin memoria)")
    eje.set_xlabel("log n (tamaño del bloque)", color=SUAVE, fontsize=8)
    eje.set_ylabel("log R/S", color=SUAVE, fontsize=8)
    eje.legend(frameon=False, fontsize=8)
    eje.set_title("Hurst: la pendiente es la memoria", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def curva_qlr(diag: Diagnostico):
    b = diag.modulos["B"].metricas
    curva = b["curva_f"].dropna()
    if curva.empty:
        return None
    figura, ejes = _ejes(alto=3.0)
    eje = ejes[0, 0]
    eje.plot(curva.index, curva, color=TINTA, lw=1.2)
    eje.axhline(config.QLR_VALOR_CRITICO_5PCT, color=ALERTA, ls="--", lw=1)
    eje.annotate(f"crítico Andrews 5 % = {config.QLR_VALOR_CRITICO_5PCT}", xy=(curva.index[0], config.QLR_VALOR_CRITICO_5PCT),
                 xytext=(2, 4), textcoords="offset points", color=ALERTA, fontsize=8)
    pico = curva.idxmax()
    eje.scatter([pico], [curva.max()], color=ACENTO, s=40, zorder=3)
    eje.annotate(f"sup F = {curva.max():.1f}\n{pico:%Y-%m}", xy=(pico, curva.max()), xytext=(6, -2), textcoords="offset points",
                 color=ACENTO, fontsize=8, va="top")
    que = "de las diferencias" if b.get("quiebre_sobre_diferencias") else "del nivel y la pendiente"
    eje.set_title(f"QLR: F de cada fecha candidata (cambio {que})", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def periodograma(diag: Diagnostico):
    d = diag.modulos["D"].metricas
    frecuencias, potencia = np.asarray(d["frecuencias"]), np.asarray(d["potencia"])
    if len(frecuencias) < 4:
        return None
    figura, ejes = _ejes(alto=3.0)
    eje = ejes[0, 0]
    validas = frecuencias > 0
    eje.plot(frecuencias[validas], potencia[validas] / potencia[validas].sum(), color=TINTA, lw=1)
    for periodo, energia in d["picos_periodograma"]:
        eje.annotate(f"{periodo:.1f}", xy=(1 / periodo, energia), xytext=(3, 3), textcoords="offset points", color=ACENTO, fontsize=8)
        eje.scatter([1 / periodo], [energia], color=ACENTO, s=20, zorder=3)
    eje.set_xlabel("frecuencia (ciclos por período) · el número es el período", color=SUAVE, fontsize=8)
    eje.set_ylabel("fracción de la energía", color=SUAVE, fontsize=8)
    eje.set_title("Periodograma: qué ritmos concentran la energía (sin tendencia)", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def volatilidad(diag: Diagnostico):
    """ARCH: residuos al cuadrado en el tiempo y su ACF."""
    d = diag.modulos["D"].metricas
    base = d["base_arch"]
    figura, ejes = _ejes(alto=3.0, columnas=2)
    ejes[0, 0].plot(base.index, base ** 2, color=TINTA, lw=0.8)
    ejes[0, 0].set_title("Residuo² en el tiempo: ¿vienen en racimos?", loc="left", color=TINTA)
    acf_cuadrados = np.asarray(d["acf_cuadrados"])
    rezagos = np.arange(1, len(acf_cuadrados))
    banda = 1.96 / np.sqrt(len(base))
    ejes[0, 1].vlines(rezagos, 0, acf_cuadrados[1:], color=TINTA, lw=1.2)
    ejes[0, 1].axhspan(-banda, banda, color=SUAVE, alpha=0.2, lw=0)
    ejes[0, 1].set_title(f"ACF de residuo² · ARCH p = {d['p_arch']:.3f}", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def stock_seguridad(diag: Diagnostico):
    """Módulo C: cinco formas de calcular el colchón, lado a lado."""
    a, c = diag.modulos["A"].metricas, diag.modulos["C"].metricas
    gpd = c.get("gpd")
    filas = [("z·σ al 95 %", c["ss_normal"]), ("p95 − mediana", c["ss_empirico"]), ("Q90 − Q50", c["ss_cuantil_90"]),
             ("2.33·σ (Normal 99 %)", 2.326 * c["desviacion"])]
    if gpd:
        filas.append(("GPD q99 − media", gpd["cuantil"] - a["media"]))
    figura, ejes = _ejes(ancho=6.5, alto=2.6)
    eje = ejes[0, 0]
    nombres, montos = zip(*filas)
    colores = [ACENTO if "GPD" in n or "p95" in n else SUAVE for n in nombres]
    eje.barh(nombres, montos, color=colores)
    for i, monto in enumerate(montos):
        eje.annotate(f"{monto:,.1f}", xy=(monto, i), xytext=(3, 0), textcoords="offset points", va="center", fontsize=8, color=TINTA)
    eje.invert_yaxis()
    eje.set_title("Stock de seguridad por período: la forma de la distribución cambia el número", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def cola_gpd(diag: Diagnostico):
    c = diag.modulos["C"].metricas
    gpd = c.get("gpd")
    if not gpd:
        return None
    excesos = gpd["excesos"]
    figura, ejes = _ejes(ancho=4.8, alto=3.2)
    eje = ejes[0, 0]
    empirica = 1 - np.arange(1, len(excesos) + 1) / (len(excesos) + 1)
    eje.scatter(excesos, empirica, s=12, color=TINTA, label="excesos observados")
    malla = np.linspace(0, excesos.max() * 1.2, 100)
    eje.plot(malla, stats.genpareto.sf(malla, gpd["xi"], scale=gpd["beta"]), color=ACENTO, lw=1.5,
             label=f"GPD ξ = {gpd['xi']:.2f}")
    eje.set_yscale("log")
    eje.set_xlabel(f"exceso sobre u = {gpd['umbral']:,.1f}", color=SUAVE, fontsize=8)
    eje.set_ylabel("P(exceso > x)", color=SUAVE, fontsize=8)
    eje.legend(frameon=False, fontsize=8)
    eje.set_title("Cola: picos sobre el p90 y su Pareto generalizada", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def backtest_por_ventana(diag: Diagnostico):
    r = diag.resultado_backtest
    if r.por_ventana is None:
        return None
    figura, ejes = _ejes(alto=3.2)
    eje = ejes[0, 0]
    for modelo in r.por_ventana.columns:
        destacado, es_base = modelo == r.ganador, modelo == r.baseline
        eje.plot(r.por_ventana.index, r.por_ventana[modelo], marker="o", ms=3.5,
                 lw=2 if destacado else 1.1, ls="--" if es_base else "-",
                 color=ACENTO if destacado else (TINTA if es_base else SUAVE),
                 label=modelo + (" (ganador)" if destacado else "") + (" (baseline)" if es_base and not destacado else ""))
    eje.set_xticks(r.por_ventana.index)
    eje.set_xlabel("ventana (1 = la más antigua)", color=SUAVE, fontsize=8)
    eje.set_ylabel(r.metrica, color=SUAVE, fontsize=8)
    eje.legend(frameon=False, fontsize=8, ncol=4, loc="upper left")
    eje.set_title(f"Error en cada una de las {len(r.por_ventana)} ventanas: un buen promedio tiene que ser consistente", loc="left", color=TINTA)
    figura.tight_layout()
    return figura


def cerrar(figura) -> None:
    plt.close(figura)
