"""Fichas completas de las pruebas del diagnóstico (spec v5, módulos A, B, C, D, F y G).

Cada ficha sigue el formato de la Guía Maestra:
origen (quién, cuándo, para qué problema) → doble analogía (dónde nace / dónde se aplica en supply)
→ intuición → fórmulas con leyenda → cómo leerla → ejemplo a mano → asociaciones → dónde falla → casos.

Las fórmulas van en LaTeX (raw strings) para `st.latex`. La versión "con tus números" la arma
`textos.formula_viva`, que lee las métricas del diagnóstico.
"""
from __future__ import annotations

FICHAS_PRUEBAS: dict[str, dict] = {
    # ───────────────────────────── A · Perfil ─────────────────────────────
    "perfil": dict(
        titulo="Perfil · momentos, CV y percentiles",
        modulo="A", guia=["FND-05 Laplace", "QNT-02 Volume Profile"], estructura="incertidumbre honesta",
        pregunta="¿Cuánto varía la demanda, qué tan asimétrica es y cuánta historia hay para aprender?",
        origen=("Karl Pearson sistematizó en 1895 los momentos (media, varianza, asimetría, curtosis) para clasificar "
                "las curvas de frecuencia que veía en biometría: cráneos, estaturas, cangrejos de Nápoles. Necesitaba "
                "cuatro números para decir si una distribución era la campana de Gauss o algo distinto. El coeficiente "
                "de variación (CV = σ/μ) es también suyo (1896): una dispersión sin unidades para comparar cosas de "
                "tamaño distinto, como la estatura de un niño y la de un adulto."),
        nace=("En biometría: comparar la variabilidad de la estatura de elefantes y ratones no tiene sentido en "
              "centímetros, pero sí en proporción a su tamaño. El CV pone a todos en la misma regla."),
        supply=("Un SKU que vende 10.000 ± 500 y otro que vende 20 ± 15 no se comparan en unidades. El CV dice que el "
                "primero es predecible (0.05) y el segundo casi caótico (0.75). Es la base de la clasificación XYZ: "
                "X < 0.5 (planificar con modelo), Y 0.5–1 (modelo + buffer), Z > 1 (stock de seguridad grande o bajo pedido)."),
        intuicion=("La media dice dónde está el centro, la desviación cuánto se aleja, la asimetría hacia qué lado se "
                   "estira y la curtosis cuán gordas son las colas (cuántos picos raros hay). Los percentiles p5–p99 "
                   "son la misma información sin suponer ninguna forma: el p95 es la demanda que no se supera 19 de cada 20 períodos."),
        formulas=[
            (r"\bar y=\frac1n\sum_{t=1}^n y_t \qquad s=\sqrt{\frac{1}{n-1}\sum_{t=1}^n (y_t-\bar y)^2} \qquad CV=\frac{s}{\bar y}",
             "Centro, dispersión y dispersión relativa."),
            (r"\text{asimetría}=\frac{\frac1n\sum (y_t-\bar y)^3}{s^3}\qquad \text{curtosis}=\frac{\frac1n\sum (y_t-\bar y)^4}{s^4}",
             "Tercer y cuarto momento estandarizados. La Normal tiene asimetría 0 y curtosis 3."),
            (r"\hat Q(p)=y_{(\lceil np\rceil)}",
             "Percentil empírico: el valor en la posición np de los datos ordenados."),
        ],
        leyenda="yₜ demanda del período t · n número de períodos · y₍ₖ₎ el k-ésimo valor ordenado.",
        como_leer=("Spec v5 A: CV < 0.5 estable · 0.5–1 moderado · > 1 errático. Asimetría > 1 = cola derecha (picos "
                   "de demanda). Curtosis > 5 = colas extremas (EVT). Ceros > 30 % → familia Croston; > 70 % → IMAPA/TSB. "
                   "n < 24 → modelos parsimoniosos; > 52 → ARIMA/ETS completos; > 104 → aprendizaje profundo viable."),
        ejemplo=("Demanda: 8, 10, 12, 10, 30. Media = 14, desviación ≈ 9.06, CV = 0.65 (moderado). El 30 empuja la "
                 "asimetría a 1.4: una sola promoción basta para que la media deje de ser 'típica'. La mediana (10) "
                 "describe mejor la semana normal."),
        asociaciones=[
            "FND-05 Laplace: la media de muchos períodos tiende a la Normal (TLC) aunque cada período no lo sea.",
            "QNT-02 Volume Profile: los percentiles y el POC describen la distribución sin suponer su forma.",
            "Módulo G: el CV² de los tamaños no nulos es el eje vertical de Syntetos-Boylan.",
        ],
        donde_falla=[
            "La media y la desviación son frágiles: un solo outlier las mueve. Por eso F usa mediana y MAD.",
            "Con tendencia, el CV mezcla crecimiento con ruido: una serie que solo crece parece 'variable'.",
            "La curtosis de una muestra corta es muy inestable: con n < 50, tómala como indicio, no como veredicto.",
        ],
        casos=["La familia de 2.3 hijos: la media no tiene por qué existir en los datos.",
               "Salarios: la media sube cuando entra un gerente; la mediana no se entera."],
    ),
    "rolling": dict(
        titulo="Media y desviación móviles (4 · 13 · 52)",
        modulo="B", guia=["QNT-01 RSI/Bollinger", "QNT-04 GARCH"], estructura="retorno al equilibrio",
        pregunta="¿El centro y el ancho de la serie se quedan quietos o se mueven con el tiempo?",
        origen=("Las medias móviles son de las técnicas más viejas de la estadística aplicada: los actuarios ingleses las "
                "usaban en el siglo XIX para suavizar tablas de mortalidad, y Yule las estudió en 1921. En los mercados, "
                "John Bollinger envolvió en los años ochenta la media móvil con ±2 desviaciones móviles: las bandas."),
        nace=("Un tubo elástico alrededor del precio: cuando la volatilidad sube el tubo se ensancha, cuando baja se "
              "estrecha. Si el centro del tubo se desplaza, la serie no tiene un nivel fijo."),
        supply=("Si la media móvil de 13 semanas sube sin parar, la demanda tiene tendencia y un promedio histórico "
                "subestima. Si la desviación móvil cambia, el stock de seguridad fijo queda corto en temporada alta y "
                "sobra en temporada baja: hace falta un SS dinámico (GARCH)."),
        intuicion=("Es la prueba visual de estacionariedad: una serie estacionaria tiene media y varianza móviles "
                   "planas. Las ventanas 4, 13 y 52 corresponden a mes, trimestre y año en datos semanales."),
        formulas=[
            (r"\bar y_t^{(w)}=\frac1w\sum_{i=0}^{w-1} y_{t-i}\qquad s_t^{(w)}=\sqrt{\frac{1}{w-1}\sum_{i=0}^{w-1}\left(y_{t-i}-\bar y_t^{(w)}\right)^2}",
             "Media y desviación sobre las últimas w observaciones, recalculadas en cada t."),
        ],
        leyenda="w ancho de la ventana · t período actual.",
        como_leer=("Media móvil plana y desviación plana → estacionaria. Media que sube o baja → tendencia (diferenciar "
                   "o modelar tendencia). Desviación que cambia → heterocedasticidad (log o GARCH)."),
        ejemplo=("Con w = 3 sobre 10, 12, 11, 20, 22: medias 11, 14.3, 17.7. El centro se desplazó 6.7 unidades en dos "
                 "pasos: hubo un cambio de nivel en el cuarto dato."),
        asociaciones=["QNT-01 Bollinger: las bandas son media móvil ± k·desviación móvil.",
                      "QNT-04 GARCH: la versión con memoria de 'el ancho del tubo cambia'.",
                      "Módulo F: ARCH + varianza móvil detectan clusters de volatilidad."],
        donde_falla=["La ventana es arbitraria: corta exagera el ruido, larga llega tarde al cambio.",
                     "Es descriptiva, no da p-valor. Por eso se cruza con ADF/KPSS."],
        casos=["El squeeze de Bollinger: la calma antes del movimiento grande."],
    ),
    # ───────────────────────────── B · Estacionariedad ─────────────────────────────
    "adf": dict(
        titulo="ADF · Augmented Dickey-Fuller",
        modulo="B", guia=["PHY-03 Hooke", "QNT-08 Cointegración"], estructura="retorno al equilibrio",
        pregunta="¿La serie tiene un centro al que vuelve, o camina sin ancla?",
        origen=("David Dickey y Wayne Fuller (1979) resolvieron un problema que parecía técnico y resultó central para "
                "la macroeconomía: probar si una serie tiene raíz unitaria, es decir, si es un paseo aleatorio. La "
                "dificultad era que bajo esa hipótesis el estadístico t no sigue la t de Student, y tuvieron que "
                "tabular por simulación una distribución nueva. Said y Dickey (1984) la 'aumentaron' con rezagos de las "
                "diferencias para absorber la autocorrelación. En 1982 Nelson y Plosser aplicaron el test a 14 series "
                "macro de EE. UU. y encontraron raíz unitaria en casi todas: el PBI no vuelve a su tendencia después de "
                "un shock, lo que cambió cómo se piensan los ciclos económicos."),
        nace=("El borracho y el perro. Un borracho que sale del bar da cada paso desde donde quedó el anterior: nadie lo "
              "trae de vuelta (raíz unitaria, φ = 1). Un perro con correa se aleja, pero la correa lo regresa al dueño "
              "(estacionaria, φ < 1). El ADF mide la tensión de la correa: si cada desvío predice un paso de regreso, hay correa."),
        supply=("Si la demanda tiene correa, el pronóstico a 6 meses vuelve hacia el promedio y el error no crece sin "
                "límite: el SS se calcula con σ. Si es un paseo aleatorio, el mejor pronóstico es el último valor "
                "(naive) y la incertidumbre crece con √h: el SS a lead time largo tiene que ser mucho mayor. Además, "
                "con raíz unitaria, ARIMA necesita d = 1."),
        intuicion=("Se regresa el cambio Δyₜ contra el nivel anterior yₜ₋₁. Si el coeficiente γ es negativo y "
                   "significativo, cuando la serie está alta tiende a bajar: hay retorno. φ = 1 + γ es el 'resorte' de "
                   "Hooke y su vida media dice en cuántos períodos se disipa la mitad de un shock."),
        formulas=[
            (r"\Delta y_t=\alpha+\gamma\,y_{t-1}+\sum_{i=1}^{p}\delta_i\,\Delta y_{t-i}+\varepsilon_t",
             "Regresión aumentada: los rezagos Δyₜ₋ᵢ limpian la autocorrelación del error."),
            (r"H_0:\gamma=0\ (\text{raíz unitaria})\qquad \tau=\frac{\hat\gamma}{\operatorname{SE}(\hat\gamma)}\ \sim\ \text{Dickey-Fuller (no t de Student)}",
             "El estadístico se compara con los críticos de Dickey-Fuller: −3.43 (1 %), −2.86 (5 %), −2.57 (10 %) con constante."),
            (r"\phi=1+\gamma\qquad t_{1/2}=\frac{\ln 0.5}{\ln\phi}",
             "Puente con Hooke: φ es la fracción del desvío que sobrevive un período; t½ la vida media del shock."),
        ],
        leyenda="Δyₜ = yₜ − yₜ₋₁ · α constante · γ velocidad de retorno · p rezagos (elegidos por AIC) · εₜ ruido.",
        como_leer=("p < 0.05 → se rechaza la raíz unitaria → hay correa (d = 0). p ≥ 0.05 → no se pudo probar la correa; "
                   "no es lo mismo que probar que no existe. Siempre se cruza con KPSS (matriz de 4 casos)."),
        ejemplo=("Si γ̂ = −0.20 con error estándar 0.05, τ = −4.0 < −2.86 → estacionaria. φ = 0.80 y la vida media es "
                 "ln 0.5 / ln 0.8 = 3.1 períodos: un pico de demanda se disipa a la mitad en 3 meses (ejemplo de la Guía, PHY-03)."),
        asociaciones=["PHY-03 Hooke: F = −kx en la física es γ·yₜ₋₁ en la serie. Mismo retorno al equilibrio.",
                      "QNT-06 Hurst: mide la fuerza de la correa sin suponer un AR(1).",
                      "QNT-08 Cointegración: el test de Engle-Granger es un ADF sobre el spread entre dos series.",
                      "Módulo 02 del repo de física (03_HOOKE) usa este mismo φ para estimar la velocidad de ajuste."],
        donde_falla=["Poca potencia con muestras cortas: dice 'no estacionaria' por falta de evidencia.",
                     "Un quiebre estructural (COVID) se confunde con raíz unitaria (Perron 1989). Por eso el QLR.",
                     "La elección de rezagos cambia el resultado; aquí se eligen por AIC."],
        casos=["Nelson-Plosser 1982: el PBI de EE. UU. no vuelve a su tendencia.",
               "El café que se enfría (Guía PHY-03): la temperatura vuelve al ambiente con φ < 1."],
    ),
    "kpss": dict(
        titulo="KPSS · Kwiatkowski-Phillips-Schmidt-Shin",
        modulo="B", guia=["PHY-03 Hooke"], estructura="retorno al equilibrio",
        pregunta="La misma pregunta que el ADF, con la carga de la prueba al revés.",
        origen=("Kwiatkowski, Phillips, Schmidt y Shin (1992) notaron que el ADF parte de 'hay raíz unitaria' y, con "
                "pocos datos, casi nunca la rechaza. Propusieron invertir la hipótesis nula: suponer estacionariedad y "
                "buscar evidencia en contra. Con los dos tests juntos se distingue 'no hay evidencia' de 'hay evidencia de lo contrario'."),
        nace=("Un juicio con la presunción invertida. El ADF presume culpable (no estacionaria) hasta probar inocencia; "
              "el KPSS presume inocente hasta probar culpa. Si los dos jueces coinciden, el veredicto es firme."),
        supply=("Decide cuántas diferencias necesita ARIMA y si la tendencia del SKU es determinista (crecimiento "
                "estable, se quita con una recta) o estocástica (deriva que no vuelve, se diferencia). Confundirlas "
                "hace que el pronóstico a largo plazo diverja."),
        intuicion=("Descompone la serie en tendencia + paseo aleatorio + ruido. Si el paseo aleatorio tiene varianza "
                   "cero, la serie es estacionaria. Mide cuánto se acumulan los residuos: si las sumas parciales crecen "
                   "mucho, hay una deriva escondida."),
        formulas=[
            (r"y_t=\xi t+r_t+\varepsilon_t,\qquad r_t=r_{t-1}+u_t,\qquad H_0:\sigma_u^2=0",
             "Bajo H₀ el componente de paseo aleatorio rₜ es constante: la serie es estacionaria."),
            (r"\text{KPSS}=\frac{1}{n^2\,\hat\sigma^2_{LP}}\sum_{t=1}^{n} S_t^2,\qquad S_t=\sum_{i=1}^{t}\hat e_i",
             "Sₜ son las sumas parciales de los residuos; σ̂²_LP la varianza de largo plazo (Newey-West)."),
        ],
        leyenda="ξ pendiente determinista · rₜ paseo aleatorio · êᵢ residuos de regresar y sobre una constante.",
        como_leer=("p < 0.05 → rechaza estacionariedad. Matriz con el ADF: ADF rechaza y KPSS no → d = 0. ADF no rechaza "
                   "y KPSS sí → d = 1. Ambos rechazan → tendencia determinista o quiebre (revisar QLR). Ninguno rechaza → "
                   "los datos no alcanzan para decidir. Crítico al 5 % (nivel) = 0.463."),
        ejemplo=("Un estadístico de 1.86 contra el crítico de 0.463 rechaza con holgura: la serie deriva. Si el ADF "
                 "tampoco rechazó la raíz unitaria, los dos coinciden: diferenciar una vez."),
        asociaciones=["Es la segunda opinión del ADF.",
                      "El caso 'ambos rechazan' es típico del PBI y de índices de producción con crecimiento estable."],
        donde_falla=["statsmodels recorta el p-valor a [0.01, 0.10]: un 0.10 significa '≥ 0.10'.",
                     "Sobrerechaza con autocorrelación fuerte aunque la serie sea estacionaria."],
        casos=["Dos médicos con criterios opuestos: si los dos dicen 'enfermo', no hay duda."],
    ),
    "phillips_perron": dict(
        titulo="Phillips-Perron",
        modulo="B", guia=["QNT-04 GARCH"], estructura="retorno al equilibrio",
        pregunta="¿Hay raíz unitaria, corrigiendo el ruido sin agregar rezagos?",
        origen=("Peter Phillips y Pierre Perron (1988) propusieron corregir el estadístico de Dickey-Fuller de forma "
                "no paramétrica, con una varianza de largo plazo tipo Newey-West, en vez de agregar rezagos. Así el test "
                "es robusto a autocorrelación y a varianza que cambia sin tener que elegir cuántos rezagos meter."),
        nace=("Si el ADF limpia el ruido agregando más ecuaciones, el PP pesa primero y corrige la balanza después."),
        supply=("Útil en demanda con temporadas de alta y baja volatilidad, donde el ADF puede equivocarse por "
                "heterocedasticidad. Si ADF y PP discrepan, mira la desviación móvil: probablemente la varianza cambia."),
        intuicion="Mismo test que el ADF sin rezagos, con el estadístico t corregido por la autocorrelación del residuo.",
        formulas=[
            (r"Z_t=\sqrt{\tfrac{\hat\gamma_0}{\hat\lambda^2}}\;t_{\hat\gamma}-\frac{\hat\lambda^2-\hat\gamma_0}{2\hat\lambda}\cdot\frac{n\,\operatorname{SE}(\hat\gamma)}{\hat s}",
             "γ̂₀ varianza del residuo, λ̂² varianza de largo plazo. Si no hay autocorrelación, λ̂² = γ̂₀ y Zₜ = t."),
        ],
        leyenda="t_γ̂ el t de Dickey-Fuller simple · ŝ error estándar de la regresión.",
        como_leer="Misma lectura que el ADF: p < 0.05 → estacionaria.",
        ejemplo="Si λ̂² = γ̂₀ (sin autocorrelación), el término de corrección es cero y el PP coincide con el DF simple.",
        asociaciones=["Primo del ADF.", "QNT-04 GARCH modela justamente la varianza que cambia y que el PP tolera."],
        donde_falla=["Distorsiones de tamaño grandes con autocorrelación MA negativa.", "Igual de ciego que el ADF ante quiebres."],
        casos=[],
    ),
    "hurst": dict(
        titulo="Exponente de Hurst (R/S)",
        modulo="B", guia=["QNT-06 Hurst", "PHY-03 Hooke"], estructura="memoria larga",
        pregunta="¿Lo que pasó hace mucho todavía influye, o la serie olvida rápido?",
        origen=("Harold Edwin Hurst, hidrólogo británico, pasó más de 60 años midiendo el Nilo (los egipcios lo llamaron "
                "'Abu Nil', el padre del Nilo). Debía dimensionar la represa de Asuán: ¿qué tan grande tiene que ser el "
                "embalse para cubrir años secos seguidos? Encontró en 1951 que los años de crecida venían en rachas, y "
                "que el rango del caudal acumulado crecía como n^0.73, no como n^0.5 que predice el azar. Mandelbrot "
                "formalizó después la idea con el movimiento browniano fraccionario."),
        nace=("El embalse del Nilo: si los años secos vienen en rachas, el embalse tiene que ser mucho más grande que "
              "si llegaran al azar. H mide cuánto se agrupan las rachas."),
        supply=("El stock de seguridad clásico escala con √L (H = 0.5). Con memoria larga escala con L^H: a lead time "
                "de 9 meses y H = 0.75 el buffer necesario es 73 % mayor que el clásico (ejemplo de la Guía, QNT-06). "
                "H < 0.4 indica reversión a la media: los picos se compensan rápido."),
        intuicion=("Se parte la serie en bloques de tamaño n, en cada bloque se mide el rango de las desviaciones "
                   "acumuladas (R) y se divide por la desviación (S). Si R/S crece como n^H, H es la pendiente en escala log-log."),
        formulas=[
            (r"R(n)=\max_{k\le n}\sum_{i=1}^{k}(x_i-\bar x)-\min_{k\le n}\sum_{i=1}^{k}(x_i-\bar x)\qquad \mathbb{E}\!\left[\tfrac{R(n)}{S(n)}\right]\sim c\,n^{H}",
             "R es el rango del 'embalse' acumulado en n períodos; S su desviación."),
            (r"\log\tfrac{R}{S}=\log c+H\log n\qquad \operatorname{Var}\!\Big(\sum_{t=1}^{L}y_t\Big)\propto L^{2H}\qquad SS=z\,\sigma\,L^{H}",
             "H es la pendiente del gráfico log-log. La varianza acumulada en el lead time escala con L^{2H}."),
        ],
        leyenda="xᵢ incrementos de la serie · n tamaño del bloque · H exponente · L lead time en períodos.",
        como_leer=("H ≈ 0.5 → sin memoria (paseo aleatorio en los incrementos). H > 0.65 → persistencia, considerar "
                   "ARFIMA y SS = zσL^H. H < 0.4 → reversión a la media. Spec v5 B."),
        ejemplo=("Con σ = 100, z = 1.65 y L = 9: SS clásico = 1.65·100·9^0.5 = 495. Con H = 0.75: 1.65·100·9^0.75 = 857. "
                 "La diferencia, 362 unidades, es lo que el SS clásico deja descubierto."),
        asociaciones=["QNT-06 Hurst del repo quant: mismo cálculo sobre demanda con ARFIMA.",
                      "QNT-05 HAR-RV: otra forma de modelar memoria a varias escalas (diaria, semanal, mensual).",
                      "Estructura 'memoria larga' de la Guía: tráfico de internet fractal, latido cardíaco."],
        donde_falla=["El R/S está sesgado hacia arriba en muestras cortas; el DFA es más robusto.",
                     "Una tendencia o un quiebre inflan H: por eso se calcula sobre los incrementos.",
                     "Con n < 100 el intervalo de H es ancho: 0.55 y 0.65 no son distinguibles."],
        casos=["El Nilo: H ≈ 0.7, la razón de que Asuán sea tan grande.",
               "Tráfico de internet (1994): las ráfagas se ven iguales al segundo y a la hora: fractal.",
               "El latido sano tiene memoria larga; su pérdida es señal de enfermedad."],
    ),
    "qlr": dict(
        titulo="QLR / sup-F · quiebre estructural",
        modulo="B", guia=["DS-02 Changepoint", "QNT-03 HMM"], estructura="retorno al equilibrio",
        pregunta="¿Hubo un momento en que la serie cambió de reglas (nivel o pendiente)?",
        origen=("Gregory Chow (1960) propuso probar si los coeficientes de una regresión cambian en una fecha conocida. "
                "Richard Quandt (1960) se preguntó qué hacer si la fecha es desconocida: probar todas y quedarse con la "
                "mayor F. El problema es que el máximo de muchas F no sigue una F; Donald Andrews (1993) tabuló sus "
                "valores críticos, recortando el 15 % de cada extremo."),
        nace=("Revisar un río antes y después de construir una represa: ¿cambió el caudal medio? Si no sabes cuándo se "
              "construyó, pruebas cada año posible y te quedas con el que mejor separa el antes del después."),
        supply=("COVID, el cambio de un distribuidor, una nueva planta o la pérdida de un cliente grande parten la "
                "historia. Entrenar un modelo con los dos regímenes mezclados promedia dos realidades: el pronóstico "
                "no sirve para ninguna. Si hay quiebre: entrenar desde la fecha del quiebre o usar una dummy."),
        intuicion=("Para cada fecha candidata τ se ajusta un modelo con coeficientes distintos antes y después, y se "
                   "mide cuánto baja el error (F). La curva de F a lo largo del tiempo tiene un pico en la fecha más "
                   "probable del quiebre. Aquí se calcula sobre las diferencias si la serie tiene raíz unitaria, porque "
                   "sobre un paseo aleatorio el sup-F da quiebres falsos."),
        formulas=[
            (r"F(\tau)=\frac{\left(SSR_{r}-SSR_{u}(\tau)\right)/k}{SSR_{u}(\tau)/(n-2k)}",
             "SSR_r: error del modelo sin quiebre. SSR_u(τ): error con coeficientes distintos antes y después de τ."),
            (r"\sup F=\max_{\tau\in[0.15n,\;0.85n]}F(\tau)",
             "Se recorta 15 % en cada borde. Críticos de Andrews: 8.68 (5 %) con 1 parámetro, 12.16 con 2."),
        ],
        leyenda="τ fecha candidata · k parámetros que pueden cambiar · n tamaño de la muestra.",
        como_leer="sup F > crítico de Andrews → hay quiebre en la fecha del máximo. La curva muestra si el pico es nítido o una meseta.",
        ejemplo=("Si SSR_r = 120, SSR_u = 100, k = 1, n = 102: F = (20/1)/(100/100) = 20 > 8.68 → quiebre."),
        asociaciones=["DS-02 Changepoint (PELT, BOCPD) del repo de DS: detecta varios quiebres, no solo uno.",
                      "QNT-03 HMM: si los regímenes se alternan y vuelven, no es un quiebre sino un cambio de estado.",
                      "Perron (1989): un quiebre no modelado hace que el ADF vea raíz unitaria donde no la hay."],
        donde_falla=["Solo detecta el quiebre más fuerte; para varios, PELT o Bai-Perron.",
                     "Cerca de los bordes (primer y último 15 %) no ve nada.",
                     "Sobre una serie con raíz unitaria en niveles da falsos positivos: por eso aquí corre sobre diferencias."],
        casos=["COVID en las series de producción: el quiebre más nítido de la década.",
               "Shewhart en Bell Labs (1920s): las cartas de control nacieron para detectar que el proceso cambió."],
    ),
    # ───────────────────────────── C · Distribución ─────────────────────────────
    "shapiro": dict(
        titulo="Shapiro-Wilk",
        modulo="C", guia=["FND-05 Laplace", "QNT-07 EVT"], estructura="incertidumbre honesta",
        pregunta="¿Los datos son compatibles con una campana de Gauss?",
        origen=("Samuel Shapiro y Martin Wilk (1965) construyeron el test comparando los datos ordenados con los que "
                "esperaríamos de una Normal. Es el test de normalidad con mayor potencia para muestras pequeñas y medianas."),
        nace=("Alinear a 50 personas por estatura y comparar con la fila que daría una Normal perfecta: si las "
              "distancias entre vecinos son las esperadas, la muestra es normal."),
        supply=("La fórmula clásica de stock de seguridad SS = z·σ·√L supone demanda Normal. Si se rechaza la "
                "normalidad, el z de 1.65 no garantiza el 95 %: el servicio real puede ser 90 % o menos. Hay que usar "
                "percentiles empíricos u otra distribución."),
        intuicion="W es la correlación al cuadrado entre los datos ordenados y los cuantiles normales esperados. W = 1 es Normal perfecta.",
        formulas=[
            (r"W=\frac{\left(\sum_{i=1}^{n}a_i\,y_{(i)}\right)^2}{\sum_{i=1}^{n}(y_i-\bar y)^2}",
             "a_i: pesos derivados de las medias y covarianzas de los estadísticos de orden de una Normal."),
        ],
        leyenda="y₍ᵢ₎ el i-ésimo dato ordenado · aᵢ coeficientes tabulados de Shapiro-Wilk.",
        como_leer="H₀ = Normal. p < 0.05 → no es Normal. W cerca de 1 con p pequeño en muestras grandes = desvío leve pero real.",
        ejemplo="W = 0.99 con n = 300 puede rechazar: con mucha muestra cualquier desvío es 'significativo'. Mira el Q-Q.",
        asociaciones=["FND-05 Laplace: el TLC explica por qué los totales tienden a la Normal y los SKUs individuales no.",
                      "QNT-07 EVT: cuando se rechaza por colas, la cola se modela aparte."],
        donde_falla=["Con n grande rechaza desvíos irrelevantes; con n chico no detecta nada.",
                     "No dice en qué falla (cola, asimetría, bimodalidad): para eso Q-Q y Jarque-Bera."],
        casos=[],
    ),
    "anderson": dict(
        titulo="Anderson-Darling",
        modulo="C", guia=["QNT-07 EVT"], estructura="incertidumbre honesta",
        pregunta="¿Las colas de la demanda son las de una Normal?",
        origen=("Theodore Anderson y Donald Darling (1952) modificaron el test de Kolmogorov-Smirnov dándole más peso a "
                "las colas. Kolmogorov mira la mayor distancia entre la distribución empírica y la teórica, que casi "
                "siempre está en el centro; Anderson-Darling divide por F(1−F), que es pequeño en los extremos."),
        nace=("Un inspector de calidad que revisa más los bordes de la pieza que el centro, porque ahí se rompe."),
        supply=("El stock de seguridad vive en la cola derecha. Un test que mira el centro puede aprobar una "
                "distribución que subestima los picos. Anderson-Darling es el test que importa para el SS."),
        intuicion="Integra la distancia al cuadrado entre la distribución empírica y la Normal, ponderada para que las colas pesen más.",
        formulas=[
            (r"A^2=-n-\frac1n\sum_{i=1}^{n}(2i-1)\left[\ln F(y_{(i)})+\ln\left(1-F(y_{(n+1-i)})\right)\right]",
             "F es la acumulada Normal con la media y desviación de la muestra."),
        ],
        leyenda="F(·) distribución acumulada teórica · y₍ᵢ₎ datos ordenados.",
        como_leer="A² mayor que el crítico al 5 % → se rechaza la Normal. Se reporta el crítico junto al estadístico.",
        ejemplo="A² = 2.1 contra un crítico de 0.75: las colas no son normales. Mira la cola derecha del Q-Q.",
        asociaciones=["QNT-07 EVT: si las colas fallan, la GPD modela solo la cola."],
        donde_falla=["Mismo problema de tamaño que Shapiro: con n grande rechaza todo."],
        casos=[],
    ),
    "jarque_bera": dict(
        titulo="Jarque-Bera",
        modulo="C", guia=["FND-05 Laplace", "QNT-07 EVT"], estructura="incertidumbre honesta",
        pregunta="¿La asimetría y las colas son las de una Normal?",
        origen=("Carlos Jarque y Anil Bera (1980, 1987) propusieron un test que solo mira dos números: asimetría y "
                "curtosis. Nació en econometría para revisar los residuos de una regresión."),
        nace="Revisar solo la simetría y el grosor de las colas, sin mirar toda la forma.",
        supply=("Asimetría positiva (picos de demanda) y curtosis alta (eventos raros grandes) son las dos razones por "
                "las que z·σ queda corto. JB dice cuál de las dos pesa más."),
        intuicion="Suma la asimetría al cuadrado y el exceso de curtosis al cuadrado, escalados por n. Bajo normalidad sigue una χ² con 2 grados.",
        formulas=[
            (r"JB=\frac{n}{6}\left(S^2+\frac{(K-3)^2}{4}\right)\ \sim\ \chi^2_2",
             "S asimetría, K curtosis (la Normal tiene K = 3). El crítico al 5 % es 5.99."),
        ],
        leyenda="S asimetría · K curtosis de Pearson · n tamaño de la muestra.",
        como_leer="JB > 5.99 (p < 0.05) → asimetría o colas no normales. Mira cuál término domina.",
        ejemplo="n = 200, S = 0.5, K = 6: JB = 33.3·(0.25 + 2.25) = 83.3. La curtosis aporta el 90 %: el problema son las colas.",
        asociaciones=["QNT-07 EVT: curtosis > 5 activa la ruta de la GPD."],
        donde_falla=["Asintótico: con n < 50 su p-valor no es confiable.", "Ciego a la bimodalidad (dos jorobas con S = 0 y K normal)."],
        casos=[],
    ),
    "qq": dict(
        titulo="Gráfico Q-Q",
        modulo="C", guia=["QNT-07 EVT"], estructura="incertidumbre honesta",
        pregunta="¿Dónde exactamente se separa la demanda de la Normal?",
        origen=("Martin Wilk y Ram Gnanadesikan (1968), en Bell Labs, formalizaron el gráfico cuantil-cuantil: poner "
                "los cuantiles de los datos contra los de la distribución teórica. Si coinciden, los puntos caen sobre una recta."),
        nace="Comparar dos reglas puestas lado a lado: si las marcas coinciden, miden lo mismo.",
        supply=("Si los puntos de la derecha se despegan hacia arriba, la demanda alta es más alta de lo que la Normal "
                "cree: el SS por z·σ se queda corto justo donde importa."),
        intuicion="Cada punto es (cuantil normal esperado, dato observado). Una recta es la Normal; una curva en S es colas pesadas; una curva cóncava es asimetría.",
        formulas=[(r"\left(\Phi^{-1}\!\left(\tfrac{i-0.5}{n}\right),\ y_{(i)}\right),\quad i=1,\dots,n",
                   "Φ⁻¹ es el cuantil de la Normal estándar.")],
        leyenda="Φ⁻¹ inversa de la acumulada normal · y₍ᵢ₎ dato ordenado.",
        como_leer="Recta → Normal. Extremos que se despegan → colas pesadas. Curva → asimetría. Escalón → valores repetidos o ceros.",
        ejemplo="",
        asociaciones=["Es la vista gráfica de Shapiro y Anderson."],
        donde_falla=["Es visual: dos personas pueden leerlo distinto. Por eso va con los tests."],
        casos=[],
    ),
    "aic": dict(
        titulo="Ajuste de distribuciones por AIC",
        modulo="C", guia=["FND-01 Bayes", "FND-03 Shannon"], estructura="incertidumbre honesta",
        pregunta="Si no es Normal, ¿qué forma tiene?",
        origen=("Hirotugu Akaike (1973) conectó la máxima verosimilitud con la teoría de la información: el AIC estima "
                "la pérdida de información (divergencia de Kullback-Leibler) de usar un modelo en vez de la realidad, "
                "penalizando cada parámetro extra."),
        nace="Elegir el mapa más útil: el más detallado no siempre es el mejor si agrega calles que no existen.",
        supply=("Si gana la Log-normal, el SS se calcula sobre log(y) y se transforma de vuelta. Si gana la Gamma, se "
                "usa su percentil. La elección cambia el SS al 95 % sin cambiar los datos."),
        intuicion="Cada distribución se ajusta por máxima verosimilitud; el AIC premia el ajuste y castiga la complejidad. Gana el menor.",
        formulas=[(r"AIC=2k-2\ln\hat L",
                   "k parámetros, L̂ verosimilitud máxima. Diferencias de AIC > 2 son relevantes; > 10, decisivas.")],
        leyenda="k parámetros de la distribución · L̂ verosimilitud evaluada en el óptimo.",
        como_leer="Menor AIC gana. Compara Normal, Log-normal y Gamma sobre los valores positivos.",
        ejemplo="Normal 1520, Log-normal 1498, Gamma 1501: gana la Log-normal por 3 puntos sobre la Gamma: diferencia relevante pero no decisiva.",
        asociaciones=["FND-03 Shannon: el AIC es una estimación de entropía relativa.",
                      "FND-01 Bayes: el BIC es su primo bayesiano y penaliza más."],
        donde_falla=["Elige la mejor de las candidatas, aunque todas sean malas.", "Solo valores positivos para Log-normal y Gamma."],
        casos=[],
    ),
    "evt": dict(
        titulo="EVT · Pareto generalizada (picos sobre umbral)",
        modulo="C", guia=["QNT-07 Quantile + EVT"], estructura="incertidumbre honesta",
        pregunta="¿Qué tan grande puede ser el pico que viene una vez cada 100 períodos?",
        origen=("Fisher y Tippett (1928) demostraron que los máximos de muchas observaciones solo pueden tomar tres "
                "formas límite; Gnedenko lo probó con rigor en 1943. Emil Gumbel lo aplicó a crecidas de ríos (1958). "
                "Tras la inundación de 1953 en Holanda, el Plan Delta dimensionó diques para eventos de 1 en 10.000 "
                "años con esta teoría. Pickands (1975) y Balkema-de Haan (1974) mostraron que los excesos sobre un umbral "
                "alto siguen una Pareto generalizada: la base del método 'picos sobre umbral'."),
        nace=("El dique holandés: no importa la altura media del mar, importa la marea de tormenta que llega una vez en "
              "un siglo. Se modela solo la cola."),
        supply=("El stock de seguridad al 99 % vive en la cola. La Normal la subestima cuando la curtosis es alta. La "
                "GPD estima el cuantil 99 usando solo los excesos sobre el p90, que es donde está la información."),
        intuicion=("Por encima de un umbral alto, la forma de los excesos es universal y la describe un solo parámetro "
                   "de forma ξ. ξ > 0: cola pesada (Pareto). ξ = 0: cola exponencial. ξ < 0: hay un techo."),
        formulas=[
            (r"G_{\xi,\beta}(x)=1-\left(1+\xi\frac{x}{\beta}\right)^{-1/\xi},\qquad x=y-u>0",
             "Distribución de los excesos sobre el umbral u."),
            (r"\hat q_p=u+\frac{\hat\beta}{\hat\xi}\left[\left(\frac{1-p}{k/n}\right)^{-\hat\xi}-1\right]",
             "Cuantil al nivel p (aquí 0.99). k excesos sobre u entre n observaciones."),
        ],
        leyenda="u umbral (p90) · ξ forma de la cola · β escala · k/n fracción de datos sobre el umbral.",
        como_leer=("Spec v5 C: curtosis > 5 → SS = cuantil 99 de la GPD. Compáralo con μ + 2.33σ: si la GPD da más, la "
                   "Normal te deja expuesto en la cola."),
        ejemplo=("u = 100, β̂ = 20, ξ̂ = 0.2, k/n = 0.10: q₀.₉₉ = 100 + 100·[(0.1)^(−0.2) − 1] = 100 + 100·0.585 = 158.5."),
        asociaciones=["QNT-07 del repo quant: EVT + regresión cuantílica sobre demanda.",
                      "DS-07 Supervivencia: EVT es la cola de la magnitud; supervivencia, la cola del tiempo."],
        donde_falla=["Pocos excesos (< 15) → ξ inestable; aquí no se ajusta.",
                     "El resultado depende del umbral elegido.", "Supone excesos independientes; los clusters lo sesgan."],
        casos=["La crecida de 100 años.", "Los récords olímpicos y su techo (ξ < 0).", "Las pérdidas de un seguro (ξ > 0)."],
    ),
    "cuantil": dict(
        titulo="SS cuantílico (Q90 − Q50) y newsvendor",
        modulo="C", guia=["QNT-07 Quantile + EVT"], estructura="incertidumbre honesta",
        pregunta="¿Cuánto colchón hace falta sin suponer ninguna distribución?",
        origen=("Roger Koenker y Gilbert Bassett (1978) generalizaron la regresión de la media a cualquier cuantil con "
                "la pérdida pinball. En inventarios, el problema del canillita (newsvendor, Arrow-Harris-Marschak 1951) "
                "ya decía que la cantidad óptima es un cuantil de la demanda, no su media."),
        nace=("El canillita que compra periódicos al amanecer: si compra de más pierde lo que sobra, si compra de menos "
              "pierde ventas. La cantidad óptima es el cuantil Cu/(Cu+Co) de la demanda."),
        supply=("El SS = Q90 − Q50 es el colchón que cubre 9 de cada 10 períodos sin suponer forma. Si quiebre cuesta "
                "4 veces más que sobrestock, el cuantil óptimo es 4/5 = 80 %."),
        intuicion="La pérdida pinball castiga distinto los errores por arriba y por abajo; minimizarla da el cuantil.",
        formulas=[
            (r"\rho_\tau(u)=u\,(\tau-\mathbb{1}\{u<0\})\qquad \hat Q(\tau)=\arg\min_q\sum_t\rho_\tau(y_t-q)",
             "Pinball: con τ = 0.9, un faltante pesa 9 veces más que un sobrante."),
            (r"\tau^*=\frac{C_u}{C_u+C_o}\qquad SS_{90}=\hat Q(0.9)-\hat Q(0.5)",
             "Cu costo de faltar, Co costo de sobrar."),
        ],
        leyenda="τ cuantil objetivo · 𝟙 indicadora · Cu, Co costos unitarios.",
        como_leer="Si Q90 − Q50 es muy distinto de 1.28σ, la Normal no describe bien la mitad alta de la demanda.",
        ejemplo="Q50 = 100, Q90 = 140: SS = 40. Con la Normal y σ = 20 sería 1.28·20 = 25.6: la Normal deja 14 unidades sin cubrir.",
        asociaciones=["QNT-07 regresión cuantílica.", "DS-04 Conformal: intervalos con cobertura garantizada, otra forma de no suponer forma."],
        donde_falla=["El cuantil empírico necesita datos: con n = 30, el p95 es el segundo valor más alto.",
                     "Es por período; a lead time L hay que agregar la demanda de L períodos."],
        casos=["El canillita.", "Overbooking en aerolíneas: venden más asientos de los que hay, al cuantil óptimo."],
    ),
    # ───────────────────────────── D · Estructura temporal ─────────────────────────────
    "acf_pacf": dict(
        titulo="ACF y PACF · la huella de la memoria",
        modulo="D", guia=["PHY-03 Hooke", "FND-04 Gauss"], estructura="retorno al equilibrio",
        pregunta="¿Cuántos períodos atrás sigue importando el pasado, y de qué forma?",
        origen=("Udny Yule (1927) estudió las manchas solares y propuso que cada año depende linealmente de los "
                "anteriores: inventó el modelo autorregresivo y la idea de autocorrelación. Gilbert Walker (1931) lo "
                "extendió. Box y Jenkins (1970) convirtieron el ACF y el PACF en un procedimiento de identificación: "
                "cada patrón de barras corresponde a un tipo de modelo."),
        nace=("Un péndulo golpeado al azar (la imagen de Yule): su posición hoy depende de la de ayer y anteayer, "
              "aunque los golpes sean aleatorios."),
        supply=("Si la demanda de esta semana se parece a la de la semana pasada (ACF lag 1 alto), un modelo con "
                "memoria (ARIMA, ETS) le gana al promedio. Un pico en el lag 12 o 52 es estacionalidad: hay que "
                "modelarla o el pronóstico llega tarde a cada temporada."),
        intuicion=("El ACF mide la correlación con el pasado a k períodos, incluyendo efectos indirectos. El PACF mide "
                   "solo el efecto directo, descontando los rezagos intermedios."),
        formulas=[
            (r"\hat\rho_k=\frac{\sum_{t=k+1}^{n}(y_t-\bar y)(y_{t-k}-\bar y)}{\sum_{t=1}^{n}(y_t-\bar y)^2}\qquad \text{banda}=\pm\frac{1.96}{\sqrt n}",
             "Autocorrelación al rezago k. Las barras fuera de la banda son memoria real (Bartlett)."),
            (r"\phi_{kk}=\operatorname{Corr}\!\left(y_t,\,y_{t-k}\mid y_{t-1},\dots,y_{t-k+1}\right)",
             "Autocorrelación parcial: el último coeficiente de un AR(k)."),
        ],
        leyenda="k rezago · ρ̂ₖ autocorrelación · φₖₖ autocorrelación parcial.",
        como_leer=("Reglas Box-Jenkins (spec v5 D): ACF decae lento y PACF corta en p → AR(p). ACF corta en q y PACF "
                   "decae → MA(q). Ambas decaen → ARMA. ACF no decae → no estacionaria (diferenciar). Pico en el lag m → estacional."),
        ejemplo="Un AR(1) con φ = 0.8 tiene ACF 0.8, 0.64, 0.51… (decae geométrico) y PACF 0.8, 0, 0… (corta en 1).",
        asociaciones=["PHY-03 Hooke: el decaimiento geométrico del ACF es el mismo φᵏ del resorte amortiguado.",
                      "FND-04 Gauss: el PACF se estima por mínimos cuadrados (Yule-Walker)."],
        donde_falla=["Con tendencia, el ACF no decae y oculta todo lo demás: diferenciar antes.",
                     "Con 5 % de nivel, 1 de cada 20 barras sale de la banda por azar."],
        casos=["Las manchas solares de Yule: ciclo de ~11 años.", "El péndulo golpeado al azar."],
    ),
    "ljung_box": dict(
        titulo="Ljung-Box",
        modulo="D", guia=["QNT-10 Backtesting"], estructura="retorno al equilibrio",
        pregunta="¿Queda algún patrón en la serie, o es ruido puro?",
        origen=("George Box y David Pierce (1970) propusieron sumar las autocorrelaciones al cuadrado para probar de "
                "una vez si hay memoria en los primeros h rezagos. Greta Ljung y Box (1978) corrigieron el estadístico "
                "para muestras pequeñas."),
        nace="En vez de revisar cada barra del ACF por separado, se pesan todas juntas en una balanza.",
        supply=("Si los residuos de tu modelo pasan Ljung-Box, el modelo extrajo todo el patrón. Si no pasan, hay "
                "memoria que el modelo no usa: el pronóstico se puede mejorar. Sobre la serie original, si no hay "
                "autocorrelación, ningún modelo le gana al promedio."),
        intuicion="Suma ponderada de autocorrelaciones al cuadrado. Bajo ruido blanco sigue una χ² con h grados.",
        formulas=[(r"Q=n(n+2)\sum_{k=1}^{h}\frac{\hat\rho_k^2}{n-k}\ \sim\ \chi^2_h",
                   "h rezagos (aquí 10). Crítico al 5 % con h = 10: 18.31.")],
        leyenda="ρ̂ₖ autocorrelación al rezago k · h número de rezagos probados.",
        como_leer="p < 0.05 → hay memoria aprovechable. p ≥ 0.05 → ruido blanco: un promedio o un naive bastan.",
        ejemplo="n = 100, ρ̂₁ = 0.3 y los demás 0: Q = 100·102·0.09/99 = 9.3 < 18.31 → no rechaza con h = 10, aunque el lag 1 solo sí sería significativo. Elegir h importa.",
        asociaciones=["QNT-10 Backtesting: los residuos del ganador deberían pasar Ljung-Box."],
        donde_falla=["Diluye un solo rezago fuerte entre muchos débiles.", "Sobre la serie en niveles con tendencia rechaza siempre."],
        casos=[],
    ),
    "stl": dict(
        titulo="STL · descomposición estacional por LOESS",
        modulo="D", guia=["PHY-01 Fourier / STL"], estructura="diagonalización",
        pregunta="¿Cuánto de la serie es tendencia, cuánto es ritmo estacional y cuánto es ruido?",
        origen=("La descomposición en tendencia, estación y residuo es la base del ajuste estacional oficial (método "
                "X-11 de la Oficina del Censo de EE. UU., 1965). Robert Cleveland y colegas (1990), en Bell Labs, la "
                "hicieron robusta con regresiones locales (LOESS): STL. Wang, Smith y Hyndman (2006) definieron las "
                "medidas de fuerza Fs y Ft, entre 0 y 1."),
        nace=("Un tamiz de tres bandejas: la arena gruesa (tendencia) queda arriba, la media (estacionalidad) en "
              "medio, el polvo fino (residuo) cae al fondo. Fourier descompuso el calor en ondas (PHY-01); STL hace "
              "lo mismo con la demanda, sin suponer que las ondas son senos."),
        supply=("Fs > 0.6 → la estacionalidad es fuerte: el modelo tiene que tener componente estacional (Holt-"
                "Winters, SARIMA) y el plan de capacidad tiene que anticipar el pico. Ft alto → la tendencia domina: "
                "un promedio histórico subestima. El residuo es lo que el SS tiene que cubrir."),
        intuicion="Fs compara la varianza del residuo con la de estación + residuo: si quitar la estación reduce mucho la varianza, la estación es fuerte.",
        formulas=[
            (r"y_t=T_t+S_t+R_t", "Aditiva: tendencia + estacional + residuo."),
            (r"F_S=\max\!\left(0,\;1-\frac{\operatorname{Var}(R_t)}{\operatorname{Var}(S_t+R_t)}\right)\qquad F_T=\max\!\left(0,\;1-\frac{\operatorname{Var}(R_t)}{\operatorname{Var}(T_t+R_t)}\right)",
             "Fuerza estacional y de tendencia (Wang, Smith y Hyndman 2006)."),
        ],
        leyenda="Tₜ tendencia (LOESS lento) · Sₜ estacional (LOESS por sub-serie de cada mes/semana) · Rₜ residuo.",
        como_leer="Spec v5 D: Fs < 0.3 débil, 0.3–0.6 moderada, > 0.6 fuerte. Lo mismo para Ft.",
        ejemplo="Var(R) = 20, Var(S + R) = 100 → Fs = 0.80: el 80 % de la variación no tendencial es ritmo estacional.",
        asociaciones=["PHY-01 Fourier del repo de física: STL y wavelets sobre demanda.",
                      "Periodograma: confirma qué período domina antes de fijar m en STL."],
        donde_falla=["Supone un solo período estacional; con varios (semana y año) hace falta MSTL o TBATS.",
                     "Aditiva: si la amplitud estacional crece con el nivel, aplicar log antes."],
        casos=["Ritmo circadiano (Guía PHY-01).", "El CO₂ de Mauna Loa: tendencia + ciclo anual de las plantas."],
    ),
    "periodograma": dict(
        titulo="Periodograma (FFT)",
        modulo="D", guia=["PHY-01 Fourier"], estructura="diagonalización",
        pregunta="¿Qué ritmos (períodos) concentran la energía de la serie?",
        origen=("Joseph Fourier (1822) mostró que cualquier función se puede escribir como suma de ondas para resolver "
                "la ecuación del calor. Arthur Schuster (1898) inventó el periodograma para buscar 'periodicidades "
                "ocultas' en manchas solares y terremotos. Cooley y Tukey (1965) publicaron la FFT, que lo hizo "
                "instantáneo y es uno de los algoritmos más importantes del siglo XX."),
        nace=("Un prisma que separa la luz blanca en colores: el periodograma separa la demanda en ritmos y dice cuánta "
              "energía tiene cada uno."),
        supply=("Si aparecen dos picos (52 semanas y 4 semanas), hay estacionalidad múltiple: Prophet, TBATS o MSTL "
                "(spec v5 D). Si no hay picos, no hay ritmo que modelar."),
        intuicion="Correlaciona la serie con senos y cosenos de cada frecuencia; la potencia es cuánto se parece a esa onda.",
        formulas=[(r"I(f_j)=\frac1n\left|\sum_{t=1}^{n}y_t\,e^{-2\pi i f_j t}\right|^2,\qquad f_j=\frac jn,\quad \text{período}=\frac1{f_j}",
                   "Potencia a la frecuencia fⱼ. Nyquist: no se ven períodos menores a 2.")],
        leyenda="fⱼ frecuencia (ciclos por período) · I potencia.",
        como_leer="El pico más alto da el período dominante. Picos en m y m/2 son armónicos de la misma estación.",
        ejemplo="En consumo semanal, un pico en 52 con 50 % de la energía: la estación anual explica la mitad del movimiento.",
        asociaciones=["PHY-01 Fourier.", "PHY-05 Difusión: en el dominio de Fourier, el calor apaga primero las frecuencias altas."],
        donde_falla=["Fuga espectral: un período que no cabe entero en la muestra reparte su energía.",
                     "Con tendencia, la energía se acumula en frecuencias bajas: se calcula sin tendencia."],
        casos=["El afinador de guitarra.", "JPEG: comprimir es tirar las frecuencias altas."],
    ),
    "arch": dict(
        titulo="ARCH · test de Engle",
        modulo="D", guia=["QNT-04 GARCH", "QNT-05 HAR-RV"], estructura="memoria larga",
        pregunta="¿La volatilidad viene en rachas?",
        origen=("Robert Engle (1982), estudiando la inflación del Reino Unido, propuso que la varianza de hoy depende de "
                "los errores al cuadrado de ayer: ARCH. Su test LM es una regresión de los residuos al cuadrado contra "
                "sus rezagos. Tim Bollerslev (1986) lo generalizó a GARCH. Engle recibió el Nobel en 2003."),
        nace=("La turbulencia en un avión: después de un sacudón, el siguiente es más probable. La calma también "
              "viene en rachas."),
        supply=("Si la demanda alterna períodos tranquilos y agitados, un SS fijo sobra en calma y falta en la "
                "tormenta. Con ARCH significativo, SS dinámico = z·σₜ con σₜ de un GARCH (módulo 04)."),
        intuicion="Si los errores grandes al cuadrado predicen errores grandes al cuadrado, la varianza tiene memoria.",
        formulas=[
            (r"\hat\varepsilon_t^2=\alpha_0+\sum_{i=1}^{q}\alpha_i\,\hat\varepsilon_{t-i}^2+u_t\qquad LM=nR^2\sim\chi^2_q",
             "Test LM de Engle sobre los residuos."),
            (r"\sigma_t^2=\omega+\alpha\,\varepsilon_{t-1}^2+\beta\,\sigma_{t-1}^2\qquad \bar\sigma^2=\frac{\omega}{1-\alpha-\beta}",
             "GARCH(1,1): α + β es la persistencia; σ̄² la varianza de largo plazo a la que vuelve."),
        ],
        leyenda="ε̂ₜ residuo · q rezagos · ω, α, β parámetros GARCH.",
        como_leer="p < 0.05 → clusters de volatilidad → SS dinámico. Mira el ACF de los residuos al cuadrado.",
        ejemplo="α = 0.1, β = 0.85: persistencia 0.95, un shock de volatilidad tarda ln 0.5/ln 0.95 ≈ 13.5 períodos en disiparse a la mitad.",
        asociaciones=["QNT-04 GARCH del repo quant: SS dinámico.",
                      "QNT-05 HAR-RV: memoria de volatilidad en 3 horizontes.",
                      "PHY-03 Hooke: la varianza también vuelve a su equilibrio, ω/(1 − α − β)."],
        donde_falla=["Un quiebre de nivel no modelado parece ARCH.", "Necesita muchos datos (n > 200) para estimar GARCH bien."],
        casos=["Réplicas de un terremoto (Omori).", "Tráfico: un choque genera más frenazos."],
    ),
    # ───────────────────────────── F · Outliers ─────────────────────────────
    "mad": dict(
        titulo="Z modificado con MAD",
        modulo="F", guia=["DS-09 Anomaly"], estructura="incertidumbre honesta",
        pregunta="¿Qué puntos son demasiado raros para ser demanda normal?",
        origen=("Frank Hampel (1974) estudió cuánto mueve un solo dato a un estimador (la función de influencia) y "
                "promovió la mediana de las desviaciones absolutas (MAD) como medida robusta. Iglewicz y Hoaglin (1993) "
                "propusieron el z modificado con el umbral 3.5."),
        nace=("El z clásico se mide con la media y la desviación, que el propio outlier infla: es como pedirle al "
              "sospechoso que defina qué es sospechoso. La mediana y la MAD no se dejan mover."),
        supply=("Un pedido extraordinario (licitación, error de digitación, quiebre de stock que sale como cero) "
                "distorsiona el modelo y el SS. Detectarlo permite decidir: error → imputar; evento conocido → "
                "dummy; desconocido → preguntar al comercial antes de borrar."),
        intuicion="Distancia a la mediana medida en MADs. 0.6745 hace que, bajo normalidad, sea comparable con un z.",
        formulas=[(r"M_i=\frac{0.6745\,(y_i-\tilde y)}{\operatorname{MAD}},\qquad \operatorname{MAD}=\operatorname{mediana}\left(|y_i-\tilde y|\right),\qquad |M_i|>3.5",
                   "ỹ mediana. 0.6745 = cuantil 75 % de la Normal.")],
        leyenda="ỹ mediana · MAD mediana de las desviaciones absolutas.",
        como_leer="|M| > 3.5 → outlier. Revisar la fecha antes de tocarlo: un pico de temporada no es error.",
        ejemplo="Datos 10, 11, 12, 10, 50: mediana 11, MAD 1, M(50) = 0.6745·39 = 26.3 → outlier evidente. El z clásico da solo 1.8.",
        asociaciones=["DS-09 Anomaly (Isolation Forest) para outliers multivariados.", "IQR de Tukey: la otra regla robusta."],
        donde_falla=["Si más de la mitad de los datos son ceros, la MAD es 0 y todo parece outlier: aquí se protege.",
                     "No distingue un error de un evento real: eso lo decide el negocio."],
        casos=[],
    ),
    "iqr": dict(
        titulo="Vallas de Tukey (IQR)",
        modulo="F", guia=["DS-09 Anomaly"], estructura="incertidumbre honesta",
        pregunta="¿Qué puntos quedan fuera de las vallas de la caja?",
        origen=("John Tukey, en 'Exploratory Data Analysis' (1977), inventó el diagrama de caja y sus vallas: 1.5 veces "
                "el rango intercuartílico para lo 'afuera', 3 veces para lo 'muy afuera'."),
        nace="La caja contiene la mitad central de los datos; las vallas marcan hasta dónde es razonable alejarse.",
        supply="Con la valla de 3·IQR (la que usa el diagnóstico) solo se marcan los extremos verdaderos, no los picos de temporada.",
        intuicion="No usa la media ni la desviación: solo cuartiles, que un outlier no mueve.",
        formulas=[(r"IQR=Q_3-Q_1\qquad \text{vallas: } \left[Q_1-k\cdot IQR,\;Q_3+k\cdot IQR\right],\quad k=1.5\ (\text{leve}),\ 3\ (\text{extremo})",
                   "")],
        leyenda="Q₁, Q₃ cuartiles 25 % y 75 %.",
        como_leer="Fuera de la valla de 3·IQR → extremo. El diagnóstico marca como outlier lo que MAD o IQR detectan.",
        ejemplo="Q₁ = 90, Q₃ = 110, IQR = 20: vallas extremas [30, 170]. Una semana de 200 es extrema.",
        asociaciones=["QNT-02 Volume Profile: la Value Area al 70 % es un primo del IQR."],
        donde_falla=["En distribuciones muy asimétricas marca demasiado en la cola larga."],
        casos=[],
    ),
    # ───────────────────────────── G · Segmentación ─────────────────────────────
    "syntetos_boylan": dict(
        titulo="Syntetos-Boylan · ADI y CV²",
        modulo="G", guia=["DS-06 Bayesiano jerárquico", "QNT-02 Volume Profile"], estructura="incertidumbre honesta",
        pregunta="¿Qué tipo de demanda es, y qué familia de modelos le corresponde?",
        origen=("John Croston (1972) mostró que el suavizado exponencial falla con repuestos que se piden de vez en "
                "cuando. Aris Syntetos y John Boylan (2005) probaron qué método gana según dos números: cada cuánto "
                "llega una demanda (ADI) y cuánto varía su tamaño (CV²), y fijaron los cortes 1.32 y 0.49 donde cambia el ganador."),
        nace=("Un hospital que clasifica pacientes por tipo de sangre antes de transfundir: el tratamiento compatible "
              "depende de la clase, no del paciente individual."),
        supply=("Smooth → ETS/ARIMA. Erratic → modelos robustos y SS alto. Intermittent → Croston/SBA. Lumpy → "
                "IMAPA/TSB y revisar si conviene tener stock o atender bajo pedido. Es la decisión más barata y la "
                "que más error evita: aplicar ETS a un repuesto lumpy pronostica un poco todos los meses cuando la "
                "realidad es cero o mucho."),
        intuicion="ADI = cada cuántos períodos hay demanda. CV² = qué tan distinto es el tamaño de cada pedido.",
        formulas=[(r"ADI=\frac{n}{\#\{t:y_t>0\}}\qquad CV^2=\left(\frac{s_{y>0}}{\bar y_{y>0}}\right)^2",
                   "Cortes: ADI 1.32, CV² 0.49.")],
        leyenda="n períodos · s, ȳ desviación y media de los tamaños no nulos.",
        como_leer="ADI < 1.32 y CV² < 0.49 Smooth · ADI < 1.32 y CV² ≥ 0.49 Erratic · ADI ≥ 1.32 y CV² < 0.49 Intermittent · ambos altos Lumpy.",
        ejemplo="24 meses con 8 de demanda: ADI = 3. Tamaños 5, 40, 2, 30…: CV² = 0.9 → Lumpy.",
        asociaciones=["Módulo 02 Volume Profile del repo quant: describir la distribución sin suponer forma.",
                      "DS-06 Bayesiano jerárquico: un SKU lumpy con poca historia puede apoyarse en su categoría.",
                      "ABC-XYZ: la otra matriz clásica, por valor y CV."],
        donde_falla=["Los cortes son empíricos (simulaciones de 2005), no leyes.",
                     "Un SKU puede cambiar de cuadrante si se agrega por semana o por mes."],
        casos=["Repuestos de aviones: la industria donde nació el problema."],
    ),
}
