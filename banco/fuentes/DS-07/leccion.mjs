export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "tipo_cambio");
  return {
    km: datos.supervivencia_km, azar: datos.supervivencia_azar, bajo: datos.ic95_inf, alto: datos.ic95_sup,
    duraciones: datos.duraciones, p: datos.p_caida, tMax: 5, largo: Math.max(...datos.duraciones),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "ds-07",
  title: "¿Una racha de caídas del dólar tiende a seguir?",
  about: "Kaplan-Meier · Tipo de cambio BCRP",
  variants: [{ name: "dolar", label: "Tipo de cambio", defaults: { meses: 1 } }],
  controls: [{ id: "meses", label: "Meses que lleva la racha", min: 1, max: 5, step: 1, unit: "meses" }],
  telemetry: [
    { id: "sigueKm", label: "Sigue cayendo (datos)", formatSrc: "(s) => s.sigueKm.toFixed(1) + '%'" },
    { id: "sigueAzar", label: "Sigue cayendo (azar)", formatSrc: "(s) => s.sigueAzar.toFixed(1) + '%'" },
    { id: "llegaron", label: "Rachas que llegaron", formatSrc: "(s) => String(s.llegaron)" },
  ],
  steps: [
    paso("Las rachas", "¿Cuánto dura una racha de caídas del dólar?",
      "Una racha es una cadena de meses seguidos en que el tipo de cambio baja. Las barras cuentan cuántas rachas duraron uno, dos o más meses. La duración más común es un mes y la más larga llegó a nueve.",
      { focus: ["barras"] }),
    paso("Sobrevivir", "¿Cuántas rachas siguen vivas mes a mes?",
      "La curva cian muestra qué parte de las rachas sigue cayendo después de cada mes. Después de un mes sigue el 56.8%. Después de dos, el 28.4%.",
      { sim: { meses: 2 }, focus: ["km", "banda"], callouts: [{ target: "km", label: "Rachas que siguen cayendo", place: "top" }] }),
    paso("El azar", "¿Qué haría el azar?",
      "Si cada mes cayera o subiera al azar, con 49.0% de probabilidad de caer, la curva sería la ámbar. El azar no tiene memoria: cada mes cae con 49.0%, sin importar cuánto lleve la racha.",
      { sim: { meses: 2 }, focus: ["azar", "aquiAzar"], callouts: [{ target: "azar", label: "Curva del azar", place: "top" }] }),
    paso("Memoria", "¿Pesa lo que ya lleva la racha?",
      "Si la racha ya lleva dos meses, la probabilidad de que caiga un mes más es 66.7%, contra 49.0% del azar. Son pocas rachas: solo 24 llegaron a dos meses.",
      { sim: { meses: 2 }, focus: ["conteo", "curva"] }),
    paso("Ahora tú", "Busca cuándo seguir cayendo es más probable",
      "Cambia los meses que lleva la racha y mira la cifra de arriba. Compárala con la del azar y fíjate en cuántas rachas llegaron.",
      {
        sim: { meses: 1 },
        tryOut: {
          prompt: "Elige los meses de racha en que seguir cayendo pasa de 60%.",
          checkSrc: "(sim) => sim.sigueKm >= 60",
          successText: "Con 2 meses sube a 66.7%, contra 49.0% del azar. Es una señal débil: solo 24 rachas llegaron hasta ahí.",
        },
      }),
  ],
});
