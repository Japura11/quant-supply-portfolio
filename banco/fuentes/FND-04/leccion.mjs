export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_trimestral");
  const dia = (s) => Date.parse(s);
  return {
    obs: d.observado, y: d.observado.map(Math.log), t: d.fechas.map((s) => (dia(s) - dia(d.fechas[0])) / 86400000 / 365.25),
    ejeX: d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 3 === 1),
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "fnd-04",
  title: "¿Qué recta describe mejor al PBI?",
  about: "Mínimos cuadrados · PBI trimestral del INEI",
  variants: [{ name: "pbi", label: "PBI trimestral", defaults: { pendiente: 3.25, arranque: 0 } }],
  controls: [
    { id: "pendiente", label: "Crecimiento por año", min: 2, max: 4.5, step: 0.25, unit: "%" },
    { id: "arranque", label: "Arranque respecto a la mejor", min: -8, max: 8, step: 2, unit: "%" },
  ],
  telemetry: [
    { id: "pendiente", label: "Crecimiento", formatSrc: "(s) => s.pendiente.toFixed(2) + '% anual'" },
    { id: "r2", label: "Variación explicada", formatSrc: "(s) => (100 * s.r2).toFixed(1) + '%'" },
    { id: "extra", label: "Error extra sobre la mejor", formatSrc: "(s) => s.extra.toFixed(1) + '%'" },
  ],
  steps: [
    paso("La recta", "¿Qué recta resume al PBI?", "El PBI trimestral sube año tras año. Una línea de crecimiento constante lo resume con dos números: cuánto crece por año y desde dónde parte en 2007.", { focus: ["dato", "recta"], callouts: [{ target: "recta", label: "Tu recta", place: "bottom" }] }),
    paso("El error", "¿Cómo se mide qué tan mala es una recta?", "A cada trimestre se le mide la distancia a la recta. Esa distancia se eleva al cuadrado, para que arriba y abajo no se cancelen, y se suman todas.", { focus: ["errores"], callouts: [{ target: "barras", label: "Cada barra es un error", place: "top" }] }),
    paso("Una mala", "¿Y si la recta es mala?", "Una recta que crece 2% por año y arranca 6% más abajo se queda corta casi siempre. Su error total es casi diez veces el de la mejor.", { sim: { pendiente: 2, arranque: -6 }, focus: ["recta", "mejor", "errores"], callouts: [{ target: "recta", label: "Se queda corta", place: "top" }] }),
    paso("La mejor", "¿Cuál es la recta con menos error?", "La que minimiza la suma de cuadrados crece 3.25% por año y explica 88.7% de la variación del PBI. Las dos líneas coinciden.", { sim: { pendiente: 3.25, arranque: 0 }, focus: ["recta", "mejor", "errores"] }),
    paso("Ahora tú", "¿Puedes acercarte al mínimo?", "Mueve el crecimiento y el arranque. Si cambias uno, quizá el otro tenga que compensarlo.", {
      sim: { pendiente: 2, arranque: -6 },
      tryOut: { prompt: "Deja el error extra en 10% o menos.", checkSrc: "(sim) => sim.extra <= 10", successText: "Con 3.25% por año y un arranque 2% más alto, el error extra es 9.0%." },
    }),
  ],
});
