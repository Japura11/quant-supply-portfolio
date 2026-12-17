export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "tipo_cambio");
  return {
    puntajes: datos.puntajes_calibracion,
    fechas: datos.fechas_prueba,
    real: datos.prueba_real,
    pronostico: datos.pronostico,
    ejeX: datos.fechas_prueba
      .map((f, i) => [i, f.slice(0, 4)])
      .filter(([i]) => datos.fechas_prueba[i].slice(5, 7) === "01"),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-04",
  title: "¿Cuánto margen necesita un pronóstico del dólar?",
  about: "Intervalos conformales · Tipo de cambio del BCRP",
  variants: [{ name: "dolar", label: "Tipo de cambio", defaults: { cobertura: 90 } }],
  controls: [{ id: "cobertura", label: "Cobertura pedida", min: 50, max: 98, step: 2, unit: "%" }],
  telemetry: [
    { id: "margen", label: "Margen", formatSrc: "(s) => 'S/ ' + s.margen.toFixed(3)" },
    { id: "coberturaReal", label: "Cobertura real", formatSrc: "(s) => s.coberturaReal.toFixed(1) + '%'" },
    { id: "fuera", label: "Meses fuera", formatSrc: "(s) => String(s.fuera)" },
  ],
  steps: [
    paso(
      "El problema",
      "Un número suelto no basta para presupuestar",
      "Cada mes el tipo de cambio en soles se mueve alrededor del pronóstico base, que repite el mes anterior. Para cubrir compras en dólares hace falta una banda que muestre cuánto puede fallar.",
      { focus: ["real", "pronostico", "banda"] },
    ),
    paso(
      "Contar",
      "La garantía sale de contar errores pasados",
      "En lugar de suponer una campana simétrica, el método ordena de menor a mayor los 50 errores de calibración. El margen q es el error en la posición que exige la cobertura pedida.",
      { focus: ["errores", "umbral"], callouts: [{ target: "umbral", label: "Error elegido como margen q", place: "left" }] },
    ),
    paso(
      "Al 90%",
      "Con 90% el margen es S/ 0.101",
      "Para cubrir 90% con 50 errores se toma la posición 46, que vale S/ 0.101 por dólar. Esa banda cubrió 94.2% de los 52 meses de prueba y dejó solo tres meses fuera.",
      { sim: { cobertura: 90 }, callouts: [{ target: "banda", label: "Banda al 90%", place: "top" }] },
    ),
    paso(
      "El costo",
      "Una banda más angosta deja más sorpresas",
      "Si bajas la cobertura pedida a 80%, el margen baja a S/ 0.074 y el presupuesto luce más ajustado. A cambio, la cobertura real cae a 80.8% y diez meses quedan fuera de la banda.",
      { sim: { cobertura: 80 }, focus: ["prueba"] },
    ),
    paso(
      "Ahora tú",
      "Recorta el margen y mide cuánta cobertura pierdes",
      "Baja la cobertura pedida desde 90% hasta lograr un margen más estrecho. Fíjate cuántos puntos rosas aparecen en la serie real.",
      {
        sim: { cobertura: 90 },
        tryOut: {
          prompt: "Baja la cobertura pedida hasta lograr un margen de S/ 0.050 o menos.",
          checkSrc: "(sim) => sim.margen <= 0.05",
          successText: "Con margen de S/ 0.050 o menos (desde 72%, con S/ 0.049), la cobertura real cae a 69.2% o menos.",
        },
      },
    ),
  ],
});
