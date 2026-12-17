export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "bvl_diario");
  return {
    puntajes: datos.puntajes, z: datos.z_robusto, marcados: datos.puntajes_anomalos.slice().sort((a, b) => b - a),
    umbral: datos.umbral_puntaje, total: 1477,
    ejeX: datos.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => i === 0 || datos.fechas[i].slice(0, 4) !== datos.fechas[i - 1].slice(0, 4)),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-09",
  title: "¿Cuántas fechas raras conviene marcar?",
  about: "Isolation Forest · Índice General de la BVL",
  variants: [{ name: "bvl", label: "Bolsa de Lima", defaults: { porcentaje: 2.5 } }],
  controls: [{ id: "porcentaje", label: "Fechas marcadas como raras", min: 0.5, max: 5, step: 0.5, unit: "%" }],
  telemetry: [
    { id: "marcadas", label: "Marcadas en total", formatSrc: "(s) => String(s.marcadas)" },
    { id: "umbral", label: "Umbral", formatSrc: "(s) => s.umbral.toFixed(3)" },
    { id: "falsas", label: "Sin salto extremo (muestra)", formatSrc: "(s) => s.falsas + ' de ' + s.enMuestra" },
  ],
  steps: [
    paso("Los puntajes", "¿Qué fechas rompen el ritmo normal?",
      "Cada punto es una fecha del Índice General de la bolsa de Lima. Su altura es el puntaje de rareza: más alto, más raro. Los puntos grises son fechas normales.",
      { sim: { porcentaje: 2.5 }, focus: ["normales", "puntajes"] }),
    paso("El umbral", "¿Cómo se decide qué es raro?",
      "Isolation Forest da más puntaje a las fechas que se aíslan fácil: un salto muy grande o un período muy turbulento. Todo lo que pasa el umbral queda marcado.",
      { sim: { porcentaje: 2.5 }, focus: ["umbral", "extremas", "falsas"], callouts: [{ target: "umbral", label: "Todo lo que lo supera se marca", place: "top" }] }),
    paso("El método", "¿Cuántas marca el método?",
      "El método está configurado para marcar el 2.5% de las fechas: 37 en total, con el umbral en 0.647. De esas 37, el 81.1% tiene un salto de más de tres veces lo normal.",
      { sim: { porcentaje: 2.5 }, focus: ["extremas", "falsas", "umbral"] }),
    paso("Más sensible", "¿Qué pasa si se marca más?",
      "Con 5% el umbral baja a 0.589 y se marcan 74 fechas. En la muestra de 250 fechas aparecen 4 en ámbar: marcadas sin un salto extremo, o sea, falsas alarmas.",
      { sim: { porcentaje: 5 }, focus: ["efecto", "falsas"], callouts: [{ target: "falsasCurva", label: "Falsas alarmas de la muestra", place: "top" }] }),
    paso("Ahora tú", "Busca dónde las falsas alarmas se acumulan",
      "Sube el porcentaje con el control. Mira cómo crece la línea ámbar y la cifra de arriba.",
      {
        sim: { porcentaje: 2.5 },
        tryOut: {
          prompt: "Sube el porcentaje hasta que haya tres falsas alarmas en la muestra.",
          checkSrc: "(sim) => sim.falsas >= 3",
          successText: "Desde 3.5% (52 fechas marcadas) ya hay 3 falsas alarmas: marcar más trae más ruido.",
        },
      }),
  ],
});
