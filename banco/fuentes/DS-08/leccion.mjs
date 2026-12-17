export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "importaciones_fob");
  const n = datos.demanda_norm.length;
  return {
    demanda: datos.demanda_norm, acumRl: datos.costo_acum_rl, s: datos.s_opt, S: datos.S_opt,
    costoRl: +(datos.costo_acum_rl[n - 1] / n).toFixed(2),
    ejeX: datos.fechas_prueba.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => datos.fechas_prueba[i].slice(5, 7) === "01"),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-08",
  title: "¿Una política aprendida pide mejor que una regla simple?",
  about: "Q-learning contra (s,S) · Importaciones FOB",
  variants: [{ name: "importaciones", label: "Importaciones FOB", defaults: { nivel: 11 } }],
  controls: [{ id: "nivel", label: "Pedir hasta (S)", min: 7, max: 26, step: 1, unit: "unid." }],
  telemetry: [
    { id: "costoRegla", label: "Costo regla", formatSrc: "(s) => s.costoRegla.toFixed(2) + ' por mes'" },
    { id: "costoAprendido", label: "Costo aprendido", formatSrc: "(s) => s.costoAprendido.toFixed(2) + ' por mes'" },
    { id: "servicioRegla", label: "Servicio regla", formatSrc: "(s) => s.servicioRegla.toFixed(1) + '%'" },
  ],
  steps: [
    paso("La regla", "¿Cómo decide pedir una regla simple?",
      "La línea azul es la demanda mensual de importaciones, en unidades normalizadas. La regla (s,S) pide cuando el stock baja a seis unidades o menos, y pide hasta llegar a once. El stock es simulado a partir de la demanda real.",
      { focus: ["demandaReal", "nivelS", "stock"], callouts: [{ target: "nivelS", label: "Nivel hasta donde se pide", place: "top" }] }),
    paso("Aprender", "¿Qué hace el método aprendido?",
      "Q-learning aprende por ensayo y error. Practica muchas veces con el primer 70% de los datos y elige cuánto pedir según el stock y el trimestre.",
      { focus: ["costoRl", "costo"], callouts: [{ target: "costoRl", label: "Costo del método aprendido", place: "top" }] }),
    paso("El marcador", "¿Quién cuesta menos en los meses de prueba?",
      "En los 61 meses de prueba, el aprendido cuesta 20.24 por mes y la regla 22.70, un ahorro de 10.8%. Los dos terminan cada mes con el almacén vacío: la demanda subió más de lo que vieron al entrenar.",
      { sim: { nivel: 11 }, focus: ["costo", "demanda"] }),
    paso("Más arriba", "¿Y si la regla pide hasta más arriba?",
      "Si la regla pide hasta 16 unidades en vez de 11, su costo baja a 8.20 por mes y el servicio sube a 96.5%. El 11 se eligió con la demanda del entrenamiento, que era más baja.",
      { sim: { nivel: 16 }, focus: ["costoSs", "nivelS", "stock"] }),
    paso("Ahora tú", "Encuentra cuándo la regla vuelve a ganar",
      "Sube el nivel S con el control. Mira la cifra de costo de la regla y compárala con la del aprendido.",
      {
        sim: { nivel: 11 },
        tryOut: {
          prompt: "Sube S hasta que la regla cueste 20.23 o menos por mes, menos que el aprendido (20.24).",
          checkSrc: "(sim) => sim.costoRegla <= 20.23",
          successText: "Con S desde 12 la regla cuesta menos que el aprendido: 17.84 por mes con S en 12.",
        },
      }),
  ],
});
