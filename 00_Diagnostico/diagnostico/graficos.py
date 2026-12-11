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


def cerrar(figura) -> None:
    plt.close(figura)
