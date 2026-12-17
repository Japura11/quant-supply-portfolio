export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "pbi_mensual");
  return {
    fechas: datos.fechas_prueba, real: datos.real, gb: datos.prediccion_gb, ingenuo: datos.ingenuo_estacional,
    ejeX: datos.fechas_prueba.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => datos.fechas_prueba[i].slice(5, 7) === "01"),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-05",
  title: "¿Le gana Boosting a repetir el año pasado?",
  about: "Gradient Boosting · PBI mensual del BCRP",
  variants: [{ name: "pbi", label: "PBI mensual", defaults: { meses: 38 } }],
  controls: [{ id: "meses", label: "Meses de prueba", min: 12, max: 38, step: 2, unit: "meses" }],
  telemetry: [
    { id: "maeGb", label: "Error de Boosting", formatSrc: "(s) => s.maeGb.toFixed(3) + ' pts'" },
    { id: "maeIng", label: "Error del ingenuo", formatSrc: "(s) => s.maeIng.toFixed(3) + ' pts'" },
    { id: "ventaja", label: "Ventaja de Boosting", formatSrc: "(s) => s.ventaja.toFixed(1) + '%'" },
  ],
  steps: [
    paso("El rival", "¿Contra qué hay que competir?",
      "La línea azul es la variación mensual real del PBI. La línea ámbar es el pronóstico ingenuo: repetir lo que pasó el mismo mes del año anterior. Un pronóstico complejo solo sirve si le gana a esto.",
      { focus: ["real", "ingenuo"] }),
    paso("Los árboles", "¿Cómo se arma un pronóstico con muchos árboles?",
      "Boosting suma ochenta árboles de decisión pequeños. Cada árbol corrige un poco el error que dejó el anterior. Como pistas usa los meses anteriores y el mes del año. La pista que más pesó fue el mes del año.",
      { focus: ["boosting", "real"], callouts: [{ target: "boosting", label: "Pronóstico de Boosting", place: "bottom" }] }),
    paso("El marcador", "¿Quién se equivoca menos en los 38 meses?",
      "Con los 38 meses de prueba, Boosting se equivoca 1.463 puntos por mes y el ingenuo 1.507. La ventaja es de 2.9%. Las barras cian son los meses que gana Boosting.",
      { sim: { meses: 38 }, focus: ["ahorro", "barras"], callouts: [{ target: "barras", label: "Meses donde Boosting ahorra error", place: "top" }] }),
    paso("La ventana", "¿Y si solo miramos los últimos meses?",
      "Si la prueba se acorta a los últimos veinticuatro meses, el ingenuo se equivoca 1.148 y Boosting 1.245. La ventaja se vuelve negativa. Ganar por poco depende de qué meses se miren.",
      { sim: { meses: 24 }, focus: ["serie", "ahorro"] }),
    paso("Ahora tú", "Encuentra dónde el ingenuo gana",
      "Acorta la prueba con el control. Mira cuándo la ventaja deja de ser positiva.",
      {
        sim: { meses: 38 },
        tryOut: {
          prompt: "Acorta la prueba hasta que el ingenuo le gane o empate a Boosting.",
          checkSrc: "(sim) => sim.ventaja <= 0",
          successText: "Con 34 meses o menos el ingenuo ya gana o empata: la ventaja de Boosting no es estable.",
        },
      }),
  ],
});
