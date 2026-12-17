export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "ipc_lima");
  // Subidas acumuladas: la media posterior guardada es (1 + subidas) / (meses + 2).
  const subidas = datos.media_posterior_pct.map((p, i) => Math.round((p / 100) * (i + 3) - 1));
  return {
    subidas,
    ejeX: datos.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => i === 0 || datos.fechas[i].slice(0, 4) !== datos.fechas[i - 1].slice(0, 4)).filter(([i], k, a) => k % 2 === 0 || i === a[a.length - 1][0]),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "fnd-01",
  title: "¿Cuánto cede una creencia ante los datos?",
  about: "Bayes Beta-Binomial · IPC de Lima",
  variants: [{ name: "ipc", label: "IPC de Lima", defaults: { vistos: 202, peso: 2 } }],
  controls: [
    { id: "vistos", label: "Meses vistos", min: 0, max: 202, step: 2, unit: "meses" },
    { id: "peso", label: "Peso de la creencia inicial", min: 2, max: 42, step: 4, unit: "meses" },
  ],
  telemetry: [
    { id: "probabilidad", label: "Prob. de subida", formatSrc: "(s) => s.probabilidad.toFixed(1) + '%'" },
    { id: "bajo", label: "Intervalo 95%", formatSrc: "(s) => s.bajo.toFixed(1) + '% a ' + s.alto.toFixed(1) + '%'" },
    { id: "subidas", label: "Meses de subida", formatSrc: "(s) => s.subidas + ' de ' + s.vistos" },
  ],
  steps: [
    paso("Antes", "¿Qué creemos antes de ver datos?",
      "Antes de mirar, cualquier probabilidad de subida es igual de creíble. La curva gris punteada es esa creencia: plana, sin preferir ningún valor.",
      { sim: { vistos: 0, peso: 2 }, focus: ["antes", "forma"] }),
    paso("Pocos datos", "¿Qué cambia con doce meses?",
      "Con doce meses vistos, el IPC subió diez veces. La creencia se movió a 78.6%, pero sigue muy ancha: va de 54.6% a 95.0%.",
      { sim: { vistos: 12, peso: 2 }, focus: ["ahora", "creencia"], callouts: [{ target: "ahora", label: "La creencia ya se movió", place: "top" }] }),
    paso("Todos", "¿Y con todos los datos?",
      "Con los 202 meses, el IPC subió 167. La creencia llega a 82.4% y se estrecha: de 76.8% a 87.3%.",
      { sim: { vistos: 202, peso: 2 }, focus: ["creencia", "ahora"] }),
    paso("Creencia fuerte", "¿Y si se cree con fuerza en el 50%?",
      "Una creencia inicial de 50% con el peso de 42 meses frena a los datos. Con los mismos 202 meses la probabilidad queda en 77.0%, no en 82.4%. Aun así, los datos la mueven.",
      { sim: { vistos: 202, peso: 42 }, focus: ["creencia", "plana", "ahora"], callouts: [{ target: "creencia", label: "Creencia con peso fuerte", place: "bottom" }] }),
    paso("Ahora tú", "Frena a los datos con una creencia fuerte",
      "Con todos los meses vistos, cambia el peso de la creencia inicial. Mira cuánto baja la probabilidad.",
      {
        sim: { vistos: 202, peso: 2 },
        tryOut: {
          prompt: "Con todos los meses vistos, sube el peso de la creencia inicial hasta que la probabilidad baje de 78%.",
          checkSrc: "(sim) => sim.vistos >= 202 && sim.probabilidad <= 77.9",
          successText: "Con un peso de 38 meses o más la probabilidad queda en 77.5% o menos: la creencia inicial frena a los datos.",
        },
      }),
  ],
});
