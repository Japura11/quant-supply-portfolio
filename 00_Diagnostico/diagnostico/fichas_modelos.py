"""Fichas completas de los modelos que compiten en el backtest y de la propia evaluación.

Mismo formato que fichas_pruebas: origen → doble analogía → intuición → fórmulas → lectura → ejemplo
→ asociaciones → dónde falla → casos.
"""
from __future__ import annotations

FICHAS_MODELOS: dict[str, dict] = {
    "naive": dict(
        titulo="Naive · paseo aleatorio",
        modulo="backtest", guia=["QNT-10 Backtesting", "FND-05 Laplace"], estructura="incertidumbre honesta",
        pregunta="¿Qué tan bien pronostica alguien que solo repite el último dato?",
        origen=("Louis Bachelier (1900), en su tesis sobre la Bolsa de París, modeló los precios como un paseo "
                "aleatorio: el mejor pronóstico de mañana es el precio de hoy. Meese y Rogoff (1983) mostraron que "
                "ningún modelo macroeconómico de tipo de cambio le ganaba al paseo aleatorio a 1–12 meses, uno de los "
                "resultados más incómodos de la economía internacional."),
        nace=("El precio de una acción en un mercado eficiente: toda la información ya está en el precio de hoy, así "
              "que mañana es hoy más una sorpresa."),
        supply=("Es la vara mínima. Si un modelo no le gana al naive en el backtest, solo agrega costo de mantenimiento "
                "y riesgo de error. En series de mercado (tipo de cambio) suele ganar: eso no es un fracaso del "
                "diagnóstico, es la respuesta correcta."),
        intuicion="Pronóstico plano en el último valor. Su error crece con el horizonte como √h.",
        formulas=[(r"\hat y_{t+h|t}=y_t\qquad \operatorname{Var}(e_{t+h})=h\,\sigma^2",
                   "La incertidumbre crece con la raíz del horizonte.")],
        leyenda="h horizonte · σ² varianza de los cambios de un período.",
        como_leer="Es el denominador de MASE (escala). MASE < 1 = mejor que el naive dentro de la muestra.",
        ejemplo="Último dato 120 → pronóstico 120, 120, 120 para los próximos 3 períodos.",
        asociaciones=["QNT-10 Backtesting: es el benchmark obligatorio.", "ADF: si hay raíz unitaria, el naive es el modelo teórico correcto."],
        donde_falla=["No ve tendencia ni estacionalidad.", "Con demanda intermitente repite un cero o un pico."],
        casos=["Meese-Rogoff 1983: el tipo de cambio.", "El clima: 'mañana como hoy' acierta más de lo que parece."],
    ),
    "seasonal_naive": dict(
        titulo="Seasonal naive",
        modulo="backtest", guia=["PHY-01 Fourier"], estructura="diagonalización",
        pregunta="¿Qué tan bien pronostica alguien que repite el mismo período del año pasado?",
        origen="Es el benchmark estacional de la competencia M (Makridakis): la regla que usa cualquier planner experimentado.",
        nace="El calendario agrícola: se siembra este año cuando se sembró el año pasado.",
        supply="Para series con Fs alto es la vara honesta: un modelo estacional tiene que ganarle a 'igual que el año pasado'.",
        intuicion="Copia el último ciclo completo.",
        formulas=[(r"\hat y_{t+h|t}=y_{t+h-m(k+1)},\qquad k=\left\lfloor\tfrac{h-1}{m}\right\rfloor", "m período estacional.")],
        leyenda="m período (12 meses, 52 semanas).",
        como_leer="El diagnóstico toma como baseline el mejor entre naive y seasonal naive.",
        ejemplo="Con m = 12, el pronóstico de diciembre es el diciembre del año pasado.",
        asociaciones=["STL: si Fs < 0.3, este benchmark suele perder contra el naive simple."],
        donde_falla=["Arrastra el ruido del año pasado.", "No ve la tendencia: con crecimiento, subestima."],
        casos=[],
    ),
    "ets": dict(
        titulo="ETS · suavizado exponencial (Holt-Winters amortiguado)",
        modulo="backtest", guia=["FND-02 Kalman", "PHY-03 Hooke"], estructura="retorno al equilibrio",
        pregunta="¿Cómo pronosticar ponderando más lo reciente, con tendencia y estacionalidad?",
        origen=("Robert G. Brown inventó el suavizado exponencial en los años 50 para la Marina de EE. UU.: había que "
                "pronosticar el consumo de miles de repuestos con calculadoras mecánicas. Charles Holt (1957) agregó la "
                "tendencia en un memo para la Oficina de Investigación Naval, y su alumno Peter Winters (1960) la "
                "estacionalidad. Gardner y McKenzie (1985) amortiguaron la tendencia, y Hyndman y colegas (2002) "
                "lo escribieron como modelo de espacio de estados, con verosimilitud e intervalos."),
        nace=("Nació en inventario: la Marina necesitaba un método barato que se actualizara con cada dato nuevo sin "
              "guardar toda la historia. Cada pronóstico es el anterior corregido por una fracción del error."),
        supply=("Es el caballo de batalla del forecasting de demanda: rápido, robusto y fácil de explicar. Gana en "
                "series Smooth con estacionalidad clara (el consumo masivo semanal del diagnóstico). La tendencia "
                "amortiguada evita que el pronóstico a 12 meses se dispare."),
        intuicion=("Nivel, pendiente y estación se actualizan con promedios ponderados exponencialmente: el dato de hoy "
                   "pesa α, el de ayer α(1 − α), el de anteayer α(1 − α)²… φ < 1 frena la tendencia hacia el futuro."),
        formulas=[
            (r"\ell_t=\alpha\,(y_t-s_{t-m})+(1-\alpha)(\ell_{t-1}+\phi\,b_{t-1})", "Nivel."),
            (r"b_t=\beta\,(\ell_t-\ell_{t-1})+(1-\beta)\,\phi\,b_{t-1}", "Pendiente amortiguada."),
            (r"s_t=\gamma\,(y_t-\ell_{t-1}-\phi\,b_{t-1})+(1-\gamma)\,s_{t-m}", "Estación."),
            (r"\hat y_{t+h|t}=\ell_t+(\phi+\phi^2+\dots+\phi^h)\,b_t+s_{t+h-m(k+1)}", "Pronóstico: la tendencia se apaga geométricamente."),
        ],
        leyenda="α, β, γ ∈ (0,1) suavizados · φ amortiguación · m período estacional.",
        como_leer="α alto → reacciona rápido al último dato. φ cerca de 1 → la tendencia casi no se apaga.",
        ejemplo="Nivel 100, dato 110, α = 0.3: nuevo nivel = 0.3·110 + 0.7·100 = 103. Solo el 30 % de la sorpresa entra al nivel.",
        asociaciones=["FND-02 Kalman: ETS es un filtro de Kalman con una ganancia fija.",
                      "PHY-03 Hooke: el suavizado es un retorno exponencial hacia el dato."],
        donde_falla=["Con demanda intermitente promedia ceros y picos.", "No usa variables externas (promos, precio)."],
        casos=["La Marina de EE. UU. y sus repuestos.", "El termostato que se ajusta un poco con cada lectura."],
    ),
    "arima": dict(
        titulo="ARIMA / SARIMA",
        modulo="backtest", guia=["PHY-03 Hooke", "FND-04 Gauss"], estructura="retorno al equilibrio",
        pregunta="¿Cómo pronosticar con la memoria que muestran el ACF y el PACF?",
        origen=("Yule (1927) creó el autorregresivo con las manchas solares; Eugen Slutsky (1927) mostró que sumar "
                "ruidos genera ciclos aparentes (media móvil). George Box y Gwilym Jenkins (1970) unieron todo con "
                "la diferenciación en un ciclo identificar–estimar–validar, que dominó la econometría aplicada 30 años."),
        nace=("Un resorte golpeado al azar (AR) con amortiguador que recuerda los golpes recientes (MA). Si el resorte "
              "no tiene punto fijo, se mira su velocidad (diferenciar)."),
        supply=("Gana en series con memoria corta fuerte y quiebres, como la producción manufacturera del diagnóstico. "
                "d sale del módulo B (ADF/KPSS); p y q de las reglas del ACF/PACF; aquí se eligen por AIC entre (1,0), (0,1) y (1,1)."),
        intuicion="Pronostica con combinaciones lineales de valores pasados (AR) y errores pasados (MA), sobre la serie diferenciada d veces.",
        formulas=[
            (r"\Big(1-\sum_{i=1}^{p}\phi_iL^i\Big)(1-L)^d\,y_t=c+\Big(1+\sum_{j=1}^{q}\theta_jL^j\Big)\varepsilon_t",
             "L operador rezago (L yₜ = yₜ₋₁)."),
            (r"\Phi(L^m)\,\phi(L)\,(1-L)^d(1-L^m)^D\,y_t=c+\Theta(L^m)\,\theta(L)\,\varepsilon_t",
             "SARIMA: los mismos polinomios a escala estacional m. Aquí solo si 2 ≤ m ≤ 24."),
        ],
        leyenda="p orden AR · d diferencias · q orden MA · m período estacional.",
        como_leer="Si sus residuos pasan Ljung-Box, el modelo extrajo la memoria disponible.",
        ejemplo="AR(1) con φ = 0.8 y media 100: si hoy hay 120, mañana se pronostica 100 + 0.8·20 = 116, y 112.8 pasado mañana.",
        asociaciones=["PHY-03 Hooke (repo de física): ARIMAX con φ = e^{−Δt/τ}.",
                      "FND-04 Gauss: los coeficientes se estiman por máxima verosimilitud, primo de los mínimos cuadrados.",
                      "QNT-04 GARCH: ARIMA para la media, GARCH para la varianza."],
        donde_falla=["Solo memoria lineal.", "SARIMA con m = 52 es lentísimo: por eso aquí se limita.", "Elegir d mal (sobrediferenciar) mete ruido."],
        casos=["Las manchas solares de Yule.", "Slutsky: ciclos económicos que son ruido sumado."],
    ),
    "croston": dict(
        titulo="Croston con corrección SBA",
        modulo="backtest", guia=["DS-07 Supervivencia", "QNT-07 EVT"], estructura="incertidumbre honesta",
        pregunta="¿Cómo pronosticar demanda que la mayoría de períodos es cero?",
        origen=("John Croston (1972) notó que el suavizado exponencial aplicado a repuestos se dispara después de cada "
                "pedido y cae después de cada cero. Propuso separar el problema: suavizar el tamaño de los pedidos y "
                "el intervalo entre pedidos por separado. Syntetos y Boylan (2005) demostraron que Croston está sesgado "
                "hacia arriba y lo corrigieron con el factor (1 − α/2): SBA."),
        nace="Nació en repuestos: piezas que se piden 3 veces al año, en cantidades muy distintas.",
        supply=("Es el modelo de la familia Intermittent/Lumpy. Su pronóstico es una tasa (unidades por período), no "
                "una predicción de cuándo llegará el pedido: sirve para fijar el nivel de stock, no para el calendario."),
        intuicion="Tasa = tamaño promedio / intervalo promedio, ambos suavizados exponencialmente y corregidos por sesgo.",
        formulas=[
            (r"z_t=\alpha\,y_t+(1-\alpha)\,z_{t-1}\qquad p_t=\alpha\,q_t+(1-\alpha)\,p_{t-1}\qquad (\text{solo cuando }y_t>0)",
             "z tamaño suavizado, p intervalo suavizado, q períodos desde la demanda anterior."),
            (r"\hat y_{t+h}=\left(1-\frac{\alpha}{2}\right)\frac{z_t}{p_t}", "Corrección SBA del sesgo."),
        ],
        leyenda="α suavizado (aquí 0.1) · q intervalo observado.",
        como_leer="Se evalúa con RMSSE, no MASE: MASE premia pronosticar cero (lección del M5, 2020).",
        ejemplo="Tamaño suavizado 12, intervalo 4, α = 0.1: 0.95·12/4 = 2.85 unidades por período.",
        asociaciones=["Módulo G Syntetos-Boylan: decide cuándo usarlo.",
                      "DS-07 Supervivencia: el intervalo entre demandas es un tiempo-hasta-evento.",
                      "IMAPA/TSB: variantes para lumpy y obsolescencia."],
        donde_falla=["No ve obsolescencia (la demanda se apaga): TSB sí.", "No da intervalos de predicción por sí solo."],
        casos=["Repuestos de aviones y de la Marina."],
    ),
    "backtest": dict(
        titulo="Backtest con origen móvil · MASE y RMSSE",
        modulo="backtest", guia=["QNT-10 Walk-Forward Backtesting", "DS-04 Conformal"], estructura="incertidumbre honesta",
        pregunta="¿El modelo recomendado le gana al naive en datos que no vio, de forma repetida?",
        origen=("William Sharpe (1966) creó la razón que lleva su nombre para comparar fondos; Andrew Lo (2002) mostró "
                "cuánto se infla con autocorrelación, y Marcos López de Prado (2018) cuánto miente un backtest que se "
                "probó muchas veces. En forecasting, Tashman (2000) formalizó el origen móvil; Hyndman y Koehler (2006) "
                "propusieron el MASE, y la competencia M5 (2020) el RMSSE para demanda intermitente."),
        nace=("En finanzas: una estrategia que 'hubiera ganado' en el pasado no prueba nada si se eligió mirando ese "
              "mismo pasado. Hay que simular que no se conocía el futuro."),
        supply=("Es la regla que cierra el diagnóstico: el modelo solo se recomienda si baja el error al menos 5 % y "
                "gana en ≥ 70 % de las 10 ventanas. Con esa regla, la tasa de victorias falsas medida fue 17 %."),
        intuicion=("Se corta la serie en 10 puntos al final; en cada uno se entrena con lo anterior y se pronostica el "
                   "siguiente horizonte. El error se escala por el del naive dentro de la muestra para que sea comparable entre series."),
        formulas=[
            (r"MASE=\frac{\frac1h\sum_{j=1}^{h}|y_{T+j}-\hat y_{T+j}|}{\frac{1}{T-m}\sum_{t=m+1}^{T}|y_t-y_{t-m}|}",
             "Error absoluto medio escalado por el naive (m = 1) o el seasonal naive (m = período)."),
            (r"RMSSE=\sqrt{\frac{\frac1h\sum_{j=1}^{h}(y_{T+j}-\hat y_{T+j})^2}{\frac{1}{T-m}\sum_{t=m+1}^{T}(y_t-y_{t-m})^2}}",
             "Versión cuadrática (M5): no premia pronosticar cero."),
            (r"\text{gana}\iff \overline{E}_{\text{modelo}}\le 0.95\,\overline{E}_{\text{baseline}}\ \ \wedge\ \ \frac{1}{K}\sum_{k=1}^{K}\mathbb 1\{E_k^{\text{modelo}}<E_k^{\text{baseline}}\}\ge 0.7",
             "K = 10 ventanas."),
        ],
        leyenda="T fin del entrenamiento · h horizonte · K ventanas · Eₖ error escalado en la ventana k.",
        como_leer="MASE 0.5 = la mitad del error del naive. Mira también en cuántas ventanas gana: un promedio puede esconder una sola ventana afortunada.",
        ejemplo="ETS con MASE 0.51 contra naive 1.05 y 9 de 10 ventanas ganadas: gana con holgura y de forma consistente.",
        asociaciones=["QNT-10 del repo quant.", "DS-04 Conformal: los residuos del backtest dan intervalos con cobertura.",
                      "Error transversal de la Guía: sobreajuste y data snooping."],
        donde_falla=["10 ventanas al final miden el pasado reciente; un régimen nuevo puede invertir el ranking.",
                     "Probar muchos modelos y quedarse con el mejor infla el resultado (López de Prado)."],
        casos=["La dieta que 'funcionó' en el grupo que la diseñó.", "La replicación de ensayos clínicos."],
    ),
}
