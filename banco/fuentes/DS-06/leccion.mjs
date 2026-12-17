export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "bvl_diario");
  return { grupos: datos.grupos, suelta: datos.media_suelta_1ra, real: datos.media_real_2da, mu: datos.media_global };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-06",
  title: "¿Cuánto conviene acercar cada día a la media?",
  about: "Bayesiano jerárquico · Índice General de la BVL",
  variants: [{ name: "bvl", label: "Bolsa de Lima", defaults: { encoge: 70.5 } }],
  controls: [{ id: "encoge", label: "Encogimiento", min: 0, max: 100, step: 0.5, unit: "%" }],
  telemetry: [
    { id: "encoge", label: "Encogimiento", formatSrc: "(s) => s.encoge.toFixed(1) + '%'" },
    { id: "rmse", label: "Error con encogimiento", formatSrc: "(s) => s.rmse.toFixed(3) + ' pts'" },
    { id: "rmseSuelta", label: "Error sin encoger", formatSrc: "(s) => s.rmseSuelta.toFixed(3) + ' pts'" },
  ],
  steps: [
    paso("Los datos", "¿Sirve la media de cada día de la semana?",
      "Cada punto azul es la variación media del índice en un día de la semana, en la primera mitad de los datos. Los puntos ámbar son lo que pasó en la segunda mitad. Casi no se parecen.",
      { sim: { encoge: 0 }, focus: ["suelta", "real"] }),
    paso("Acercar", "¿Qué hace el encogimiento?",
      "Con pocos datos por grupo, una media suelta es inestable. Encoger es acercarla a la media común, la línea horizontal. Aquí cada punto avanza la mitad del camino.",
      { sim: { encoge: 50 }, focus: ["puente", "comun", "estimado"], callouts: [{ target: "puente", label: "Del punto suelto al estimado", place: "top" }] }),
    paso("El método", "¿Cuánto encoge el método?",
      "El método calcula solo cuánto encoger: 70.5% hacia la media común. Con eso el error en la segunda mitad baja de 0.216 a 0.155 puntos.",
      { sim: { encoge: 70.5 }, focus: ["error", "aqui", "sin"], callouts: [{ target: "aqui", label: "Encogimiento del método", place: "top" }] }),
    paso("De más", "¿Y si se encoge todo?",
      "Con 100% los cinco días valen lo mismo y el error baja a 0.134. Aquí encoger más sirve, porque la diferencia entre días es 0.067 y el ruido dentro de cada día es 1.264.",
      { sim: { encoge: 100 }, focus: ["dias", "error"] }),
    paso("Ahora tú", "Busca el encogimiento de menor error",
      "Mueve el control y mira dónde cae el punto rosa de la curva. Busca el punto más bajo.",
      {
        sim: { encoge: 70.5 },
        tryOut: {
          prompt: "Lleva el encogimiento hasta el punto de menor error.",
          checkSrc: "(sim) => sim.encoge >= 100",
          successText: "Con 100% el error es el menor: 0.134 puntos. En estos datos los días de la semana no aportan.",
        },
      }),
  ],
});
