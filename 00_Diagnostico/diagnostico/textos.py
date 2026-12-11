"""Fichas didácticas de cada prueba: qué pregunta, analogía, cómo leerla, asociaciones y dónde falla.

Las asociaciones apuntan a los módulos del portafolio (01-10) y a las estructuras
transversales de la Guía Maestra (retorno al equilibrio, memoria larga, incertidumbre honesta...).
"""

FICHAS: dict[str, dict[str, str]] = {
    "adf": dict(
        titulo="ADF · Augmented Dickey-Fuller",
        pregunta="¿La serie tiene un centro al que vuelve, o camina sin ancla?",
        analogia=("Un perro con correa vs. un perro suelto. Con correa (estacionaria) se aleja, pero la correa lo trae "
                  "de vuelta al dueño. Suelto (raíz unitaria), cada paso parte de donde quedó el anterior y nadie lo regresa. "
                  "El ADF busca la tensión de la correa: si cada desvío predice un paso de regreso, hay correa."),
        como_leer=("H₀ = no hay correa (raíz unitaria). p < 0.05 → se rechaza H₀ → hay correa → estacionaria, d=0. "
                   "p ≥ 0.05 → no se pudo probar la correa; no es lo mismo que probar que no existe."),
        asociaciones=("Estructura 'Retorno al equilibrio' de la Guía Maestra (la misma idea que el resorte de Hooke en física). "
                      "Módulo 06 Hurst mide cuán fuerte tira esa correa; módulo 08 Cointegración busca una correa entre dos series."),
        donde_falla=("Con pocos datos tiene poca potencia: dice 'no estacionaria' por falta de evidencia. "
                     "Un quiebre (COVID) lo confunde con raíz unitaria. Por eso nunca va solo: se cruza con KPSS."),
    ),
    "kpss": dict(
        titulo="KPSS · Kwiatkowski-Phillips-Schmidt-Shin",
        pregunta="La misma pregunta que el ADF, pero con la carga de la prueba al revés.",
        analogia=("Un juicio con la presunción invertida. El ADF presume culpable (no estacionaria) hasta probar inocencia; "
                  "el KPSS presume inocente (estacionaria) hasta probar culpa. Si los dos jueces coinciden, el veredicto es firme. "
                  "Si discrepan, el caso es más fino de lo que parece."),
        como_leer=("H₀ = estacionaria. p < 0.05 → rechaza → no estacionaria. Matriz de 4 casos: ADF sí + KPSS no rechaza → d=0; "
                   "ADF no + KPSS rechaza → d=1; ambos rechazan → tendencia determinista (quitar tendencia, no diferenciar); "
                   "ninguno rechaza → los datos no alcanzan para decidir."),
        asociaciones="Es la segunda opinión del ADF. El caso 'ambos rechazan' es típico de PBI e índices de producción con crecimiento estable.",
        donde_falla="statsmodels recorta su p-valor a [0.01, 0.10]: un 0.10 significa '≥ 0.10', no exactamente 0.10.",
    ),
    "phillips_perron": dict(
        titulo="Phillips-Perron",
        pregunta="¿Hay raíz unitaria, corrigiendo el ruido sin agregar rezagos?",
        analogia=("Si el ADF limpia el ruido añadiendo más ecuaciones (rezagos), el PP limpia el ruido ajustando la balanza "
                  "después de pesar. Útil cuando la varianza cambia en el tiempo."),
        como_leer="Misma lectura que el ADF. Si PP y ADF discrepan, mira la gráfica de varianza móvil: probablemente hay heterocedasticidad.",
        asociaciones="Primo del ADF; conecta con el módulo 04 GARCH, que modela justamente esa varianza que cambia.",
        donde_falla="Mismas debilidades que el ADF ante quiebres estructurales.",
    ),
    "hurst": dict(
        titulo="Exponente de Hurst (R/S)",
        pregunta="¿Cuánta memoria tienen los shocks? ¿Duran, se olvidan o se corrigen?",
        analogia=("Hurst lo midió en las crecidas del Nilo para dimensionar represas: los años secos venían en rachas. "
                  "H > 0.5 es una racha (un mes alto anuncia otro alto: momentum). H ≈ 0.5 es una moneda (sin memoria). "
                  "H < 0.5 es un péndulo (un mes alto anuncia uno bajo: reversión)."),
        como_leer=("H > 0.65 → memoria larga, los shocks persisten (ARFIMA, más stock en rachas). "
                   "H < 0.40 → revierte a la media (ETS de nivel local; el SS puede ser menor)."),
        asociaciones=("Módulo 06 Hurst Exponent lo desarrolla completo. Estructura 'Memoria larga (multi-escala)' de la Guía Maestra; "
                      "es el mismo fenómeno que el HAR-RV del módulo 05 captura con 3 escalas."),
        donde_falla="R/S está sesgado al alza en series cortas (n < 200). Léelo como dirección, no como decimal exacto.",
    ),
    "qlr": dict(
        titulo="QLR / sup-F · quiebre estructural",
        pregunta="¿El proceso cambió de reglas en algún punto de la historia?",
        analogia=("Un detector de costuras. Prueba cortar la tela en cada punto posible y mide cuánto mejor encajan las dos "
                  "mitades por separado. Donde el corte mejora más, ahí estaba la costura (COVID, un competidor, un cambio de precio)."),
        como_leer=("sup-F > 8.68 (Andrews 1993, 5%) → hay un salto de nivel. La fecha es candidata, no certeza: "
                   "confírmala con el negocio. Acción: entrenar solo post-quiebre, o meter una dummy del evento."),
        asociaciones="Módulo 03 HMM detecta cambios de régimen que van y vuelven; el QLR detecta uno que se queda.",
        donde_falla="Con errores autocorrelacionados sobre-rechaza. Detecta el quiebre más fuerte, no todos.",
    ),
    "shapiro": dict(
        titulo="Shapiro-Wilk",
        pregunta="¿Los valores tienen forma de campana?",
        analogia=("Comparar tu silueta con la de un molde. Ordena los datos y mide qué tan bien calzan con los puntos que "
                  "tendría una Normal perfecta del mismo tamaño."),
        como_leer="p < 0.05 → no es campana. Con n > 300 casi todo rechaza: ahí pesa más el tamaño del desvío que el p-valor.",
        asociaciones="Si falla, el SS = z·σ·√L subestima el riesgo; el módulo 07 Quantile/EVT da el reemplazo.",
        donde_falla="Es un test de la distribución marginal: ignora el orden temporal y la estacionalidad infla su rechazo.",
    ),
    "anderson": dict(
        titulo="Anderson-Darling",
        pregunta="¿Las colas (los extremos) son las de una Normal?",
        analogia="El Shapiro mira el cuerpo; el Anderson-Darling mira los pies y la cabeza. En inventario los quiebres viven en la cola derecha.",
        como_leer="Estadístico > valor crítico al 5% → rechaza normalidad, sobre todo por las colas.",
        asociaciones="Conecta con el módulo 07 EVT: cuando las colas son pesadas, la teoría de valores extremos dimensiona el SS al 99%.",
        donde_falla="No dice qué distribución usar; para eso está el ajuste por AIC de abajo.",
    ),
    "jarque_bera": dict(
        titulo="Jarque-Bera",
        pregunta="¿La asimetría y la curtosis son las de una Normal (0 y 3)?",
        analogia="Un control de calidad con dos calibres: uno mide si la pieza está torcida (asimetría) y otro si es puntiaguda (curtosis).",
        como_leer="p < 0.05 → torcida o puntiaguda. Mira la curtosis en el perfil: > 3 colas pesadas, > 5 eventos extremos.",
        asociaciones="Los 7 errores de la Guía Maestra: 'Asumir normalidad por comodidad' y 'Optimizar la media cuando importa la cola'.",
        donde_falla="Asintótico: en series cortas es poco fiable.",
    ),
    "ljung_box": dict(
        titulo="Ljung-Box",
        pregunta="¿El pasado ayuda a predecir el futuro, o es ruido blanco?",
        analogia=("Un eco en una sala. Si gritas y vuelve algo, la sala tiene estructura (paredes = memoria). "
                  "Si no vuelve nada, estás en campo abierto: el último dato es todo lo que sabes."),
        como_leer=("Sobre la serie: p < 0.05 → hay memoria aprovechable. Sobre los residuos de un modelo: p < 0.05 → "
                   "el modelo dejó estructura sin capturar."),
        asociaciones="ACF/PACF son el espectrograma del eco; módulo 01 RSI/MACD explota la misma memoria como señal de momentum.",
        donde_falla="Muy sensible al número de rezagos elegido; con estacionalidad fuerte siempre rechaza.",
    ),
    "arch": dict(
        titulo="Test ARCH (Engle)",
        pregunta="¿La variabilidad viene en racimos?",
        analogia=("El clima: después de un día de tormenta es más probable otro día de tormenta, aunque no sepas si lloverá "
                  "hacia arriba o hacia abajo. La demanda en campaña tiene esa 'temporada de tormentas'."),
        como_leer="p < 0.05 → hay racimos de volatilidad → el SS debería subir y bajar con ella (SS dinámico con GARCH).",
        asociaciones="Módulo 04 GARCH (Engle, Nobel 2003) y módulo 05 HAR-RV. Estructura 'Incertidumbre honesta' de la Guía Maestra.",
        donde_falla="Un quiebre de nivel no tratado se ve como racimo de volatilidad: revisa el QLR antes de creerle.",
    ),
    "stl": dict(
        titulo="STL · descomposición tendencia + estacionalidad + residuo",
        pregunta="¿Qué parte de la serie se repite cada ciclo y qué parte es ruido?",
        analogia=("Un prisma: entra luz blanca (la serie) y sale separada en colores (tendencia, estacionalidad, residuo). "
                  "La fuerza estacional Fs mide cuánto del color total es el color 'estacional'."),
        como_leer="Fs > 0.6 → estacionalidad fuerte, el modelo debe incluirla. Fs < 0.3 → ignorarla. En medio → probar ambas.",
        asociaciones="Bloque de física: Fourier hace lo mismo en frecuencias; módulo 09 PCA separa factores en lugar de ciclos.",
        donde_falla="Necesita al menos 2 ciclos completos (24 meses o 104 semanas). Con menos, la app no la mide.",
    ),
}

