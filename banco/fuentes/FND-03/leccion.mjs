export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "importaciones_fob");
  const n = 200, fila = n / 4;   // 200 transiciones, cuatro grupos del mismo tamaño (cuartiles): 50 por fila
  return { etiquetas: d.etiquetas, n, fila: [fila, fila, fila, fila], cuentas: d.matriz_transicion_pct.map((r) => r.map((v) => (v * fila) / 100)) };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "fnd-03",
  title: "¿Cuánto del mes que viene se puede anticipar?",
  about: "Entropía de Shannon · importaciones FOB mensuales",
  variants: [{ name: "importaciones", label: "Importaciones FOB", defaults: { peso: 100 } }],
  controls: [{ id: "peso", label: "Peso del mes anterior (100% es lo observado)", min: 0, max: 100, step: 10, unit: "%" }],
  telemetry: [
    { id: "ayuda", label: "Ayuda del pasado", formatSrc: "(s) => s.ayuda.toFixed(1) + '%'" },
    { id: "sorpresa", label: "Sorpresa total", formatSrc: "(s) => s.sorpresa.toFixed(2) + ' bits'" },
    { id: "queda", label: "Sorpresa que queda", formatSrc: "(s) => s.queda.toFixed(2) + ' bits'" },
    { id: "anticipada", label: "Anticipada", formatSrc: "(s) => s.anticipada.toFixed(2) + ' bits'" },
  ],
  steps: [
    paso("La sorpresa", "¿Cuánto sorprende el próximo mes?", "Las variaciones mensuales de las importaciones se ordenaron en cuatro grupos del mismo tamaño, de baja fuerte a sube fuerte. Sin otra pista, acertar el grupo es casi tan difícil como elegir entre cuatro opciones parejas: 2.01 bits de sorpresa.", { focus: ["total"], callouts: [{ target: "total", label: "Sorpresa total", place: "right" }] }),
    paso("La pista", "¿El mes anterior da una pista?", "Después de una baja fuerte viene una subida fuerte 54% de las veces. Después de una subida fuerte, solo 8%.", { focus: ["barras", "azar"], callouts: [{ target: "barras", label: "La pista más fuerte", place: "top" }] }),
    paso("Lo anticipado", "¿Cuánta sorpresa se elimina?", "Saber el mes anterior quita 0.12 bits de los 2.01. Quedan 1.89 bits. La ayuda es 6.0%: real, pero chica.", { focus: ["anticipada", "queda", "total"], callouts: [{ target: "anticipada", label: "Lo que se anticipa", place: "top" }] }),
    paso("Sin pista", "¿Y si el pasado no importara?", "Con peso 0% todos los grupos siguientes valen cerca de 25% y la ayuda es 0%. La pista real no es azar: ninguna de 500 mezclas al azar del orden de los meses la igualó.", { sim: { peso: 0 }, focus: ["barras", "azar"] }),
    paso("Ahora tú", "¿Cuánto se puede olvidar el pasado?", "La medida descuenta lo que 200 meses dan por casualidad. Por eso llega a cero antes de quitar todo el peso.", {
      sim: { peso: 100 },
      tryOut: { prompt: "Baja el peso del mes anterior hasta que la ayuda sea 0%.", checkSrc: "(sim) => sim.ayuda <= 0", successText: "Con un peso de 40% o menos, la ayuda corregida es 0%." },
    }),
  ],
});
