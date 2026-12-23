# 00 · Diagnóstico antes que modelo

**Sube una serie y recibe tres cosas:** qué tipo de serie es, qué modelo usar (y cuál no) y cómo calcular su stock de seguridad. Todo se respalda con un backtest contra el pronóstico ingenuo.

> **Principio:** cada test estadístico tiene una consecuencia de modelado, y la última palabra la tiene el backtest contra el naive. Un modelo que no le gana al ingenuo solo suma costo de mantenimiento.

Los diez modelos del portafolio (01-10) responden *cómo* modelar. Este módulo responde la pregunta anterior: *qué* hay que modelar. Implementa la Fase 3 (EDA) del **Quant-Supply Framework v5** como una app.

```bash
pip install -r requirements.txt
streamlit run app.py
```

---

## Fig 1 · El banco de diagnóstico

![Banco de diagnóstico](assets/banco_diagnostico.png)

La figura funciona como un instrumento de laboratorio. Se construyó con el kit de [Anatomy](https://github.com/wheresryan22/anatomy) (MIT), que parte de una idea: **el objeto es la explicación**. Nada de cajas y flechas; cada pieza del banco hace el trabajo de un test.

| Pieza del banco | Qué mide | Umbrales marcados (spec v5) |
|---|---|---|
| Tira del registrador | La serie, normalizada. El cabezal la recorre y la lectura muestra la fecha y el valor. | — |
| Reloj **A** | CV (previsibilidad relativa) | 0.5 · 1.0 → clases X / Y / Z |
| Reloj **B** | p-valor del ADF | 0.05 → a la izquierda hay "correa" (estacionaria) |
| Reloj **C** | Curtosis | 3 (Normal) · 5 (zona EVT) |
| Reloj **D** | Fuerza estacional Fs (STL) | 0.3 · 0.6 |
| Placa con pasador | Cuadrante de Syntetos-Boylan | ADI 1.32 · CV² 0.49 |
| Selector rotativo | El modelo que le ganó al baseline | Naive · Seasonal naive · ETS · ARIMA · Croston |

La app reemplaza los datos de la figura por los de tu serie. Las agujas, el pasador y el selector se mueven a sus valores con resortes. Para reconstruirla (solo si cambias el diseño): `cd figura && node build.mjs && node build.mjs --light`.

---

## Antes del modelo: calidad del dato

La app revisa primero si el dato es creíble y luego dice qué métodos del atlas se acomodan a él ([`diagnostico/calidad.py`](diagnostico/calidad.py)).

1. **Nueve revisiones:** cantidad, celdas ilegibles, fechas repetidas, huecos, valores pegados, ceros y negativos, errores de digitación, períodos extremos y actualidad. Cada una dice qué encontró y qué hacer.
2. **Siete rasgos:** tendencia, estación, centro estable, inercia, volatilidad, colas y atípicos.
3. **Treinta reglas:** una por método. Comparan los rasgos con lo que el método exige y responden *se acomoda*, *con cuidado* o *no va*, con el motivo.

Contraste contra el [banco de pruebas](../banco) (22 métodos en 9 series peruanas): cuando la regla dice *se acomoda*, el método funcionó 86 de 103 veces; cuando dice *no va*, no funcionó 69 de 73. Son las mismas nueve series con las que se revisó la medida de estación, así que en series nuevas el acierto puede ser menor. Para repetirlo: `python banco/calidad.py`.

---

## El recorrido: seis módulos, una decisión

```
CSV ─► limpieza (fail-loud) ─► A Perfil ─► B Estacionariedad ─► C Distribución ─► D Estructura ─► F Outliers ─► G Tipo de demanda
                                                                                                                        │
                        Tabla Maestra v5 (la regla) ─► candidatos ─► backtest de origen móvil vs mejor baseline (la evidencia)
                                                                                                                        │
                                                                          recomendación + método de stock de seguridad
```

| Módulo | Pregunta de negocio | Pruebas | Analogía | Qué decide |
|---|---|---|---|---|
| **A** Perfil | ¿Cuántos datos tengo y cómo se ven? | n, CV, % ceros, asimetría, curtosis, percentiles | El triaje de emergencias: signos vitales antes de cualquier examen | Si hay historia suficiente, si la demanda es intermitente, clase X/Y/Z |
| **B** Estacionariedad | ¿Tiene un centro estable o deriva? ¿Cambió de reglas? | ADF, KPSS, Phillips-Perron, Hurst R/S, QLR sup-F | Perro con correa vs. perro suelto | d de ARIMA, memoria, quiebres |
| **C** Distribución | ¿Es una campana? | Shapiro-Wilk, Anderson-Darling, Jarque-Bera, AIC (Normal, Log-normal, Gamma) | La talla de ropa: el SS clásico asume talla M | Cómo calcular el stock de seguridad |
| **D** Estructura | ¿Cuánta memoria tiene? ¿Se repite? ¿La varianza es estable? | ACF/PACF, Ljung-Box, STL (Fs, Ft), ARCH | El electrocardiograma de la serie | Componente estacional y SS dinámico |
| **F** Outliers | ¿Hay piedras en el arroz? | z robusto (MAD), IQR ×3 | Sacar las piedras sin botar los granos grandes | Qué clasificar antes de modelar |
| **G** Tipo de demanda | ¿Qué familia de modelo es compatible? | Syntetos-Boylan (ADI, CV²) | El tipo de sangre antes de recetar | Smooth, Erratic, Intermittent o Lumpy |

Cada prueba tiene en la app una ficha con la pregunta que responde, una analogía, cómo leerla, con qué módulo del portafolio se conecta y dónde falla.

**El módulo E queda fuera a propósito.** Exógenas y causalidad (Granger, CCF, VIF) necesitan más de una serie, y esta app recibe una.

---

## La regla y la evidencia

**La regla** es la Tabla Maestra EDA → MODELO de la spec v5: con la firma de la serie, propone candidatos y descarta otros con su razón (p. ej. Croston queda fuera si no hay ceros, y ARIMA si el 60% de los períodos son cero).

**La evidencia** es un backtest de origen móvil de hasta 10 ventanas. Los candidatos compiten contra el **mejor** de los dos ingenuos (naive y seasonal naive). Para reemplazar al baseline, un retador tiene que:

1. bajar el error escalado promedio al menos 5%, **y**
2. ganar en al menos el 70% de las ventanas.

La métrica es **MASE**, salvo con demanda intermitente: ahí se usa **RMSSE**, porque MASE premia pronosticar cero (la lección de la competencia M5).

Si la regla y la evidencia no coinciden, gana la evidencia y la app lo dice.

### Resultados con los datasets precargados

| Serie | Firma | Recomendación |
|---|---|---|
| PBI mensual (BCRP, real) | Raíz unitaria, estacionalidad moderada, ARCH | **ETS**: MASE 0.51 vs 1.05 del seasonal naive |
| Producción manufacturera (BCRP, real) | Tendencia determinista, quiebre 2020-10, curtosis 12 | **ARIMA**: 16% menos error que el naive; SS al 99% con EVT |
| Tipo de cambio (BCRP, real) | Raíz unitaria, sin estacionalidad | **Naive**: ningún modelo le gana a "mañana igual que hoy" |
| Consumo masivo semanal (sintético) | Estacionalidad fuerte (Fs 0.93) | **ETS**: 48% menos error que el seasonal naive |
| Repuesto de baja rotación (sintético) | 63% de ceros, cuadrante Lumpy | **Croston SBA**: RMSSE 0.59 vs 0.85 |

Tres veredictos distintos con cinco series: el diagnóstico decide, no la costumbre.

---

## Robustez: cómo se calibró

- **Falsos positivos medidos, no supuestos.** En 30 paseos aleatorios, donde el naive es el modelo correcto por construcción, un retador "gana" por azar el 17% de las veces con estas reglas. Con 5 ventanas y sin la regla del 70% era el 40%.
- **Quiebres sin espejismos.** En niveles, un paseo aleatorio da un sup-F de ~200 (espurio). Por eso, cuando hay raíz unitaria, el QLR se corre sobre las diferencias y sin tendencia: 3% de falsos positivos en 60 paseos aleatorios, contra un 5% nominal.
- **Fail-loud en la carga.** Columnas inexistentes, menos de 12 períodos o fechas ilegibles detienen el diagnóstico con un mensaje útil. Las fechas repetidas se suman y los huecos se rellenan con cero, y cada corrección queda registrada en la bitácora que muestra la app.
- **Umbrales en un solo lugar.** `diagnostico/config.py` documenta cada umbral con la regla de la spec que lo justifica.
- **Pruebas.** `python -m pytest tests -q`: 14 pruebas, entre ellas las de calibración, quiebre sintético, intermitencia, fallos de carga y los 5 datasets de punta a punta.

---

## Estructura

```
00_Diagnostico/
├── app.py                     ← Streamlit: respuesta primero, luego el banco, luego el detalle
├── diagnostico/
│   ├── config.py              ← umbrales de la spec v5
│   ├── carga.py               ← limpieza y validación (fail-loud)
│   ├── perfil_y_distribucion.py  ← módulos A, C, F, G
│   ├── estructura_temporal.py    ← módulos B, D
│   ├── backtest.py            ← origen móvil, naive / seasonal naive / ETS / ARIMA / Croston SBA
│   ├── recomendador.py        ← Tabla Maestra + backtest → recomendación
│   ├── textos.py              ← fichas: pregunta, analogía, lectura, asociaciones, dónde falla
│   ├── graficos.py            ← gráficos anotados
│   └── figura.py              ← inyecta el diagnóstico en la figura Anatomy
├── figura/                    ← build.mjs + kit de Anatomy (MIT) + HTML generado
├── datos/                     ← catálogo YAML, conector BCRP en vivo con caché (24 h), 7 series BCRP + 2 sintéticas
└── tests/
```

## Datos

- `catalogo.yaml`: única fuente de nombres, códigos, unidades y dominios para las series BCRP (las 7 del diagnóstico más las usadas en los notebooks 04 y 09).
- `bcrp.py`: conector en vivo contra la [API pública del BCRP](https://estadisticas.bcrp.gob.pe/estadisticas/series/ayuda/api) con reintentos (espera creciente ante protección HTML) y caché local en `datos/cache/` válida por 24 h. Si falla la red, cae al caché previo o al CSV congelado e informa el origen; nunca simula.
- `bcrp_*.csv`: 7 series BCRP congeladas como respaldo local (`PN01770AM` PBI mensual, `PN02079AM` producción manufacturera, `PN01210PM` tipo de cambio bancario promedio, `PN38705PM` IPC Lima Metropolitana, `PN07819NM` tasa interbancaria MN, `PN01652XM` cobre LME y `PN38718BM` importaciones FOB). `python datos/descargar_datos.py` las refresca hasta hoy (o `--hasta 2025-12`).
- `sintetico_*.csv`: series simuladas con semilla fija. Existen para mostrar ramas del diagnóstico que una serie macro no tiene (intermitencia, campañas semanales) y se declaran como sintéticas en el nombre del archivo y en la app.

## Créditos

La figura usa el kit de [Anatomy](https://github.com/wheresryan22/anatomy) © wheresryan22, licencia MIT (`figura/kit/LICENSE-anatomy`).
