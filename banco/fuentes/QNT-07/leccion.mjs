export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "bvl_diario");
  const alfa = 0.01, z99 = 2.3263478740408408, f99 = 0.026652142440783;   // z y densidad normal al 99%: 0.0266521 = pdf(z99)
  // La fracción de días sobre el umbral sale de despejar el VaR publicado: VaR = u + (sigma/xi)((pu/alfa)^xi - 1)
  const pu = alfa * Math.pow(1 + ((d.var_evt - d.umbral_95) * d.xi) / d.sigma, 1 / d.xi);
  // Media y desvío de la Normal, despejados de su VaR y ES al 99%
  const sd = (d.es_normal - d.var_normal) / (f99 / alfa - z99), mu = d.var_normal - sd * z99;
  const r = d.retornos_oos, Ns = [25, 50, 75, 100, 125, 150, 175, 200, 225, 250];
  let peor = 0; r.forEach((v, i) => { if (v < r[peor]) peor = i; });
  let previo = "";
  const ejeX = d.fechas_oos.map((f, i) => [i, f.slice(0, 4)]).filter(([, a]) => { const nuevo = a !== previo; previo = a; return nuevo; }).slice(1);
  return { u: d.umbral_95, xi: d.xi, sigma: d.sigma, pu, mu, sd, retornos: r, peor, ejeX, Ns, rango: [-7, 4], rangoCurva: [0, 7], ejeCurva: [0, 2, 4, 6], var0: d.var_evt, es0: d.es_evt };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "qnt-07",
  title: "¿Cuánto se pierde en un mal día de la bolsa?",
  about: "Riesgo de cola con EVT · Índice BVL diario",
  variants: [{ name: "bvl", label: "Bolsa de Lima", defaults: { N: 100 } }],
  controls: [{ id: "N", label: "Un día de cada", min: 25, max: 250, step: 25, unit: "" }],
  telemetry: [
    { id: "var", label: "Peor día", formatSrc: "(s) => '-' + s.var.toFixed(2) + '%'" },
    { id: "es", label: "Promedio más allá", formatSrc: "(s) => '-' + s.es.toFixed(2) + '%'" },
    { id: "normal", label: "Si fuera normal", formatSrc: "(s) => '-' + s.normal.toFixed(2) + '%'" },
  ],
  steps: [
    paso("Los días malos", "¿Cuánto cae la bolsa en un mal día?", "Cada día la bolsa de Lima sube o baja. Los días de pérdida grande son pocos, pero son los que duelen. En los 250 días mostrados, la peor caída fue 5.19%.", {
      focus: ["dato"], callouts: [{ target: "dato", label: "Peor día mostrado", place: "bottom" }],
    }),
    paso("El peor de cien", "¿Qué pierde el peor día de cada cien?", "Si se ordenan los días por pérdida, el peor de cada 100 pierde 3.43% o más. Eso se llama VaR al 99%. Una campana normal diría 2.81%. Fuera de la muestra de estimación, 8 de 591 días lo superaron.", {
      focus: ["lineaVar", "dato"], callouts: [{ target: "lineaVar", label: "Peor día de cada cien", place: "top" }],
    }),
    paso("Más allá", "¿Y cuánto se pierde en promedio más allá?", "Cuando llega un día de esos, la pérdida promedio es 4.88%. Se llama ES. Está 1.46 puntos por encima del VaR: el VaR solo dice dónde empieza lo malo, no cuánto empeora.", {
      focus: ["lineaEs", "lineaVar"], callouts: [{ target: "lineaEs", label: "Promedio más allá", place: "bottom" }],
    }),
    paso("Cola pesada", "¿Por qué la campana normal se queda corta?", "Las pérdidas extremas de la bolsa son más grandes que las de una normal. La forma de la cola es 0.14. Un día de cada 250 pierde 4.65% con este modelo y 3.21% con la normal.", {
      sim: { N: 250 }, focus: ["cVar", "cNorm", "aqui"], callouts: [{ target: "cNorm", label: "Si fuera normal", place: "bottom" }],
    }),
    paso("Ahora tú", "¿Cuándo el peor día pasa de 4%?", "Cuanto más raro el día, más grande la pérdida. Cambia cada cuántos días se mide y mira cómo sube el peor día.", {
      sim: { N: 100 },
      tryOut: { prompt: "Alarga el período hasta que el peor día pase de 4%.", checkSrc: "(sim) => sim.var >= 4", successText: "Un día de cada 175 pierde 4.16% o más: ahí el peor día pasa de 4%." },
    }),
  ],
});
