export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "tipo_cambio");
  return {
    historia: d.prob_filtrada_tension, calma: d.estados[0], tension: d.estados[1], A: d.matriz_transicion, hoy: d.estado_actual.prob_tension,
    ejeX: d.fechas.map((f, i) => [i, f]).filter(([, f]) => f.slice(5, 7) === "01" && +f.slice(0, 4) % 3 === 2).map(([i, f]) => [i, f.slice(0, 4)]),
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "qnt-03",
  title: "¿El dólar está en calma o en tensión?",
  about: "Regímenes ocultos HMM · Tipo de cambio",
  variants: [{ name: "dolar", label: "Tipo de cambio", defaults: { cambio: -0.1, meses: 0 } }],
  controls: [
    { id: "cambio", label: "Variación del mes", min: -4, max: 4, step: 0.1, unit: "%" },
    { id: "meses", label: "Meses seguidos así", min: 0, max: 12, step: 1, unit: "" },
  ],
  telemetry: [
    { id: "prob", label: "Tensión", formatSrc: "(s) => s.prob.toFixed(0) + '%'" },
    { id: "estado", label: "Régimen", formatSrc: "(s) => s.estado" },
  ],
  steps: [
    paso("Dos dólares", "El dólar alterna dos formas de moverse", "En calma varía cerca de 0.62% al mes. En tensión varía 1.53%, unas 2.5 veces más. Nadie publica en cuál estamos: hay que deducirlo.", { focus: ["calma", "tension"], callouts: [{ target: "calma", label: "Calma", place: "right" }, { target: "tension", label: "Tensión", place: "right" }] }),
    paso("Deducirlo", "Cada mes da una pista", "Una variación grande casi solo ocurre en tensión. Una pequeña ocurre en ambas. El modelo combina esa pista con lo que creía el mes anterior.", { focus: ["pasado", "umbral"] }),
    paso("Hoy", "Hoy lo más probable es tensión", "Con los datos hasta el último mes, la probabilidad de tensión es 85%. Ese régimen dura en promedio 33 meses y la calma, 16.", { focus: ["pasado", "aqui"] }),
    paso("Un mes quieto", "Un mes tranquilo no basta", "Si el próximo mes el dólar casi no se mueve, la probabilidad de tensión baja a 67%. Sigue siendo lo más probable, porque también hay meses quietos en plena tensión.", { sim: { cambio: -0.1, meses: 1 } }),
    paso("Ahora tú", "Haz que el modelo crea en la calma", "Cambia cuántos meses seguidos se repite la variación y mira cuándo la probabilidad cruza la línea de 50%.", {
      sim: { cambio: -0.1, meses: 1 },
      tryOut: { prompt: "Consigue que el régimen cambie a calma.", checkSrc: "(sim) => sim.prob < 50", successText: "Con variaciones de -0.1%, hacen falta dos meses seguidos para bajar de 50%." },
    }),
  ],
});
