export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "importaciones_fob");
  const n = datos.demanda_norm.length;
  return {
    demanda: datos.demanda_norm, factor: datos.factor_nivel, acumRl: datos.costo_acum_rl, s: datos.s_opt, S: datos.S_opt,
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
  controls: [{ id: "nivel", label: "Pedir hasta (S)", min: 10, max: 14, step: 1, unit: "unid." }],
  telemetry: [
    { id: "costoRegla", label: "Costo regla", formatSrc: "(s) => s.costoRegla.toFixed(2) + ' por mes'" },
    { id: "costoAprendido", label: "Costo aprendido", formatSrc: "(s) => s.costoAprendido.toFixed(2) + ' por mes'" },
    { id: "servicioRegla", label: "Servicio regla", formatSrc: "(s) => s.servicioRegla.toFixed(1) + '%'" },
  ],
  steps: [
    paso("La regla", "¿Cómo decide pedir una regla simple?",
      "La línea azul es la demanda de cada mes contra el promedio de los 12 meses previos, que vale 10. La regla (s,S) pide cuando quedan 5 unidades o menos, y pide hasta llegar a 11. El stock es simulado.",
      { focus: ["demandaReal", "nivelS", "stock"], callouts: [{ target: "nivelS", label: "Nivel hasta donde se pide", place: "top" }] }),
    paso("Aprender", "¿Qué hace el método aprendido?",
      "Q-learning aprende por ensayo y error. Practica muchas veces con el primer 70% de los datos y elige cuánto pedir según el stock y el trimestre.",
      { focus: ["costoRl", "costo"], callouts: [{ target: "costoRl", label: "Costo del método aprendido", place: "top" }] }),
    paso("El ajuste", "¿Por qué medir contra los últimos 12 meses?",
      "En el primer intento las dos pedían cantidades fijas. La demanda subió de 10.0 a 14.7 y cerraban sin stock todos los meses. Al medir contra el promedio reciente, los pedidos crecen con la demanda: la regla cierra vacía 20 de 57 meses.",
      { sim: { nivel: 11 }, focus: ["demandaReal", "stock"], callouts: [{ target: "stock", label: "Lo que sobra al cierre", place: "top" }] }),
    paso("El marcador", "¿Quién cuesta menos?",
      "Es un empate. El aprendido cuesta 6.33 por mes y la regla 6.34, un ahorro de 0.2%. El método pide al menos 2% para justificar el entrenamiento: aquí la regla simple basta.",
      { sim: { nivel: 11 }, focus: ["costo", "costoRl", "costoSs"] }),
    paso("Ahora tú", "¿Puede la regla ganarle al aprendido?",
      "Mueve el nivel S con el control. Si es bajo, falta mercadería; si es alto, sobra. Busca el punto donde la regla cuesta menos.",
      {
        sim: { nivel: 14 },
        tryOut: {
          prompt: "Encuentra el S con el que la regla cuesta 6.30 o menos por mes, menos que el aprendido (6.33).",
          checkSrc: "(sim) => sim.costoRegla <= 6.3",
          successText: "Con S en 12 la regla cuesta 6.27 por mes y atiende 99.6% de la demanda.",
        },
      }),
  ],
});
