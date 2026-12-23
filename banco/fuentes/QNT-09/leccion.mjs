export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_mensual");
  const f1 = d.factor_1; let iMin = 0; f1.forEach((v, i) => { if (v < f1[iMin]) iMin = i; });
  const iCorte = d.fechas.findIndex((f) => f === d.fecha_corte);
  const ejeX = d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 4 === 2);
  return { lam: d.valores_propios_reales, horn95: d.umbral_horn_95, f1, iMin, iCorte, corte: d.fecha_corte.slice(0, 7), ejeX, series: d.series };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "qnt-09",
  title: "¿Cuántos factores comunes son reales?",
  about: "Factores y PCA con análisis paralelo de Horn · Siete series mensuales del BCRP",
  variants: [{ name: "panel", label: "Panel macro", defaults: { k: 5 } }],
  controls: [{ id: "k", label: "Factores que retienes", min: 1, max: 7, step: 1, unit: "" }],
  telemetry: [
    { id: "k", label: "Retienes", formatSrc: "(s) => String(s.k)" },
    { id: "varAcum", label: "Varianza explicada", formatSrc: "(s) => s.varAcum.toFixed(1) + '%'" },
    { id: "ruido", label: "Ruido retenido", formatSrc: "(s) => String(s.ruido)" },
  ],
  steps: [
    paso("El panel", "¿Cuántos movimientos comunes hay entre siete series?", "Las siete series mensuales se mueven en parte juntas. Un factor es un movimiento común que resume varias series a la vez. La duda es cuántos factores son reales y cuántos son ruido.", {
      sim: { k: 5 }, focus: ["f1"], callouts: [{ target: "f1", label: "Factor 1", place: "bottom" }],
    }),
    paso("Las barras", "¿Cuánto explica cada factor?", "Cada barra mide cuánto de las siete series explica un factor. El primero explica 28.2% de la variación. Con cinco factores ya se pasa del 80%, pero eso no dice cuáles son reales.", {
      sim: { k: 5 }, focus: ["lambda"], callouts: [{ target: "lambda", label: "Quinto factor retenido", place: "top" }],
    }),
    paso("El azar", "¿Qué pasaría si solo hubiera azar?", "Se simulan 500 tablas de puro ruido del mismo tamaño. La línea ámbar marca lo que un factor logra por casualidad, con 95% de las tablas por debajo. Un factor real debe pasar esa línea.", {
      sim: { k: 7 }, focus: ["azar", "azarP", "lambda"], callouts: [{ target: "azar", label: "Nivel del azar", place: "top" }],
    }),
    paso("El resultado", "¿Cuántos factores pasan la línea?", "Pasan tres: 1.97 contra 1.37, 1.42 contra 1.22 y 1.18 contra 1.13. El cuarto, 0.94, queda bajo 1.04. El tercero gana por poco, así que conviene mirarlo con cuidado.", {
      sim: { k: 3 }, focus: ["lambda", "azar", "azarP"],
    }),
    paso("Ahora tú", "¿Cuántos factores te quedas?", "Con cinco factores se explica 87.6%, pero dos de ellos no le ganan al azar. Retén menos para dejar solo los reales.", {
      sim: { k: 5 },
      tryOut: { prompt: "Deja solo los factores que le ganan al azar.", checkSrc: "(sim) => sim.k === 3", successText: "Con 3 factores explicas 65.3% de la variación y los tres le ganan al azar." },
    }),
  ],
});
