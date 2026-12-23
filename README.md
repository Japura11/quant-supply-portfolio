# Quant-Supply Portfolio

**Framework:** Quant-Supply Framework v4  
**Autor:** Richard Alburquerque — [@Japura11](https://github.com/Japura11)  
**Descripción:** Portafolio de notebooks que aplica modelos cuantitativos de finanzas a Supply Chain. Dos notebooks por modelo: origen financiero + adaptación a Supply Chain con datos peruanos.

![Monte Carlo bootstrap](assets/monte_carlo_bootstrap.gif)

## 00 · Diagnóstico antes que modelo (app)

Sube una serie y la app dice qué tipo de serie es (módulos A–G de la Fase 3 EDA), qué modelo usar y cuál descartar, y cómo calcular su stock de seguridad. Antes revisa la calidad del dato y dice cuáles de los 30 métodos del atlas se acomodan. La recomendación sale de la Tabla Maestra EDA → MODELO y se confirma con un backtest de origen móvil contra el mejor pronóstico ingenuo.

```bash
cd 00_Diagnostico && pip install -r requirements.txt && streamlit run app.py
```

[Ver detalle →](00_Diagnostico/README.md)

## Banco de pruebas · 30 métodos sobre 9 series peruanas

[![Banco de pruebas](assets/banco_de_pruebas.png)](https://japura11.github.io/quant-supply-portfolio/)

**[Abrir el banco de pruebas →](https://japura11.github.io/quant-supply-portfolio/)**

Treinta métodos de finanzas, física y ciencia de datos, corridos sobre las mismas nueve series reales: siete del BCRP, el PBI trimestral del INEI y el índice diario de la Bolsa de Lima. De los 270 cruces, 104 funcionan, 30 corren pero no mejoran a algo más simple, 11 fallan su control y 125 no aplican. Las fallas se muestran con su motivo.

- **Resultado:** el gráfico y las cifras de cada método en cada serie.
- **Anatomía y explicación interactiva:** en 23 métodos, una figura que muestra la idea como una máquina y una lección para mover sus controles.
- **Calidad de datos:** revisa cada serie (huecos, errores de digitación, datos viejos), mide cómo se comporta y dice qué métodos se acomodan. La app de arriba hace lo mismo con tu CSV. En estas nueve series, cuando dice «se acomoda» el método funcionó 86 de 103 veces.

```bash
python banco/nucleo.py    # corre los métodos sobre los datos congelados al 2026-12-16
python banco/calidad.py   # revisa las series y mide si el módulo acierta
python banco/pagina.py    # arma la página en docs/
```

## 01–10 · Modelos de referencia

> Los notebooks se visualizan en **nbviewer** (GitHub no renderiza `.ipynb` directamente).

| # | Modelo | Finance Concept | Supply Adaptation |
|---|--------|----------------|-------------------|
| 01 | RSI / MACD | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/01_RSI_MACD_Demand/1_Finance_Concept.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/01_RSI_MACD_Demand/2_Supply_Adaptation.ipynb?flush_cache=true) |
| 02 | Volume & Demand Profile | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/02_Volume_Demand_Profile/1_Finance_Concept_VDP.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/02_Volume_Demand_Profile/2_Supply_Adaptation_VDP.ipynb?flush_cache=true) |
| 03 | HMM Regime Switching | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/03_HMM_Regime_Switching/1_Finance_Concept_HMM.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/03_HMM_Regime_Switching/2_Supply_Adaptation_HMM.ipynb?flush_cache=true) |
| 04 | GARCH Volatility | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/04_GARCH_Volatility/1_Finance_Concept_GARCH.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/04_GARCH_Volatility/2_Supply_Adaptation_GARCH.ipynb?flush_cache=true) |
| 05 | HAR Realized Volatility | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/05_HAR_RV/1_Finance_Concept_HAR_RV.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/05_HAR_RV/2_Supply_Adaptation_HAR_RV.ipynb?flush_cache=true) |
| 06 | Hurst Exponent | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/06_Hurst_Exponent/1_Finance_Concept_Hurst_Exponent.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/06_Hurst_Exponent/2_Supply_Adaptation_Hurst_Exponent.ipynb?flush_cache=true) |
| 07 | Quantile / EVT | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/07_Quantile_EVT/1_Finance_Concept_EVT.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/07_Quantile_EVT/2_Supply_Adaptation_EVT.ipynb?flush_cache=true) |
| 08 | Cointegration Spread | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/08_Cointegration_Spread/1_Finance_Concept_Cointegration_Spread.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/08_Cointegration_Spread/2_Supply_Adaptation_Cointegration_Spread.ipynb?flush_cache=true) |
| 09 | Factor Models / PCA | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/09_Factor_PCA/1_Finance_PCA.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/09_Factor_PCA/2_Supply_PCA.ipynb?flush_cache=true) |
| 10 | Backtesting Framework | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/10_Backtesting_Framework/1_Finance_Backtesting.ipynb?flush_cache=true) | [ver](https://nbviewer.org/github/Japura11/quant-supply-portfolio/blob/main/10_Backtesting_Framework/2_Supply_Backtesting.ipynb?flush_cache=true) |

---

## Estructura del repositorio

```
quant-supply-portfolio/
├── 00_Diagnostico/          ← app Streamlit: diagnóstico → modelo recomendado
├── banco/                   ← banco de pruebas: métodos, datos, resultados y reportes
├── docs/                    ← página publicada del banco de pruebas
├── assets/
├── 01_RSI_MACD_Demand/
├── 02_Volume_Demand_Profile/
├── 03_HMM_Regime_Switching/
├── 04_GARCH_Volatility/
├── 05_HAR_RV/
├── 06_Hurst_Exponent/
├── 07_Quantile_EVT/
├── 08_Cointegration_Spread/
├── 09_Factor_PCA/
└── 10_Backtesting_Framework/
```

Cada carpeta contiene:
```
XX_Nombre_Modelo/
├── 1_Finance_Concept.ipynb   ← modelo en su campo financiero de origen
├── 2_Supply_Adaptation.ipynb ← misma lógica aplicada a Supply Chain (datos peruanos)
├── README.md                 ← teoría, fórmulas, dataset, referencias
└── data/                     ← outputs: PNGs y CSVs generados
```

---

## Metodología

Cada modelo sigue el mismo flujo:
1. **Teoría** — origen histórico, intuición, desarrollo matemático
2. **Finance Concept** — dataset financiero real o simulado calibrado
3. **Supply Adaptation** — dataset peruano público (BCRP, INEI, BVL, Minagri)
4. **Dashboard** — 4-5 paneles estandarizados
5. **Conclusiones** — conexión al siguiente modelo

---

## Instalación

```bash
git clone https://github.com/Japura11/quant-supply-portfolio.git
cd quant-supply-portfolio
pip install numpy pandas matplotlib scipy statsmodels scikit-learn arch networkx yfinance
```
