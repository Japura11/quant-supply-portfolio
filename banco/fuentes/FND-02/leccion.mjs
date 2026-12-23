export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_trimestral");
  return {
    z: d.nivel_kalman.map((v, i) => v + d.ruido[i]), nivel: d.nivel_kalman, k: d.ganancia_k, choque: d.fechas.indexOf("2020-04-01"),
    ejeX: d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 3 === 1),
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "fnd-02",
  title: "¿Cuánto confiar en el dato nuevo?",
  about: "Filtro de Kalman · PBI trimestral del INEI",
  variants: [{ name: "pbi", label: "PBI trimestral", defaults: { ganancia: 0.7287 } }],
  controls: [{ id: "ganancia", label: "Confianza en el dato nuevo (ganancia)", min: 0.0287, max: 0.9287, step: 0.05, unit: "" }],
  telemetry: [
    { id: "ganancia", label: "Ganancia", formatSrc: "(s) => s.ganancia.toFixed(2)" },
    { id: "retraso", label: "Retraso medio", formatSrc: "(s) => s.retraso.toFixed(2) + ' trim.'" },
    { id: "cambioMedio", label: "Cambio del filtro", formatSrc: "(s) => s.cambioMedio + ' por trim.'" },
    { id: "enChoque", label: "Filtro en 2020 T2", formatSrc: "(s) => s.enChoque" },
  ],
  steps: [
    paso("La serie", "¿Qué parte del PBI es ruido?", "El PBI trimestral sube y baja en zigzag. Una parte es el nivel de fondo y otra es ruido pasajero. La corrida estima que el ruido es 34% de la variación total.", { focus: ["dato"], callouts: [{ target: "dato", label: "PBI sin efecto estacional", place: "bottom" }] }),
    paso("El filtro", "¿Cuánto pesa el dato nuevo?", "Cada trimestre el filtro corrige su estimado con el dato nuevo. La ganancia dice cuánto pesa ese dato. La corrida estima 0.73.", { focus: ["filtro", "barras"], callouts: [{ target: "barras", label: "Peso del dato de hoy", place: "right" }] }),
    paso("Poca confianza", "¿Qué pasa si confío poco en el dato?", "Con ganancia 0.13 el filtro casi no se mueve. En el segundo trimestre de 2020 el dato cae a unos 98 mil millones y el filtro sigue en 127 mil millones.", { sim: { ganancia: 0.1287 }, focus: ["filtro", "choque", "dato"], callouts: [{ target: "filtro", label: "Llega tarde", place: "top" }] }),
    paso("Mucha confianza", "¿Y si confío casi todo en el dato?", "Con ganancia 0.93 el filtro llega casi a tiempo, cerca de 100 mil millones en 2020. Pero ya no limpia nada: se mueve casi tanto como el dato.", { sim: { ganancia: 0.9287 }, focus: ["filtro", "choque", "dato"], callouts: [{ target: "filtro", label: "Copia el ruido", place: "bottom" }] }),
    paso("Ahora tú", "¿Puedes filtrar sin llegar tarde?", "Busca el punto medio. El retraso medio es la edad promedio de los datos que usa el filtro, en trimestres.", {
      sim: { ganancia: 0.7287 },
      tryOut: { prompt: "Baja la ganancia hasta que el filtro cambie menos de 1800 por trimestre y tarde un trimestre o menos.", checkSrc: "(sim) => sim.retraso <= 1 && sim.cambioMedio <= 1800", successText: "Con ganancia 0.53 o 0.58 el filtro se mueve menos y todavía tarda menos de un trimestre." },
    }),
  ],
});
