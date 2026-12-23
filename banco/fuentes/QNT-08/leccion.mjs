export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_trimestral");
  const z = d.spread_z; let iMin = 0; z.forEach((v, i) => { if (v < z[iMin]) iMin = i; });
  const ejeX = d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 4 === 2);
  return { serie: d.serie_observada, equilibrio: d.equilibrio, spread: z, fechas: d.fechas, vida: d.vida_media, iMin, ejeX };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "qnt-08",
  title: "¿Cuánto tarda en cerrarse la brecha del PBI?",
  about: "Cointegración y reversión · PBI trimestral y IPC de Lima",
  variants: [{ name: "pbi", label: "PBI trimestral", defaults: { z0: 2 } }],
  controls: [{ id: "z0", label: "Desvío inicial (σ)", min: 0.5, max: 4, step: 0.5, unit: "σ" }],
  telemetry: [
    { id: "z0", label: "Desvío inicial", formatSrc: "(s) => s.z0.toFixed(1) + 'σ'" },
    { id: "mitad", label: "Se reduce a la mitad", formatSrc: "(s) => s.vida.toFixed(1) + ' trim.'" },
    { id: "cierre", label: "Llega a ±0.5σ", formatSrc: "(s) => s.cierre.toFixed(1) + ' trim.'" },
  ],
  steps: [
    paso("El par", "¿Hay un equilibrio entre el PBI y el IPC?", "El PBI trimestral y la línea de equilibrio calculada con el IPC de Lima suben juntos desde 2010. Que suban juntos no prueba que uno cause al otro: ambos crecen con el tiempo. Lo que se prueba es que la brecha entre ellos vuelve a cerrarse.", {
      focus: ["dato", "equilibrio"], callouts: [{ target: "equilibrio", label: "Equilibrio con el IPC", place: "top" }],
    }),
    paso("El desvío", "¿Qué es el desvío?", "Es la distancia entre el PBI real y su equilibrio, medida en veces su variación habitual (σ). En el segundo trimestre de 2020 llegó a -5.25. En el modelo de corrección, el PBI ajusta la brecha; el IPC no (p 0.747).", {
      focus: ["dato", "equilibrio"], callouts: [{ target: "dato", label: "Pandemia: brecha mayor", place: "bottom" }],
    }),
    paso("El cierre", "¿Cuánto tarda en cerrarse?", "Un desvío de 2σ se reduce a la mitad cada 1.1 trimestres. Entra en la franja de ±0.5σ en 2.3 trimestres. Si el desvío fuera hacia abajo, el cierre sería igual.", {
      sim: { z0: 2 }, focus: ["camino", "pasos", "zona"], callouts: [{ target: "camino", label: "Desvío que se cierra", place: "top" }],
    }),
    paso("Más grande", "¿Un desvío mayor tarda mucho más?", "Con un desvío de 4σ, la brecha tarda 3.4 trimestres en entrar en la franja. Duplicar el desvío solo suma una mitad de vida: 1.1 trimestres.", {
      sim: { z0: 4 }, focus: ["camino", "mitadV", "cierreV"],
    }),
    paso("Ahora tú", "¿Qué desvío se cierra en menos de dos trimestres?", "Cambia el tamaño del desvío y mira cuánto tarda en llegar a la franja de ±0.5σ.", {
      sim: { z0: 2 },
      tryOut: { prompt: "Elige un desvío que entre en la franja de ±0.5σ en menos de dos trimestres.", checkSrc: "(sim) => sim.cierre < 2", successText: "Con un desvío de 1.5σ la brecha entra en la franja en 1.8 trimestres." },
    }),
  ],
});
