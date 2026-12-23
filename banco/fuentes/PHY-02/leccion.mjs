export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_mensual");
  return {
    varianza: d.varianza_pct, modo1: d.modo_1, modo2: d.modo_2,
    ejeX: d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 2 === 0),
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "phy-02",
  title: "¿Cuánto tienen en común siete series?",
  about: "Modos normales (PCA) · siete series mensuales del BCRP",
  variants: [{ name: "panel", label: "Siete series", defaults: { modos: 2 } }],
  controls: [{ id: "modos", label: "Modos que se conservan", min: 1, max: 7, step: 1, unit: "" }],
  telemetry: [
    { id: "modos", label: "Modos", formatSrc: "(s) => String(s.modos)" },
    { id: "explicado", label: "Información común que queda", formatSrc: "(s) => s.explicado.toFixed(1) + '%'" },
    { id: "ultimo", label: "Aporte del último modo", formatSrc: "(s) => s.ultimo.toFixed(2) + '%'" },
    { id: "para80", label: "Modos para llegar a 80%", formatSrc: "(s) => String(s.para80)" },
  ],
  steps: [
    paso("Lo común", "¿Qué se mueve junto en siete series?", "Siete series mensuales del Perú se mueven en parte a la par. El método las resume en modos: movimientos comunes, del más al menos importante. El primero explica 28.2% de todo lo que se mueve.", { sim: { modos: 1 }, focus: ["barras", "aqui"], callouts: [{ target: "barras", label: "El primer modo es el más grande", place: "right" }] }),
    paso("Modo uno", "¿Quién arrastra al primer modo?", "El PBI y la manufactura pesan igual en él, 0.59 cada uno. Cuando suben o bajan juntos, este modo se mueve.", { sim: { modos: 1 }, focus: ["modo1"], callouts: [{ target: "modo1", label: "Primer modo", place: "top" }] }),
    paso("Modo dos", "¿Qué agrega un segundo modo?", "El segundo explica otro 20.3% y es independiente del primero. En él pesan el cobre y el tipo de cambio, en sentidos opuestos. Juntos suman 48.5%.", { sim: { modos: 2 }, focus: ["modo1", "modo2", "aqui"], callouts: [{ target: "modo2", label: "Segundo modo", place: "bottom" }] }),
    paso("Todos", "¿Valen la pena todos los modos?", "Con los siete modos se explica 100%. Pero el último aporta solo 3.99%. Los primeros pesan mucho más.", { sim: { modos: 7 }, focus: ["barras", "acumulada", "aqui"] }),
    paso("Ahora tú", "¿Cuántos modos bastan?", "Cada modo suma un poco menos que el anterior. Busca cuántos hacen falta para llegar a 80%.", {
      sim: { modos: 2 },
      tryOut: { prompt: "Conserva los modos justos para explicar 80% o más.", checkSrc: "(sim) => sim.llega80 === 1 && sim.modos <= 5", successText: "Cinco modos explican 87.6%. Con cuatro solo se llega a 78.7%." },
    }),
  ],
});
