export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "cobre_lme");
  return { k: d.k, asim: d.asimetria, curt: d.curtosis_exceso, err: d.error_ss95_normal_pct };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "fnd-05",
  title: "¿Desde cuántos meses sirve la campana?",
  about: "Teorema del límite central · cobre LME mensual",
  variants: [{ name: "cobre", label: "Cobre LME", defaults: { opcion: 4 } }],
  controls: [{ id: "opcion", label: "Opción de promedio (1, 2, 5, 10 o 30 meses)", min: 1, max: 5, step: 1, unit: "" }],
  telemetry: [
    { id: "meses", label: "Meses promediados", formatSrc: "(s) => String(s.meses)" },
    { id: "asimetria", label: "Asimetría", formatSrc: "(s) => s.asimetria.toFixed(2)" },
    { id: "curtosis", label: "Curtosis", formatSrc: "(s) => s.curtosis.toFixed(2)" },
    { id: "errorSS", label: "Error del stock", formatSrc: "(s) => s.errorSS.toFixed(2) + '%'" },
    { id: "ancho", label: "Ancho si fueran independientes", formatSrc: "(s) => s.ancho.toFixed(1) + '%'" },
  ],
  steps: [
    paso("Un mes", "¿Qué forma tiene un solo mes?", "La variación mensual del cobre se aleja de la campana. La asimetría es -0.43: la cola se estira hacia las bajas. La curtosis es 0.79: hay más extremos de los normales.", { sim: { opcion: 1 }, focus: ["asim", "curt", "aqui"], callouts: [{ target: "curt", label: "Más extremos que la campana", place: "right" }] }),
    paso("Promediar", "¿Qué pasa al promediar más meses?", "Al promediar 2 meses, la asimetría baja a -0.16 y la curtosis a -0.04. Las dos se acercan a cero, que es la campana.", { sim: { opcion: 2 }, focus: ["asim", "curt", "aqui"], callouts: [{ target: "asim", label: "Se acerca a cero", place: "bottom" }] }),
    paso("El ancho", "¿Y el ancho del promedio?", "Si los meses fueran independientes, el promedio de 10 meses tendría 32% del ancho del promedio de un mes. Baja con la raíz de la cantidad de meses. La corrida no guardó el ancho medido.", { sim: { opcion: 4 }, focus: ["aqui", "sel"] }),
    paso("La regla", "¿Desde cuándo sirve la fórmula normal?", "El stock de seguridad normal cubre 95% de los casos con una fórmula simple. Con 10 meses se cumplen las tres reglas: asimetría y curtosis chicas, y error de 10% o menos. Se sostienen hasta 30 meses.", { sim: { opcion: 4 }, focus: ["barras", "limite", "sel"], callouts: [{ target: "barras", label: "Error contra el stock real", place: "top" }] }),
    paso("Ahora tú", "¿Siempre baja el error con más meses?", "No necesariamente. Compara las cinco opciones y mira dónde falla la fórmula.", {
      sim: { opcion: 4 },
      tryOut: { prompt: "Elige una opción donde el error pase de 10%.", checkSrc: "(sim) => sim.errorSS > 10", successText: "Con 5 meses el error es 15.29%, más que con 2 y con 10 meses." },
    }),
  ],
});
