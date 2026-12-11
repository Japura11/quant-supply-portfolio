"""Umbrales del diagnóstico. Fuente: Quant-Supply Framework v5, Fase 3 (EDA), módulos A-G.

Todo umbral vive aquí. Si cambias uno, cambia la decisión del recomendador,
así que cada constante lleva la regla de la spec que la justifica.
"""

ALFA = 0.05  # nivel de significancia común a todos los tests

# ── Módulo A · Profiling ─────────────────────────────────────────────────────
N_MINIMO_PARA_DIAGNOSTICO = 12       # por debajo, la app se niega a diagnosticar
N_HISTORIA_CORTA = 24                # n < 24 → modelos parsimoniosos, no forzar ARIMA
CICLOS_MINIMOS_ESTACIONALES = 2      # STL y seasonal naive necesitan ≥ 2 ciclos completos
PCT_CEROS_INTERMITENTE = 0.30        # % ceros > 30% → familia Croston
PCT_CEROS_MUY_INTERMITENTE = 0.70    # % ceros > 70% → IMAPA / clasificación
CV_ESTABLE = 0.5                     # CV < 0.5 → X (estable)
CV_VOLATIL = 1.0                     # CV > 1   → Z (muy variable)
SKEW_COLA_DERECHA = 1.0              # skew > 1 → mediana como centro, log candidato

# ── Módulo B · Estacionariedad y memoria ────────────────────────────────────
HURST_PERSISTENTE = 0.65             # H > 0.65 → memoria larga
HURST_REVERSION = 0.40               # H < 0.40 → mean-reverting
QLR_TRIMMING = 0.15                  # se descarta 15% en cada extremo para buscar el quiebre
# Valores críticos de Andrews (1993) para sup-F con 1 restricción y 15% de trimming
QLR_VALOR_CRITICO_5PCT = 8.68
QLR_VALOR_CRITICO_1PCT = 12.16

# ── Módulo C · Distribución ─────────────────────────────────────────────────
KURTOSIS_COLAS_PESADAS = 3.0         # kurtosis (Pearson) > 3 → colas más pesadas que la Normal
KURTOSIS_EVT = 5.0                   # kurtosis > 5 → EVT obligatorio para SS al 99%
NIVEL_SERVICIO_DEFAULT = 0.95        # para traducir la distribución a stock de seguridad

# ── Módulo D · Estructura temporal ──────────────────────────────────────────
FUERZA_ESTACIONAL_FUERTE = 0.6       # Fs > 0.6 → modelar estacionalidad
FUERZA_ESTACIONAL_DEBIL = 0.3        # Fs < 0.3 → ignorarla
LAGS_LJUNG_BOX = 10

# ── Módulo F · Outliers ─────────────────────────────────────────────────────
Z_MODIFICADO_OUTLIER = 3.5           # |z_mod| > 3.5 (Iglewicz-Hoaglin)
IQR_FACTOR_EXTREMO = 3.0

# ── Módulo G · Syntetos-Boylan ──────────────────────────────────────────────
ADI_CORTE = 1.32
CV2_CORTE = 0.49

# ── Backtest ────────────────────────────────────────────────────────────────
VENTANAS_BACKTEST = 10               # orígenes móviles (rolling origin); con 5 un paseo aleatorio "elegía" un retador 4 de cada 10 veces
PCT_VENTANAS_GANADAS = 0.7           # además de bajar el error promedio, el retador debe ganar en ≥ 70% de las ventanas
# Calibración (30 paseos aleatorios, donde el naive es el modelo correcto): un retador "gana" por azar el 17% de las veces.
MASE_MEJORA_MINIMA = 0.05            # un modelo debe ganarle al baseline por ≥ 5% de MASE

# período estacional por frecuencia de pandas
PERIODO_POR_FRECUENCIA = {"D": 7, "W": 52, "M": 12, "MS": 12, "Q": 4, "QS": 4}
HORIZONTE_POR_FRECUENCIA = {"D": 14, "W": 8, "M": 6, "MS": 6, "Q": 2, "QS": 2}
