export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "bvl_diario");
  const pico = d.sigma.indexOf(Math.max(...d.sigma));
  let previo = "";
  const ejeX = d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([, a]) => { const nuevo = a !== previo; previo = a; return nuevo; }).slice(1);
  return { sigma: d.sigma, omega: d.omega, alpha: d.alpha, beta: d.beta, pico, techo: Math.ceil(d.sigma[pico]), ejeX };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "qnt-04",
  title: "¿Cuánto dura un susto en la bolsa de Lima?",
  about: "Volatilidad GARCH · Índice BVL diario",
  variants: [{ name: "bvl", label: "Bolsa de Lima", defaults: { choque: 5 } }],
  controls: [{ id: "choque", label: "Movimiento de hoy", min: 0, max: 10, step: 0.5, unit: "%" }],
  telemetry: [
    { id: "manana", label: "Riesgo mañana", formatSrc: "(s) => s.manana.toFixed(2) + '%'" },
    { id: "normal", label: "Normal", formatSrc: "(s) => s.normal.toFixed(2) + '%'" },
    { id: "vuelta", label: "Días alterada", formatSrc: "(s) => String(s.vuelta)" },
  ],
  steps: [
    paso("El riesgo", "El riesgo de la bolsa no es fijo", "Hay épocas tranquilas y épocas agitadas, y cada una dura un buen tiempo. GARCH estima cuánto se movería la bolsa en un día típico de cada época.", { focus: ["sigma", "normal"] }),
    paso("El golpe", "Un movimiento fuerte sube el riesgo de mañana", "Si hoy la bolsa se mueve 5%, la volatilidad esperada para mañana pasa de 1.57% a 1.94%. El modelo mira el tamaño del movimiento, no si fue subida o caída.", { focus: ["camino", "base"], callouts: [{ target: "camino", label: "Riesgo después del golpe", place: "top" }] }),
    paso("La inercia", "El golpe tarda en irse", "Cada día el riesgo conserva casi todo lo del día anterior. El exceso de varianza recién cae a la mitad después de unos 136 días de bolsa.", { focus: ["camino", "mitad", "base"] }),
    paso("Más fuerte", "El doble de golpe pesa mucho más que el doble", "Con un movimiento de 10% el riesgo de mañana llega a 2.86%. El modelo eleva el movimiento al cuadrado, por eso los días extremos dominan.", { sim: { choque: 10 }, focus: ["golpe"] }),
    paso("Ahora tú", "Busca el golpe que sube el riesgo a 2%", "Mueve el tamaño del movimiento de hoy y mira cómo cambia el riesgo de mañana y cuántos días queda alterada la bolsa.", {
      sim: { choque: 2 },
      tryOut: { prompt: "Encuentra un movimiento de hoy que lleve el riesgo de mañana a 2% o más.", checkSrc: "(sim) => sim.manana >= 2", successText: "Desde un movimiento de 5.5%, el riesgo esperado para mañana pasa de 2%." },
    }),
  ],
});
