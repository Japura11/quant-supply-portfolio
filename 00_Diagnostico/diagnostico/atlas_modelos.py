"""Atlas de los 30 modelos de la Guía Maestra (Física 5 · Quant 10 · Data Science 10 · Fundamentos 5).

Cada modelo lleva la ficha completa en el formato de la guía y tres metadatos de herramienta:
- dominio: en qué dominio de aplicación del atlas aparece primero (ver atlas.DOMINIOS).
- univariada: "corre" (la app lo calcula sobre tu serie), "parcial" (calcula una parte) o "no" (necesita más datos).
- en_app: clave de la ficha del diagnóstico que lo calcula con tus números, si existe.
- repo: (repositorio, carpeta) donde vive el notebook, o None si la guía lo trae y el repo todavía no.
"""
from __future__ import annotations

FIS = "physics-supply-portfolio"
QNT = "quant-supply-portfolio"
DS = "datascience-supply-portfolio"

MODELOS: dict[str, dict] = {
    # ═════════════════════════════ FÍSICA ═════════════════════════════
    "PHY-01": dict(
        titulo="Fourier · transformada, STL y wavelets", familia="Física", dominio="actividad",
        repo=(FIS, "01_FOURIER"), estructura="diagonalización", univariada="corre", en_app="stl",
        necesita="", origen=("Joseph Fourier presentó en 1807, y publicó en 1822, su teoría analítica del calor: cualquier "
                             "perfil de temperatura se puede escribir como suma de senos y cosenos, y cada onda se apaga a su "
                             "propio ritmo. Lagrange desconfió; dos siglos después, la FFT de Cooley y Tukey (1965) hizo el "
                             "cálculo instantáneo y la transformada se volvió la base del procesamiento de señales."),
        nace="Una barra de metal calentada: el calor se descompone en ondas, y las ondas finas se apagan primero.",
        supply=("La demanda es una suma de ritmos: semanal, mensual, anual. Separarlos dice qué ciclo pesa más, si hay doble "
                "estacionalidad (Prophet/TBATS) y cuánto queda como ruido para el stock de seguridad."),
        intuicion="Toda serie se puede escribir como una suma de ondas; el periodograma dice cuánta energía hay en cada período.",
        formulas=[(r"X(f)=\sum_{t=0}^{n-1}y_t\,e^{-2\pi i f t/n}", "Transformada discreta de Fourier."),
                  (r"y_t=T_t+S_t+R_t", "STL: la versión robusta y local de la misma idea.")],
        como_leer="Período del pico más alto = ciclo dominante. Fs > 0.6 = estacionalidad fuerte (spec v5 D).",
        asociaciones=["PHY-05 Difusión: Fourier nació para resolver la ecuación del calor.",
                      "PHY-02 PCA: diagonalizar en el tiempo (Fourier) y entre variables (PCA) es el mismo gesto.",
                      "Módulo D del diagnóstico: periodograma + STL sobre tu serie."],
        donde_falla=["Supone ritmos estables: si el ciclo cambia, wavelets.", "Fuga espectral con ciclos que no caben enteros en la muestra."],
        casos=["El ritmo circadiano", "El afinador de guitarra", "JPEG", "Los terremotos", "La línea de 21 cm del hidrógeno"],
    ),
    "PHY-02": dict(
        titulo="Péndulos acoplados · PCA", familia="Física", dominio="produccion",
        repo=(FIS, "02_PENDULUM"), estructura="diagonalización", univariada="no", en_app=None,
        necesita="Varias series a la vez (SKUs, sectores, plantas) para formar la matriz de covarianza.",
        origen=("Euler y Lagrange mostraron que dos péndulos unidos por un resorte se entienden con sus modos normales: "
                "combinaciones que oscilan a una sola frecuencia sin intercambiar energía. Pearson (1901) y Hotelling (1933) "
                "llegaron a la misma álgebra buscando las direcciones de máxima varianza en una nube de datos: el PCA."),
        nace="Dos péndulos acoplados: la energía pasa de uno a otro en un latido lento; los modos normales no se mezclan.",
        supply=("8 SKUs que se mueven juntos tienen 2 o 3 modos reales: el ciclo de precios que mueve toda la canasta y "
                "la sustitución entre categorías. Pronosticar 2 factores y reconstruir es más estable que 8 series sueltas."),
        intuicion="Los ejes del elipsoide de la nube de datos: el más largo es el primer componente.",
        formulas=[(r"\Sigma v_k=\lambda_k v_k,\qquad \frac{\lambda_k}{\sum_j\lambda_j}=\text{varianza explicada}", "Autovectores = modos; autovalores = energía.")],
        como_leer="Quedarse con los componentes que suman ~80 % de la varianza (o el codo del gráfico).",
        asociaciones=["QNT-09 Factores: el mismo motor a escala de 500 SKUs.", "DS-03 GNN: el espectro del laplaciano es PCA sobre la red."],
        donde_falla=["Sensible a la escala: estandarizar.", "Solo correlación lineal.", "Nombrar los componentes es interpretación humana."],
        casos=["Tu cara en 50 números", "El mapa secreto del sabor", "Tus genes dibujan un mapa", "Base o pívot en la NBA", "El codo que decide cuántos factores"],
    ),
    "PHY-03": dict(
        titulo="Hooke · retorno al equilibrio (AR(1), ARIMAX)", familia="Física", dominio="actividad",
        repo=(FIS, "03_HOOKE"), estructura="retorno al equilibrio", univariada="corre", en_app="adf",
        necesita="", origen=("Robert Hooke publicó en 1676 un anagrama, 'ceiiinosssttuv', que en 1678 reveló como 'ut tensio, "
                             "sic vis': la fuerza es proporcional al estiramiento. F = −kx es la fuerza restauradora más simple "
                             "de la física y la madre de todos los modelos de reversión a la media (Ornstein-Uhlenbeck, AR(1))."),
        nace="Un resorte estirado: cuanto más lejos, más fuerte tira de vuelta; un amortiguador lo frena.",
        supply=("Después de un pico de demanda o un quiebre de stock, ¿cuánto tarda en volver a lo normal? φ y la vida media "
                "lo dicen. Con covariables (precio, PBI) se vuelve ARIMAX: cuánto y con qué rezago responde la demanda."),
        intuicion="dx/dt = −(x − x*)/τ discretizado es un AR(1): yₜ − μ = φ(yₜ₋₁ − μ) + ε, con φ = e^{−Δt/τ}.",
        formulas=[(r"F=-kx\quad\Longleftrightarrow\quad \frac{dx}{dt}=-\frac{x-x^*}{\tau}", "Hooke y su versión de primer orden."),
                  (r"y_t-\mu=\phi\,(y_{t-1}-\mu)+\varepsilon_t,\qquad \phi=e^{-\Delta t/\tau},\qquad t_{1/2}=\frac{\ln 0.5}{\ln\phi}", "AR(1) y vida media.")],
        como_leer="φ cerca de 0: vuelve enseguida. φ cerca de 1: tarda mucho. φ = 1: no vuelve (raíz unitaria).",
        asociaciones=["Fig 2 y ficha ADF del diagnóstico: φ con tus números.", "QNT-08 Cointegración: el spread revierte igual.", "DS-06: el shrinkage es un resorte hacia la media del grupo."],
        donde_falla=["Supone un equilibrio fijo: con quiebres, el resorte cambia de ancla.", "Linealidad: shocks grandes pueden tener otra dinámica."],
        casos=["El café que se enfría", "La aprobación después de un escándalo", "La glucosa después de comer", "El amortiguador del auto", "La carga de un circuito RC"],
    ),
    "PHY-04": dict(
        titulo="Bass · difusión de innovaciones (curva S)", familia="Física", dominio="consumo",
        repo=(FIS, "04_BASS"), estructura="curva S", univariada="parcial", en_app=None,
        necesita="La serie acumulada de ventas de un producto desde su lanzamiento (no una serie madura).",
        origen=("Frank Bass (1969) modeló la adopción de bienes durables con dos fuerzas: innovadores (p) que adoptan solos e "
                "imitadores (q) que copian a los que ya adoptaron. Es la misma logística de Verhulst (1838) para poblaciones "
                "y del modelo SIR de epidemias."),
        nace="Una epidemia: el contagio crece rápido mientras hay susceptibles y se frena cuando se agotan.",
        supply=("Lanzamiento de un SKU nuevo: estimar p, q y el mercado M dice cuándo llega el pico de ventas, para tener "
                "capacidad e inventario en el tramo empinado de la S y no quedarse con stock cuando satura."),
        intuicion="La tasa de adopción es (innovación + imitación × adoptados) × los que faltan.",
        formulas=[(r"\frac{dF}{dt}=\big(p+q\,F(t)\big)\big(1-F(t)\big)", "F fracción acumulada del mercado."),
                  (r"t^*=\frac{\ln(q/p)}{p+q}", "Momento del pico de ventas (existe si q > p).")],
        como_leer="q/p grande = producto 'viral' con pico marcado. M mal estimado arruina todo el ajuste.",
        asociaciones=["DS-03 GNN: Bass es difusión sobre un grafo donde todos se conectan con todos.", "Regresión logística: la misma sigmoide."],
        donde_falla=["M desconocido y mal condicionado con pocos datos.", "Una sola ola: no ve relanzamientos."],
        casos=["El meme viral", "La especie invasora del lago", "El chisme de la oficina", "Cómo el smartphone conquistó el mundo", "La reacción autocatalítica"],
    ),
    "PHY-05": dict(
        titulo="Difusión de calor · propagación de shocks en la red", familia="Física", dominio="comercio",
        repo=(FIS, "05_HEAT_DIFFUSION"), estructura="difusión", univariada="no", en_app=None,
        necesita="Series por nodo (región, CD, puerto) y el grafo de la red de distribución.",
        origen=("La ecuación del calor (Fourier 1822) y la ley de Fick (1855) describen cómo una concentración se reparte hasta "
                "uniformizarse. Einstein (1905) mostró que la densidad de un caminante aleatorio la cumple, y Black-Scholes se "
                "transforma en ella con un cambio de variable."),
        nace="Una gota de tinta en el agua: se ensancha y se aplana como una campana cada vez más ancha.",
        supply=("Una promo lanzada en Lima, o un retraso en el Callao, llega a provincias atenuado y con rezago. Sobre el grafo "
                "de distribución (laplaciano L = D − A) dice cuándo reforzar inventario en cada región."),
        intuicion="El flujo va de donde hay más a donde hay menos, proporcional a la curvatura.",
        formulas=[(r"\frac{\partial u}{\partial t}=D\,\frac{\partial^2u}{\partial x^2}\qquad\frac{du}{dt}=-D\,L\,u", "En la línea y en un grafo."),
                  (r"u_i^{n+1}=u_i^n+\frac{D\Delta t}{\Delta x^2}\left(u_{i+1}^n-2u_i^n+u_{i-1}^n\right),\quad \frac{D\Delta t}{\Delta x^2}\le\frac12", "Diferencias finitas y su condición de estabilidad.")],
        como_leer="El tiempo de llegada crece con la distancia al cuadrado; la intensidad cae.",
        asociaciones=["DS-03 GNN: una capa de GCN es un paso de la ecuación del calor con coeficientes aprendidos.", "PHY-01 Fourier: en frecuencia, cada modo decae como e^{−Dk²t}."],
        donde_falla=["Difusividad constante: las rutas reales conducen distinto.", "Condiciones de borde mal puestas contaminan todo."],
        casos=["La gota de tinta", "La noticia que recorre la ciudad", "El sartén que se calienta", "El veneno que baja por el río", "Black-Scholes es la ecuación del calor"],
    ),
    # ═════════════════════════════ QUANT ═════════════════════════════
    "QNT-01": dict(
        titulo="RSI · MACD · Bollinger", familia="Quant", dominio="mercados",
        repo=(QNT, "01_RSI_MACD_Demand"), estructura="retorno al equilibrio", univariada="corre", en_app="rolling",
        necesita="", origen=("J. Welles Wilder, ingeniero mecánico convertido en trader, publicó el RSI en 1978; Gerald Appel creó "
                             "el MACD en los setenta y John Bollinger sus bandas en los ochenta. Son heurísticas descriptivas, "
                             "el escalón más básico de la región de incertidumbre."),
        nace="La mesa de trading: ¿el precio subió demasiado rápido (sobrecompra) o se está quedando sin impulso?",
        supply=("Sobre demanda: el RSI dice si el consumo de un SKU acelera o se satura; las bandas marcan el rango normal "
                "de operación. Útiles como alerta en un tablero, no como pronóstico."),
        intuicion="Fuerza relativa de subidas contra bajadas, distancia entre medias rápida y lenta, y un tubo de ±2σ.",
        formulas=[(r"RSI=100-\frac{100}{1+\overline{G}_n/\overline{P}_n}", "G ganancias y P pérdidas medias en n períodos."),
                  (r"MACD=EMA_{12}-EMA_{26}\qquad \text{Bandas}=SMA_n\pm k\,\sigma_n", "")],
        como_leer="RSI > 70 sobrecompra, < 30 sobreventa. Precio fuera de la banda = evento raro para el régimen actual.",
        asociaciones=["Ficha 'medias móviles' del módulo B.", "DS-04 Conformal: la versión con garantía de las bandas.", "QNT-04 GARCH: el ancho del tubo con memoria."],
        donde_falla=["Ventanas por convención, no óptimas.", "Sin modelo generador: no hay inferencia."],
        casos=["La racha del gamer", "Las bandas de tu estado de ánimo", "El tráfico web sobrecalentado", "La glucosa del deportista", "El hit musical y su momentum"],
    ),
    "QNT-02": dict(
        titulo="Volume Profile · Point of Control", familia="Quant", dominio="consumo",
        repo=(QNT, "02_Volume_Demand_Profile"), estructura="incertidumbre honesta", univariada="corre", en_app="perfil",
        necesita="", origen=("Peter Steidlmayer, operando en el Chicago Board of Trade en los ochenta, propuso mirar cuánto se "
                             "transó en cada nivel de precio en vez del precio en el tiempo: el Market Profile. El POC es el "
                             "nivel más transado; la Value Area, el 70 % central."),
        nace="Girar el gráfico 90° y dejar caer cada transacción como un grano de arena en su nivel de precio.",
        supply=("El nivel de demanda más frecuente (POC) es un mejor punto de reposición que la media cuando la demanda es "
                "bimodal (temporada alta y baja), y la Value Area es el rango normal sin suponer forma."),
        intuicion="Histograma de actividad; la cima es el POC.",
        formulas=[(r"POC=\arg\max_b\ \hat f(b)\qquad VA=\min\{[a,b]:\ \textstyle\sum_{[a,b]}\hat f\ge 0.7\}", "")],
        como_leer="Si POC y media están lejos, la distribución es asimétrica o bimodal: no planifiques con la media.",
        asociaciones=["Percentiles del módulo A.", "QNT-03 HMM: dos jorobas son dos regímenes.", "QNT-07: la Value Area es un rango intercuantílico."],
        donde_falla=["El POC salta con el tamaño de los bins.", "Mezclar regímenes da un perfil que no representa ninguno."],
        casos=["El asiento que todos quieren", "La hora pico del café", "La talla más común del pez", "El precio más transado de una cripto", "La temperatura habitual de una ciudad"],
    ),
    "QNT-03": dict(
        titulo="HMM · regímenes ocultos (Markov switching)", familia="Quant", dominio="produccion",
        repo=(QNT, "03_HMM_Regime_Switching"), estructura="pocos factores latentes", univariada="parcial", en_app="qlr",
        necesita="La app detecta un quiebre (QLR); el HMM completo (2–3 estados que van y vuelven) está en el notebook del repo.",
        origen=("Leonard Baum y colegas (1966–1970) desarrollaron el algoritmo de Baum-Welch para estimar cadenas de Markov "
                "ocultas; Andrew Viterbi (1967) el decodificador. James Hamilton (1989) lo llevó a la macroeconomía: la economía "
                "de EE. UU. alterna entre expansión y recesión con parámetros distintos."),
        nace="Ver la ropa de alguien por la ventana y adivinar el clima: el estado no se observa, sus efectos sí.",
        supply=("La demanda alterna entre régimen normal y régimen de campaña o crisis, cada uno con su media y volatilidad. "
                "El HMM dice en qué régimen estás hoy y con qué probabilidad cambias: el SS se ajusta al régimen."),
        intuicion="Un estado oculto sigue una cadena de Markov; cada estado emite datos con su propia distribución.",
        formulas=[(r"P(s_t=j\mid s_{t-1}=i)=a_{ij}\qquad y_t\mid s_t=j\sim\mathcal N(\mu_j,\sigma_j^2)", "Transición y emisión."),
                  (r"\text{duración esperada del régimen } j=\frac{1}{1-a_{jj}}", "")],
        como_leer="a_jj cerca de 1 = regímenes persistentes. A diferencia de un changepoint, los regímenes vuelven.",
        asociaciones=["DS-02 Changepoint: ruptura que no vuelve vs. recurrencia.", "FND-01 Bayes: el filtro forward es Bayes recursivo.", "QNT-02: la bimodalidad es su huella estática."],
        donde_falla=["Hay que fijar el número de estados.", "Baum-Welch cae en óptimos locales."],
        casos=["Las fases del sueño", "Calma antes de la tormenta", "Cuando la charla se vuelve pelea", "El motor que va a fallar", "Leer los genes del ADN"],
    ),
    "QNT-04": dict(
        titulo="GARCH · volatilidad condicional", familia="Quant", dominio="mercados",
        repo=(QNT, "04_GARCH_Volatility"), estructura="memoria larga", univariada="parcial", en_app="arch",
        necesita="La app corre el test ARCH; el GARCH(1,1) con SS dinámico está en el notebook del repo.",
        origen=("Robert Engle (1982) modeló la inflación británica con varianza que depende de los errores pasados (ARCH); "
                "Tim Bollerslev (1986) agregó la varianza pasada (GARCH). Engle recibió el Nobel de Economía en 2003."),
        nace="La turbulencia en un avión: después de un sacudón, otro es más probable.",
        supply="SS dinámico = z·σₜ: más colchón en la tormenta, menos en la calma, en vez de un σ fijo que falla en ambas.",
        intuicion="La varianza de hoy es una mezcla de un piso, el último shock al cuadrado y la varianza de ayer.",
        formulas=[(r"\sigma_t^2=\omega+\alpha\,\varepsilon_{t-1}^2+\beta\,\sigma_{t-1}^2\qquad \bar\sigma^2=\frac{\omega}{1-\alpha-\beta}", ""),
                  (r"SS_t=z\,\sigma_t\sqrt L", "")],
        como_leer="α + β cerca de 1 = la volatilidad persiste mucho.",
        asociaciones=["Ficha ARCH del módulo D.", "QNT-05 HAR: memoria de volatilidad en 3 horizontes.", "PHY-03: la varianza también vuelve a su equilibrio."],
        donde_falla=["Necesita n > 200.", "Simétrico: EGARCH si los shocks negativos pesan más."],
        casos=["La turbulencia del avión", "Las réplicas de un terremoto", "Los virales", "El tráfico", "Las emociones"],
    ),
    "QNT-05": dict(
        titulo="Volatilidad realizada · HAR-RV", familia="Quant", dominio="mercados",
        repo=(QNT, "05_HAR_RV"), estructura="memoria larga", univariada="parcial", en_app="rolling",
        necesita="Datos de mayor frecuencia (diarios) para medir la volatilidad realizada de cada período.",
        origen=("Andersen y Bollerslev mostraron (1998) que sumar retornos intradía al cuadrado mide la volatilidad casi sin "
                "error. Fulvio Corsi (2009) la pronosticó con tres horizontes (día, semana, mes): la hipótesis de mercado heterogéneo."),
        nace="Traders de corto, mediano y largo plazo: cada uno reacciona a la volatilidad de su horizonte.",
        supply="Con demanda diaria: la volatilidad semanal se pronostica con la de ayer, la de la semana y la del mes. SS por horizonte.",
        intuicion="Una cascada de tres promedios móviles captura memoria larga sin modelos fraccionarios.",
        formulas=[(r"RV_t=\sum_i r_{t,i}^2\qquad RV_{t+1}=\beta_0+\beta_d RV_t+\beta_w RV_t^{(5)}+\beta_m RV_t^{(22)}+\varepsilon", "")],
        como_leer="El peso relativo de β_d, β_w, β_m dice qué horizonte domina.",
        asociaciones=["QNT-06 Hurst: otra lectura de la memoria larga.", "QNT-04 GARCH."],
        donde_falla=["Necesita alta frecuencia.", "Ruido de microestructura en datos muy finos."],
        casos=["La carga del entrenamiento", "La memoria de la lluvia", "Tu patrón de gasto", "La carga de un servidor", "Tu ánimo en tres horizontes"],
    ),
    "QNT-06": dict(
        titulo="Exponente de Hurst · ARFIMA", familia="Quant", dominio="mercados",
        repo=(QNT, "06_Hurst_Exponent"), estructura="memoria larga", univariada="corre", en_app="hurst",
        necesita="", origen=("Harold Hurst midió el Nilo durante décadas para dimensionar la represa de Asuán y encontró en 1951 "
                             "que el rango acumulado crece como n^0.7, no n^0.5. Mandelbrot lo formalizó con el movimiento browniano fraccionario."),
        nace="El embalse del Nilo: los años secos vienen en rachas y el embalse tiene que ser mayor.",
        supply="SS = zσL^H: con H > 0.5 el colchón a lead time largo crece más rápido que √L.",
        intuicion="Pendiente del gráfico log-log de R/S contra el tamaño del bloque.",
        formulas=[(r"\mathbb E[R/S]\sim c\,n^H\qquad SS=z\,\sigma\,L^H", "")],
        como_leer="H > 0.65 persistencia (ARFIMA); H < 0.4 reversión; ≈ 0.5 sin memoria.",
        asociaciones=["Ficha Hurst del módulo B, con tu gráfico log-log.", "QNT-01: H decide entre momentum y reversión."],
        donde_falla=["R/S sesgado en muestras cortas (usar DFA).", "Tendencias y quiebres inflan H."],
        casos=["El Nilo", "La adicción", "La temperatura", "El tráfico fractal de internet", "El latido del corazón"],
    ),
    "QNT-07": dict(
        titulo="Regresión cuantílica + EVT", familia="Quant", dominio="inventario",
        repo=(QNT, "07_Quantile_EVT"), estructura="incertidumbre honesta", univariada="corre", en_app="evt",
        necesita="", origen=("Koenker y Bassett (1978) generalizaron la regresión a cualquier cuantil. Fisher-Tippett (1928), "
                             "Gnedenko (1943) y Pickands (1975) fundaron la teoría de valores extremos que dimensionó los diques holandeses."),
        nace="El dique que tiene que aguantar la marea de una vez en 10 000 años.",
        supply="SS al 99 % desde la cola (GPD) y cantidad óptima del newsvendor como cuantil Cu/(Cu+Co).",
        intuicion="Modelar el percentil que importa, no la media; sobre un umbral alto, la cola tiene forma universal.",
        formulas=[(r"\rho_\tau(u)=u(\tau-\mathbb 1\{u<0\})\qquad G(x)=1-\left(1+\xi x/\beta\right)^{-1/\xi}", "")],
        como_leer="ξ > 0 cola pesada; curtosis > 5 activa la ruta GPD (spec v5 C4).",
        asociaciones=["Fichas 'EVT' y 'SS cuantílico' del módulo C, con tus números.", "DS-07: la cola del tiempo."],
        donde_falla=["Pocos excesos = ξ inestable.", "Depende del umbral."],
        casos=["La inundación de los 100 años", "El récord que parecía imposible", "El reclamo que quiebra a la aseguradora", "La espera eterna en urgencias", "El ciberataque catastrófico"],
    ),
    "QNT-08": dict(
        titulo="Cointegración · spread", familia="Quant", dominio="precios",
        repo=(QNT, "08_Cointegration_Spread"), estructura="retorno al equilibrio", univariada="no", en_app="adf",
        necesita="Dos series no estacionarias que deberían moverse juntas (IPC y tipo de cambio, dos SKUs sustitutos).",
        origen=("Clive Granger y Robert Engle (1987) mostraron que dos series que caminan sin ancla pueden estar atadas entre sí: "
                "su combinación es estacionaria. Nobel 2003. Granger y Newbold (1974) ya habían advertido de la regresión espuria."),
        nace="Dos borrachos atados con una cuerda: cada uno camina al azar, pero no pueden alejarse mucho.",
        supply=("Precio local e importado, demanda de dos SKUs sustitutos, costo y tarifa de flete: si están cointegrados, "
                "una desviación del spread anticipa una corrección (modelo de corrección de error, VECM)."),
        intuicion="Regresar una serie contra la otra y aplicar un ADF al residuo.",
        formulas=[(r"z_t=y_t-\beta x_t\sim I(0)\qquad \Delta y_t=\gamma\,z_{t-1}+\dots+\varepsilon_t,\quad t_{1/2}=\frac{\ln 0.5}{\ln(1+\gamma)}", "")],
        como_leer="γ < 0 y significativo = hay corrección; la vida media dice en cuánto se cierra el desvío.",
        asociaciones=["ADF del módulo B, aplicado al spread.", "PHY-03 Hooke: la cuerda es un resorte.", "FND-02 Kalman: β que cambia en el tiempo."],
        donde_falla=["Regresión espuria si no se prueba.", "La relación se rompe con cambios estructurales."],
        casos=["Los gastos de una pareja casada", "Coca-Cola y Pepsi", "Linces y liebres", "El oro y la plata", "Dos relojes en la misma pared"],
    ),
    "QNT-09": dict(
        titulo="Modelos de factores + PCA", familia="Quant", dominio="produccion",
        repo=(QNT, "09_Factor_PCA"), estructura="pocos factores latentes", univariada="no", en_app=None,
        necesita="Panel de muchas series (SKUs, sectores) para extraer los factores comunes.",
        origen=("Eugene Fama y Kenneth French (1993) explicaron los retornos de miles de acciones con 3 factores (mercado, "
                "tamaño, valor). El mismo PCA que diagonaliza péndulos acoplados (PHY-02), a escala financiera."),
        nace="5000 acciones que se mueven al ritmo de 3 o 4 fuerzas comunes.",
        supply="500 SKUs se reducen a 3–5 factores (macro, estación, categoría); el stress test se hace sobre los factores.",
        intuicion="Cada serie = exposición a factores comunes + parte propia.",
        formulas=[(r"y_{i,t}=\alpha_i+\beta_i^\top f_t+\varepsilon_{i,t}\qquad \Sigma\approx B\,\Sigma_f\,B^\top+D", "")],
        como_leer="Cuánta varianza explica cada factor y qué SKUs cargan en cada uno.",
        asociaciones=["PHY-02 Péndulos: mismo motor algebraico.", "DS-09 Autoencoders: PCA no lineal."],
        donde_falla=["Muchas series y pocas semanas: covarianza ruidosa (Ledoit-Wolf).", "En crisis las correlaciones van a 1."],
        casos=["Los cinco grandes de la personalidad", "El factor g", "Los patrones de tu dieta", "Las dimensiones del gusto musical", "Los modos del clima global"],
    ),
    "QNT-10": dict(
        titulo="Backtesting walk-forward", familia="Quant", dominio="inventario",
        repo=(QNT, "10_Backtesting_Framework"), estructura="incertidumbre honesta", univariada="corre", en_app="backtest",
        necesita="", origen=("Sharpe (1966) dio la métrica, Lo (2002) mostró cuánto la infla la autocorrelación y López de Prado "
                             "(2018) cuánto miente un backtest probado muchas veces (Deflated Sharpe)."),
        nace="La estrategia de trading que 'hubiera ganado' si la hubieras conocido de antemano.",
        supply="Ningún modelo de demanda se recomienda si no le gana al naive en ventanas que no vio. Es el juez final de la app.",
        intuicion="Entrenar con el pasado, pronosticar un tramo, avanzar y repetir.",
        formulas=[(r"MASE=\frac{\text{MAE}_{\text{modelo}}}{\text{MAE}_{\text{naive in-sample}}}", "")],
        como_leer="Ganar en promedio y en la mayoría de las ventanas.",
        asociaciones=["Fig 5 y ficha del backtest con tu resultado.", "DS-04 Conformal."],
        donde_falla=["Data snooping al probar muchos modelos.", "El pasado reciente puede no repetirse."],
        casos=["La dieta que funcionó al principio", "El método de estudio que se desinfla", "El tratamiento que no se replica", "La táctica que el rival descifra", "El algoritmo de citas que no generaliza"],
    ),
    # ═════════════════════════════ DATA SCIENCE ═════════════════════════════
    "DS-01": dict(
        titulo="Causal Forest · efecto heterogéneo de una intervención", familia="Data Science", dominio="consumo",
        repo=(DS, "01_DS01_Causal_Forest"), estructura="incertidumbre honesta", univariada="no", en_app=None,
        necesita="Datos por cliente o tienda con tratamiento (promo sí/no), resultado y características.",
        origen=("Stefan Wager y Susan Athey (2018) unieron los random forests con el marco contrafactual de Neyman-Rubin: "
                "estimar no el efecto promedio de una intervención sino cómo varía entre individuos, con 'árboles honestos' que "
                "usan una mitad de los datos para partir y otra para estimar."),
        nace="Un ensayo clínico: ¿a quién le sirve el medicamento y a quién no?",
        supply="Promociones: separar el uplift real (ventas que no habrían ocurrido) de la canibalización de margen, por segmento.",
        intuicion="En cada hoja del bosque se comparan tratados y controles parecidos; el mapa de hojas es un mapa de uplift.",
        formulas=[(r"\tau(x)=\mathbb E\left[Y(1)-Y(0)\mid X=x\right]", "Efecto de tratamiento condicional (CATE).")],
        como_leer="τ(x) alto = la promo funciona en ese perfil; cerca de 0 = solo regala margen.",
        asociaciones=["DS-05 Boosting: mismos árboles, otro objetivo (predecir vs. intervenir).", "QNT-10: la honestidad es el mismo principio que el walk-forward."],
        donde_falla=["Confusores no observados sesgan todo.", "Sin solapamiento entre tratados y controles no hay comparación."],
        casos=["Quién se beneficia de la vacuna", "A quién convence el anuncio", "Quién mejora con la tutoría", "El efecto del salario mínimo", "Quién deja de fumar con la app"],
    ),
    "DS-02": dict(
        titulo="Changepoint · PELT y BOCPD", familia="Data Science", dominio="actividad",
        repo=(DS, "02_DS02_Changepoint_Detection"), estructura="retorno al equilibrio", univariada="parcial", en_app="qlr",
        necesita="La app corre el QLR (un quiebre). PELT y BOCPD (varios quiebres, en línea) están en el notebook del repo.",
        origen=("Walter Shewhart inventó en Bell Labs (1920s) las cartas de control; E. S. Page el CUSUM (1954). Killick, "
                "Fearnhead y Eckley (2012) publicaron PELT, programación dinámica exacta en tiempo lineal; Adams y MacKay (2007) "
                "la versión bayesiana en línea (BOCPD)."),
        nace="La línea de producción: detectar el momento en que la máquina empezó a fallar, no solo que falló.",
        supply="Cambio de distribuidor, pérdida de un cliente, COVID: entrenar solo con el régimen vigente y documentar el corte.",
        intuicion="Elegir los cortes que minimizan el error de segmentos más una penalización por cada corte.",
        formulas=[(r"\min_{m,\ \tau_{1:m}}\ \sum_{i=1}^{m+1}\mathcal C\!\left(y_{(\tau_{i-1}+1):\tau_i}\right)+\beta\,m", "PELT: la penalización β es regularización.")],
        como_leer="Cada corte es una fecha en que cambió la media o la varianza. β alto = pocos cortes.",
        asociaciones=["Ficha y curva QLR del módulo B.", "QNT-03 HMM: regímenes que vuelven.", "DS-08: Bellman es la misma programación dinámica."],
        donde_falla=["El número de cortes depende de β.", "Cambios graduales no son cortes."],
        casos=["El día que cambió tu corazón", "Cuando el clima viró", "El relevo del CEO", "La falla del sensor", "El cambio de hábito"],
    ),
    "DS-03": dict(
        titulo="Graph Neural Network · riesgo en la red de proveedores", familia="Data Science", dominio="comercio",
        repo=(DS, "03_DS03_Graph_Neural_Network"), estructura="difusión", univariada="no", en_app=None,
        necesita="El grafo de la cadena (proveedores, SKUs, almacenes) con atributos por nodo.",
        origen=("Thomas Kipf y Max Welling (2017) popularizaron la Graph Convolutional Network: cada capa actualiza un nodo "
                "agregando a sus vecinos. Es, salvo los pesos aprendidos, un paso de la ecuación del calor sobre el grafo."),
        nace="La red interbancaria: el riesgo de un banco depende de con quién está conectado.",
        supply="Un SKU que depende de tres proveedores frágiles es más riesgoso que uno con uno robusto; la GNN propaga ese riesgo.",
        intuicion="Message passing: cada nodo se parece un poco más al promedio de sus vecinos en cada capa.",
        formulas=[(r"H^{(l+1)}=\sigma\!\left(\tilde D^{-1/2}\tilde A\,\tilde D^{-1/2}H^{(l)}W^{(l)}\right),\quad \tilde A=A+I", "")],
        como_leer="Pocas capas: demasiadas uniformizan todo (over-smoothing).",
        asociaciones=["PHY-05 Difusión: la misma ecuación con coeficientes aprendidos.", "PHY-04 Bass sobre la topología real."],
        donde_falla=["Aristas mal observadas.", "Over-smoothing.", "Nodos heterogéneos exigen GNN heterogéneas."],
        casos=["Quién contagia en la fiesta", "La molécula que será fármaco", "El fraude en la red de pagos", "El influencer que mueve la red", "Las proteínas que se hablan"],
    ),
    "DS-04": dict(
        titulo="Conformal prediction · cobertura garantizada", familia="Data Science", dominio="consumo",
        repo=(DS, "04_DS04_Conformal_Prediction"), estructura="incertidumbre honesta", univariada="parcial", en_app="backtest",
        necesita="Los residuos del backtest sirven de calibración; el intervalo conformal completo está en el notebook del repo.",
        origen=("Vladimir Vovk, Alex Gammerman y Glenn Shafer (1990s–2005) construyeron intervalos de predicción con cobertura "
                "garantizada en muestra finita, sin suponer distribución, solo intercambiabilidad."),
        nace="Prometer un rango y cumplirlo el 90 % de las veces, sea cual sea la forma del error.",
        supply="Rangos de demanda y de lead time con cobertura real: el 'llega entre 3 y 5 días' que se cumple.",
        intuicion="Calibrar el ancho del intervalo con el cuantil de los errores absolutos en datos no usados para entrenar.",
        formulas=[(r"\hat q=\text{cuantil}_{\lceil (n+1)(1-\alpha)\rceil/n}\left(|y_i-\hat y_i|\right)\qquad C(x)=[\hat y(x)-\hat q,\ \hat y(x)+\hat q]", "")],
        como_leer="Cobertura empírica ≈ 1 − α en datos nuevos.",
        asociaciones=["QNT-01: las bandas de Bollinger sin garantía.", "QNT-07: el cuantil que importa.", "FND-01 Bayes: la otra filosofía de la incertidumbre."],
        donde_falla=["En series, la intercambiabilidad se rompe: hace falta la versión adaptativa.", "Cobertura marginal, no por cada caso."],
        casos=["Cuánto vivirá el paciente", "Cuándo llega el bus", "La cosecha con garantía", "El precio honesto de la casa", "El tiempo de entrega prometido"],
    ),
    "DS-05": dict(
        titulo="Gradient Boosting · XGBoost / LightGBM", familia="Data Science", dominio="consumo",
        repo=None, estructura="incertidumbre honesta", univariada="no", en_app=None,
        necesita="Tabla de features (precio, promo, calendario, clima, rezagos). El repo de DS tiene Shapley (05_DS05_Shapley_Values) en esta posición, que explica modelos como este.",
        origen=("Jerome Friedman (2001) mostró que el boosting es descenso de gradiente en el espacio de funciones; Chen y "
                "Guestrin (2016) lo industrializaron con XGBoost, que domina los datos tabulares."),
        nace="Muchos modelos débiles que se corrigen en fila: cada árbol aprende los errores del anterior.",
        supply="Forecast con muchas variables (precio, promos, feriados, clima): el modelo tabular por defecto, el que ganó M5 en sus variantes.",
        intuicion="Bajar por la montaña de la pérdida dando pasos que son árboles.",
        formulas=[(r"F_m(x)=F_{m-1}(x)+\eta\,h_m(x),\qquad h_m\approx-\frac{\partial L(y,F)}{\partial F}\Big|_{F_{m-1}}", "")],
        como_leer="Validar con walk-forward y early stopping; SHAP para explicar.",
        asociaciones=["DS-01 Causal Forest: mismos árboles.", "FND-03 Shannon: los árboles eligen el corte que más reduce la entropía."],
        donde_falla=["No extrapola fuera del rango visto (tendencias).", "Sobreajusta sin regularizar."],
        casos=["El precio de la casa", "El diagnóstico por síntomas", "El riesgo de crédito", "La predicción de cosecha", "La demanda de un producto"],
    ),
    "DS-06": dict(
        titulo="Bayesiano jerárquico · partial pooling", familia="Data Science", dominio="precios",
        repo=None, estructura="retorno al equilibrio", univariada="no", en_app=None,
        necesita="Muchos grupos (SKUs, tiendas) con pocos datos cada uno. El repo de DS tiene Bayesian Optimization (06_DS06) en esta posición: es otro tema.",
        origen=("Lindley y Smith (1972) formalizaron los modelos jerárquicos; Andrew Gelman los popularizó con Stan. Cada grupo "
                "se estima con sus datos pero encogido hacia la media global en proporción a su falta de datos."),
        nace="El bateador con 10 turnos: su promedio real se parece más al de la liga que a su 0.500 de la semana.",
        supply="Un SKU nuevo hereda la estacionalidad y el nivel de su categoría hasta tener historia propia.",
        intuicion="Resortes hacia la media del grupo: fuertes para los grupos con pocos datos, débiles para los ricos.",
        formulas=[(r"\hat\theta_j=\frac{n_j/\sigma^2}{n_j/\sigma^2+1/\tau^2}\,\bar y_j+\frac{1/\tau^2}{n_j/\sigma^2+1/\tau^2}\,\mu", "")],
        como_leer="τ grande = grupos distintos, poco encogimiento; τ chico = grupos parecidos, mucho.",
        asociaciones=["FND-01 Bayes.", "PHY-03 Hooke: el encogimiento es un resorte.", "Ridge/Lasso: la misma regularización."],
        donde_falla=["MCMC que no converge.", "Sensible al prior con muy pocos datos."],
        casos=["El bateador con pocos turnos", "El hospital con pocos casos", "El producto con tres reseñas", "El profesor evaluado por un aula", "El riesgo de la sucursal nueva"],
    ),
    "DS-07": dict(
        titulo="Supervivencia · Kaplan-Meier y Cox", familia="Data Science", dominio="inventario",
        repo=None, estructura="incertidumbre honesta", univariada="parcial", en_app="syntetos_boylan",
        necesita="Tiempos hasta evento por ítem (stockout, obsolescencia, salida de proveedor) con censura. El ADI de la app es un primo: el intervalo entre demandas. El repo tiene Semi-Supervised (07_DS07) en esta posición.",
        origen=("Kaplan y Meier (1958) estimaron la curva de supervivencia con datos censurados; David Cox (1972) propuso el "
                "modelo de riesgos proporcionales, uno de los artículos más citados de la ciencia."),
        nace="Un ensayo clínico que cierra con pacientes todavía vivos: no se pueden tirar, aportan información.",
        supply="Tiempo hasta el quiebre de stock, vida útil del inventario, churn de proveedores con contratos vigentes.",
        intuicion="La curva escalonada baja en cada evento; los censurados reducen la población en riesgo sin bajarla.",
        formulas=[(r"\hat S(t)=\prod_{t_i\le t}\left(1-\frac{d_i}{n_i}\right)\qquad h(t\mid x)=h_0(t)\,e^{\beta^\top x}", "")],
        como_leer="La mediana de supervivencia es donde la curva cruza 0.5.",
        asociaciones=["QNT-07 EVT: la cola de la magnitud vs. la cola del tiempo.", "Croston: el intervalo entre pedidos."],
        donde_falla=["Censura informativa.", "Riesgos no proporcionales."],
        casos=["Tratamiento vs. placebo", "Cuánto dura la bombilla", "El cliente que se va", "La vida de una amistad", "Cuánto dura el empleo"],
    ),
    "DS-08": dict(
        titulo="Reinforcement learning para inventario", familia="Data Science", dominio="inventario",
        repo=None, estructura="incertidumbre honesta", univariada="no", en_app=None,
        necesita="Un simulador de la política de reposición (costos, lead time, demanda). El repo tiene Multi-Armed Bandit (09_DS09), que es RL de un solo paso.",
        origen=("Richard Bellman (1957) formuló la programación dinámica, con el inventario como ejemplo canónico, y acuñó "
                "'la maldición de la dimensionalidad'. Sutton y Barto generalizaron el problema a cuando el modelo no se conoce."),
        nace="Decidir hoy pensando en el costo de mañana: el árbol de decisiones resuelto hacia atrás.",
        supply="Cuánto y cuándo pedir bajo demanda incierta minimizando almacenaje + quiebre + pedido. Convierte el pronóstico en acción.",
        intuicion="El valor de un estado es la mejor acción más el valor esperado descontado de lo que viene.",
        formulas=[(r"V^*(s)=\max_a\Big[r(s,a)+\gamma\sum_{s'}P(s'\mid s,a)\,V^*(s')\Big]", "Ecuación de Bellman."),
                  (r"Q(s,a)\leftarrow Q(s,a)+\alpha\left[r+\gamma\max_{a'}Q(s',a')-Q(s,a)\right]", "Q-learning.")],
        como_leer="La política aprendida se valida con walk-forward antes de usarla.",
        asociaciones=["QNT-10: evaluar políticas.", "DS-02 PELT: misma programación dinámica."],
        donde_falla=["Recompensa mal diseñada.", "Necesita simulación: no se experimenta con la operación real."],
        casos=["Aprender a jugar un videojuego", "El robot que aprende a caminar", "El termostato que ahorra solo", "El agente que invierte", "El recomendador que mejora solo"],
    ),
    "DS-09": dict(
        titulo="Anomalías · Isolation Forest y autoencoders", familia="Data Science", dominio="produccion",
        repo=(DS, "08_DS08_Autoencoder_Anomaly"), estructura="pocos factores latentes", univariada="parcial", en_app="mad",
        necesita="La app usa MAD e IQR (univariado). Isolation Forest y autoencoder piden varias variables; el repo lo trae en 08_DS08_Autoencoder_Anomaly.",
        origen=("Liu, Ting y Zhou (2008) notaron que lo anómalo es fácil de aislar: pocos cortes al azar bastan. Los "
                "autoencoders miden la anomalía como error de reconstrucción desde un espacio comprimido."),
        nace="El fraude con tarjeta: una compra rara se separa del resto con pocas preguntas.",
        supply="Pedidos, guías o lecturas de sensor que no encajan con el patrón conjunto de varias variables.",
        intuicion="La profundidad promedio a la que un punto queda aislado es su 'normalidad'.",
        formulas=[(r"s(x,n)=2^{-\frac{\mathbb E[h(x)]}{c(n)}}", "s cerca de 1 = anómalo.")],
        como_leer="Marcar, no borrar: el negocio decide si es error o evento.",
        asociaciones=["Fichas MAD e IQR del módulo F.", "QNT-09: el autoencoder lineal es PCA."],
        donde_falla=["Umbral arbitrario.", "Anomalías colectivas (racimos) pasan desapercibidas."],
        casos=["El fraude con tarjeta", "La falla de la máquina", "La intrusión en la red", "La célula cancerígena rara", "La conducta sospechosa"],
    ),
    "DS-10": dict(
        titulo="NLP logístico · TF-IDF y Naive Bayes", familia="Data Science", dominio="comercio",
        repo=(DS, "10_DS10_NLP_Logistico"), estructura="incertidumbre honesta", univariada="no", en_app=None,
        necesita="Texto: correos de proveedores, alertas de aduana, notas de transporte.",
        origen=("TF-IDF pesa una palabra por su frecuencia local y su rareza global (Spärck Jones, 1972). Loughran y McDonald "
                "(2011) mostraron que los diccionarios de sentimiento genéricos fallan en textos financieros."),
        nace="Leer miles de informes de resultados y medir el tono de los directivos.",
        supply="Extraer ETA, urgencia y causa de correos y alertas aduaneras; convertir prosa en columnas para el control tower.",
        intuicion="Las palabras raras informan más; Naive Bayes suma la evidencia de cada palabra.",
        formulas=[(r"\text{tfidf}(t,d)=\text{tf}(t,d)\cdot\log\frac{N}{\text{df}(t)}\qquad \hat c=\arg\max_c\Big[\log P(c)+\sum_t \log P(t\mid c)\Big]", "")],
        como_leer="Precisión y cobertura por clase; revisar los falsos negativos de 'urgente'.",
        asociaciones=["FND-03 Shannon: el IDF es la sorpresa de una palabra.", "FND-01 Bayes en su forma más simple."],
        donde_falla=["Bolsa de palabras: ignora el orden y las negaciones.", "El léxico depende del dominio."],
        casos=["Rey − hombre + mujer = reina", "Detectar el tema de un email", "El sentimiento de una reseña", "La traducción automática", "El buscador que entiende"],
    ),
    # ═════════════════════════════ FUNDAMENTOS ═════════════════════════════
    "FND-01": dict(
        titulo="Bayes · actualizar creencias", familia="Fundamentos", dominio="precios",
        repo=None, estructura="incertidumbre honesta", univariada="parcial", en_app=None,
        necesita="Un prior (comportamiento de la categoría) y la evidencia nueva (las primeras ventas). Sin repo propio.",
        origen=("El reverendo Thomas Bayes murió en 1761 sin publicar; Richard Price presentó su ensayo en 1763. Laplace lo "
                "redescubrió y lo usó para estimar la masa de Saturno y la proporción de nacimientos."),
        nace="Un test médico positivo para una enfermedad rarísima: la probabilidad real de estar enfermo sigue siendo baja.",
        supply="Pronóstico de un SKU nuevo: prior de su categoría + evidencia de sus primeras semanas. Black-Litterman en finanzas.",
        intuicion="El posterior es el prior reponderado por cuánto encaja la evidencia.",
        formulas=[(r"P(H\mid E)=\frac{P(E\mid H)\,P(H)}{P(E)}\ \propto\ \text{verosimilitud}\times\text{prior}", "")],
        como_leer="Con poca evidencia manda el prior; con mucha, los datos.",
        asociaciones=["DS-06 jerárquico.", "FND-02 Kalman: Bayes recursivo.", "QNT-03 HMM: el filtro forward."],
        donde_falla=["Ignorar la tasa base.", "Un prior dogmático que ninguna evidencia mueve."],
        casos=["El diagnóstico médico", "El filtro de spam", "El autocompletado", "La evidencia en un juicio", "El mantenimiento predictivo"],
    ),
    "FND-02": dict(
        titulo="Kalman · fusionar predicción y observación", familia="Fundamentos", dominio="actividad",
        repo=None, estructura="retorno al equilibrio", univariada="parcial", en_app="ets",
        necesita="La app corre ETS, que es un filtro de Kalman con ganancia fija. El Kalman completo (nivel y pendiente con ruido) no tiene repo propio.",
        origen=("Rudolf Kálmán (1960) publicó un estimador recursivo del estado de un sistema con ruido; la NASA lo usó en la "
                "navegación del Apolo. Hoy está en cada GPS."),
        nace="La nave que combina dónde cree estar (modelo) con lo que miden los sensores, pesando cada uno por su confianza.",
        supply="Nivel 'verdadero' de demanda detrás de ventas ruidosas o censuradas por quiebres de stock; ETS en espacio de estados.",
        intuicion="Predecir, medir y corregir con una ganancia K que depende de cuánto confías en cada fuente.",
        formulas=[(r"\hat x_{t|t}=\hat x_{t|t-1}+K_t\left(y_t-H\hat x_{t|t-1}\right),\qquad K_t=\frac{P_{t|t-1}H^\top}{HP_{t|t-1}H^\top+R}", "")],
        como_leer="K cerca de 1 = confías en el dato; cerca de 0 = en el modelo.",
        asociaciones=["Ficha ETS del backtest.", "FND-01 Bayes en el tiempo.", "QNT-08: β dinámico del spread."],
        donde_falla=["Supone ruido gaussiano y lineal.", "Q y R mal elegidos."],
        casos=["El GPS de tu teléfono", "La navegación del Apolo", "El auto autónomo", "El pronóstico de demanda filtrado", "El par cointegrado en trading"],
    ),
    "FND-03": dict(
        titulo="Shannon · entropía e información", familia="Fundamentos", dominio="comercio",
        repo=None, estructura="incertidumbre honesta", univariada="parcial", en_app="aic",
        necesita="La app usa el AIC, que estima pérdida de información. La información mutua para elegir variables pide exógenas (módulo E).",
        origen=("Claude Shannon (1948), en Bell Labs, definió la información como reducción de incertidumbre y la midió en "
                "bits. Su entropía es matemáticamente la de Boltzmann."),
        nace="¿Cuántos bits hacen falta para mandar un mensaje por un canal con ruido?",
        supply="Entropía de la demanda = previsibilidad; información mutua = qué variable (precio, clima, promo) reduce de verdad la incertidumbre.",
        intuicion="Un evento raro informa más; la entropía es la sorpresa promedio.",
        formulas=[(r"H(X)=-\sum_x p(x)\log_2 p(x)\qquad I(X;Y)=H(X)-H(X\mid Y)", "")],
        como_leer="I(X;Y) = 0: Y no ayuda a pronosticar X. Spec v5 E2: MI > 0 con Spearman ≈ 0 = relación no lineal.",
        asociaciones=["DS-10: el IDF es sorpresa.", "DS-05: los árboles cortan por ganancia de información.", "AIC del módulo C."],
        donde_falla=["Información no es significado.", "Estimar MI con pocos datos está sesgado."],
        casos=["Por qué un ZIP comprime", "Cómo decide un árbol", "El límite de tu conexión", "Qué preguntas hacer en ciencia", "La fuerza de una contraseña"],
    ),
    "FND-04": dict(
        titulo="Gauss · mínimos cuadrados", familia="Fundamentos", dominio="actividad",
        repo=None, estructura="diagonalización", univariada="corre", en_app="acf_pacf",
        necesita="", origen=("Gauss usó mínimos cuadrados para predecir dónde reaparecería Ceres en 1801, perdido tras el Sol; "
                             "Legendre publicó el método en 1805. El teorema de Gauss-Markov dice cuándo es el mejor estimador lineal insesgado."),
        nace="Reencontrar un asteroide con pocas observaciones ruidosas.",
        supply="Toda regresión de la app (ADF, KPSS, QLR, PACF) es mínimos cuadrados; también la elasticidad precio-demanda.",
        intuicion="La recta que minimiza la suma de errores al cuadrado; geométricamente, la proyección ortogonal.",
        formulas=[(r"\hat\beta=(X^\top X)^{-1}X^\top y", "")],
        como_leer="Residuos sin patrón = el modelo capturó lo lineal.",
        asociaciones=["ADF y QLR del módulo B.", "FND-05: los errores normales justifican el cuadrado."],
        donde_falla=["Outliers pesan al cuadrado.", "Colinealidad: (XᵀX) casi singular."],
        casos=["La elasticidad precio-demanda", "El asteroide perdido de Gauss", "La regresión a la media de Galton", "Las estadísticas del deporte", "La calibración de instrumentos"],
    ),
    "FND-05": dict(
        titulo="Laplace · teorema del límite central", familia="Fundamentos", dominio="precios",
        repo=None, estructura="incertidumbre honesta", univariada="corre", en_app="shapiro",
        necesita="", origen=("De Moivre (1733) aproximó la binomial con la campana; Laplace (1810) lo generalizó y Lyapunov (1901) "
                             "dio la forma moderna. Exige varianza finita: sin ella manda la teoría de extremos."),
        nace="El tablero de Galton: muchas desviaciones pequeñas e independientes suman una campana.",
        supply="Risk pooling: agregar demanda de muchas tiendas en un CD reduce el SS en √n; también por qué el total es más Normal que cada SKU.",
        intuicion="La suma de muchas variables independientes tiende a la Normal, sin importar su forma.",
        formulas=[(r"\frac{\sum_{i=1}^n X_i-n\mu}{\sigma\sqrt n}\ \xrightarrow{d}\ \mathcal N(0,1)\qquad SS_{\text{centralizado}}=z\,\sigma\sqrt{n}\ \le\ n\,z\,\sigma", "")],
        como_leer="Si tu serie es suma de muchos clientes pequeños, espera normalidad; si la dominan pocos pedidos grandes, no.",
        asociaciones=["Fig 3 Galton y tests de normalidad del módulo C.", "QNT-07: cuando el TLC no aplica, EVT."],
        donde_falla=["Varianza infinita (colas de Pareto).", "Dependencia fuerte entre sumandos."],
        casos=["Por qué funcionan las encuestas", "El control de calidad", "Por qué los errores son normales", "La sabiduría de las multitudes", "El risk pooling en supply"],
    ),
}