FICHAS_MODULO: dict[str, dict[str, str]] = {
    "A": dict(
        analogia="El triaje en emergencias: antes de cualquier examen, signos vitales. Cuántos datos, cuántos ceros, cuánto varía.",
        decide="Si hay historia suficiente, si la demanda es intermitente y cuánto varía (CV → clase X/Y/Z).",
    ),
    "B": dict(
        analogia="Revisar si el paciente está en reposo o corriendo: no se mide igual el pulso en los dos casos.",
        decide="Cuántas veces diferenciar (d en ARIMA), si hay memoria larga y si hubo un quiebre que parte la historia.",
    ),
    "C": dict(
        analogia="La talla de la ropa: el SS clásico asume talla M (Normal). Si la demanda es talla XL en la cola, el SS queda corto.",
        decide="Cómo calcular el stock de seguridad: z·σ, percentil de otra distribución o EVT.",
    ),
    "D": dict(
        analogia="El electrocardiograma: el ACF y el PACF son la huella del latido. Cada patrón tiene su diagnóstico.",
        decide="Si el modelo necesita componente estacional y si el SS debe ser dinámico.",
    ),
    "F": dict(
        analogia="Las piedras en el arroz: hay que sacarlas antes de cocinar, pero no confundirlas con granos grandes.",
        decide="Qué puntos clasificar antes de modelar: error (imputar), evento (dummy) o desconocido (preguntar).",
    ),
    "G": dict(
        analogia="La clasificación de pacientes por tipo de sangre: define qué tratamiento es compatible antes de recetar.",
        decide="La familia de modelos compatible: Smooth → ETS/ARIMA, Intermittent → Croston, Lumpy → TSB y revisar si conviene tener stock.",
    ),
}

PRINCIPIO = ("Diagnóstico antes que modelo: cada test tiene una consecuencia de modelado y el backtest contra el ingenuo "
             "decide al final. Un modelo que no le gana al naive solo agrega costo de mantenimiento.")
