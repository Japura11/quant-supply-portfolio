export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "tasa_interbancaria");
  return {
    serie: datos.serie,
    equilibrio: datos.equilibrio,
    vidaMedia: datos.vida_media,
    horizonte: datos.horizonte,
    decaimiento: datos.decaimiento_pct,
    ejeX: datos.fechas
      .map((f, i) => [i, f.slice(0, 4)])
      .filter(([i]) => datos.fechas[i].slice(5, 7) === "01" && +datos.fechas[i].slice(0, 4) % 3 === 0),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "phy-03",
  title: "¿Cuánto tarda la tasa interbancaria en volver a su centro?",
  about: "Reversión a la media · Tasa interbancaria del BCRP",
  variants: [{ name: "tasa", label: "Tasa interbancaria", defaults: { meses: 0, desvio: 2 } }],
  controls: [
    { id: "meses", label: "Meses tras el desvío", min: 0, max: 110, step: 1, unit: "meses" },
    { id: "desvio", label: "Desvío sobre el centro", min: 0.5, max: 4, step: 0.5, unit: "pp" },
  ],
  telemetry: [
    { id: "queda", label: "Queda del desvío", formatSrc: "(s) => s.queda.toFixed(1) + '%'" },
    { id: "tasaEsperada", label: "Tasa esperada", formatSrc: "(s) => s.tasaEsperada.toFixed(2) + '%'" },
    { id: "vidaMedia", label: "Vida media", formatSrc: "(s) => s.vidaMedia.toFixed(1) + ' meses'" },
  ],
  steps: [
    paso("El centro", "¿Tiene la tasa un centro al que vuelve?",
      "Desde 2010, la tasa interbancaria del Perú subió y bajó con fuerza. La prueba indica, por poco margen, que hay un centro: 4.09%. Como un resorte, cuando se aleja tiende a volver, aunque despacio. Eso marca cuánto dura un período de crédito caro o barato.",
      { focus: ["dato", "centro", "esperada", "aqui"], callouts: [{ target: "centro", label: "Centro en 4.09%", place: "bottom" }] }),
    paso("El impulso", "¿Baja el desvío desde el primer mes?",
      "No de inmediato: al principio el desvío sigue creciendo por inercia antes de devolverse. Pasa de 100% y llega a su máximo de 210.2% a los siete meses, recién después empieza a bajar.",
      { sim: { meses: 7, desvio: 2 }, focus: ["curva", "aqui", "esperada"], callouts: [{ target: "aqui", label: "Pico de 210.2%", place: "right" }] }),
    paso("El control", "¿Por qué no bastó un resorte simple?",
      "El primer intento miraba solo el mes anterior (un resorte simple de un rezago), pero no pasó su control porque sus errores todavía guardaban patrón. Al darle cuatro meses de memoria, el patrón desapareció y pasó la prueba de residuos (Ljung-Box p = 0.2783).",
      { sim: { meses: 4, desvio: 2 }, focus: ["curva", "aqui", "esperada"], callouts: [{ target: "curva", label: "Memoria de cuatro meses", place: "right" }] }),
    paso("La demora", "¿Cuánta certeza hay en esa demora?",
      "La tasa tarda 27.5 meses en cerrar la mitad del desvío, poco más de dos años. Pero el intervalo de confianza va de 13.9 a 44.9 meses: es muy ancho, así que conviene presupuestar con margen y no apostar a una fecha fija.",
      { sim: { meses: 24, desvio: 2 }, focus: ["resorte", "esperada"], callouts: [{ target: "mitad", label: "Línea de 50%", place: "top" }] }),
    paso("Ahora tú", "¿En qué mes baja por fin a la mitad?",
      "Mueve el control de meses y mira cómo el punto rosado baja hacia la línea de 50%. Prueba también cambiar el desvío inicial: la tasa esperada cambia, pero el mes en que cae a la mitad es siempre el mismo.",
      {
        sim: { meses: 0, desvio: 2 },
        tryOut: {
          prompt: "Encuentra el primer mes en que queda 50% o menos del desvío.",
          checkSrc: "(sim) => sim.meses === 28",
          successText: "En el mes 28 queda 47.0% del desvío, justo después de 53.2% en el mes 27. Si pruebas otro desvío inicial, el mes no cambia.",
        },
      }),
  ],
});
