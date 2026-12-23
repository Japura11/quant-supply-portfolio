export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "importaciones_fob");
  const ejeX = d.fechas_oos.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas_oos[i].slice(5, 7) === "01");
  return {
    real: d.real_oos, pEts: d.pred_ets, pBase: d.pred_base, mEts: d.mase_ets_origen, mBase: d.mase_base_origen,
    origenes: d.fechas_origen.map((f) => f.slice(0, 7)), h: d.real_oos.length / d.mase_ets_origen.length, ejeX,
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "qnt-10",
  title: "¿Un pronóstico funciona si no ve el futuro?",
  about: "Backtest walk-forward · Importaciones FOB del BCRP",
  variants: [{ name: "fob", label: "Importaciones FOB", defaults: { corte: 10 } }],
  controls: [{ id: "corte", label: "Corte histórico", min: 1, max: 10, step: 1, unit: "" }],
  telemetry: [
    { id: "fecha", label: "Corte", formatSrc: "(s) => s.fecha" },
    { id: "ets", label: "Error ETS / ingenuo", formatSrc: "(s) => s.ets.toFixed(2) + ' / ' + s.ingenuo.toFixed(2)" },
    { id: "acum", label: "Promedio hasta aquí", formatSrc: "(s) => s.acumEts.toFixed(2) + ' / ' + s.acumIngenuo.toFixed(2)" },
  ],
  steps: [
    paso("El corte", "¿Cómo se prueba un pronóstico sin ver el futuro?", "Cada corte es un día del pasado. Se pronostican los seis meses siguientes usando solo datos anteriores. Después se compara con lo que de verdad pasó.", {
      sim: { corte: 1 }, focus: ["real", "pEts", "corteV"], callouts: [{ target: "pEts", label: "Pronóstico ETS", place: "top" }],
    }),
    paso("Dos rivales", "¿Contra qué se compara?", "ETS es un modelo que aprende nivel, tendencia y ciclo anual. El ingenuo repite el último dato durante seis meses. En el primer corte, ETS se equivoca más: 1.08 contra 0.72.", {
      sim: { corte: 1 }, focus: ["pEts", "pBase", "real", "bEts", "bBase"], callouts: [{ target: "bEts", label: "Error de ETS", place: "top" }],
    }),
    paso("Otro corte", "¿Y en otro día del pasado?", "En 2023-05 el resultado cambia: ETS tiene error 0.53 y el ingenuo 1.07. Un solo corte no basta para juzgar. Por eso se repite en diez cortes.", {
      sim: { corte: 4 }, focus: ["pEts", "pBase", "real", "bEts", "bBase"],
    }),
    paso("El balance", "¿Quién gana al final?", "Promediando los diez cortes, ETS tiene error 0.73 y el ingenuo 0.92, 21.4% menos. ETS gana en 70% de los cortes. La prueba de Diebold-Mariano da p 0.041: la ventaja no parece casual, aunque el margen es estrecho.", {
      sim: { corte: 10 }, focus: ["errores", "bEts", "bBase"],
    }),
    paso("Ahora tú", "¿En qué corte el ingenuo le gana a ETS?", "Cambia el corte y compara las barras rosa y ámbar. Busca uno donde el modelo sencillo salga mejor.", {
      sim: { corte: 10 },
      tryOut: { prompt: "Elige un corte donde el ingenuo le gane a ETS.", checkSrc: "(sim) => sim.dif >= 0.01", successText: "En el corte 1 (2021-11), ETS tiene error 1.08 y el ingenuo 0.72." },
    }),
  ],
});
