const CORTO = { "PBI mensual": "PBI", Manufactura: "Manuf.", "Tipo cambio": "T. cambio", "IPC Lima": "IPC", "Tasa interb.": "Tasa", "Cobre LME": "Cobre", Importaciones: "Import." };
export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_mensual");
  const comp = d.nodos.filter((s) => s in d.curvas);   // las series conectadas con el PBI
  const enlaces = d.aristas.filter((a) => comp.includes(a.origen) && comp.includes(a.destino)).map((a) => [comp.indexOf(a.origen), comp.indexOf(a.destino), Math.abs(a.r)]);
  const enlacesTodos = d.aristas.map((a) => ({
    r: a.r, rotulo: CORTO[a.origen] + " / " + CORTO[a.destino],
    color: !comp.includes(a.origen) || !comp.includes(a.destino) ? "suave" : a.origen === "PBI mensual" || a.destino === "PBI mensual" ? "rosa" : "azul",
  }));
  return { comp, enlaces, enlacesTodos, equilibrio: d.equilibrio };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default () => ({
  sceneId: "phy-05",
  title: "¿Cómo se reparte un golpe al PBI?",
  about: "Difusión de calor en una red · Series mensuales del BCRP",
  variants: [{ name: "pbi", label: "PBI mensual", defaults: { t: 2 } }],
  controls: [{ id: "t", label: "Tiempo de difusión", min: 0, max: 20, step: 1, unit: "" }],
  telemetry: [
    { id: "pbi", label: "PBI conserva", formatSrc: "(s) => s.pbi.toFixed(2)" },
    { id: "manufactura", label: "Manufactura", formatSrc: "(s) => s.manufactura.toFixed(2)" },
    { id: "recibe", label: "Recibe más", formatSrc: "(s) => s.recibe" },
  ],
  steps: [
    paso("La red", "¿Qué series se mueven juntas?", "Entre las siete series mensuales, seis pares se mueven juntos de forma estadísticamente clara. Cinco series quedan unidas al PBI; el tipo de cambio y el cobre quedan aparte. El enlace más fuerte es PBI con Manufactura, 0.68.", {
      sim: { t: 0 }, focus: ["r", "golpe"], callouts: [{ target: "r", label: "Enlace más fuerte", place: "right" }],
    }),
    paso("El golpe", "¿Cómo se reparte un golpe en el PBI?", "Imagina un golpe de 1.00 que cae solo en el PBI. Se reparte como el calor, por los enlaces, y más rápido por los fuertes. Con tiempo de difusión 1, el PBI conserva 0.52 y Manufactura ya tiene 0.31.", {
      sim: { t: 1 }, focus: ["golpe"], callouts: [{ target: "golpe", label: "Golpe repartido", place: "top" }],
    }),
    paso("El primero", "¿Quién lo recibe primero?", "Manufactura, porque su enlace con el PBI es el más fuerte. Con tiempo 2 tiene 0.34; Importaciones, 0.21; IPC Lima, 0.05; Tasa interb., 0.01. La red muestra quién se mueve junto, no quién causa a quién.", {
      sim: { t: 2 }, focus: ["golpe", "r"],
    }),
    paso("El final", "¿Dónde termina el reparto?", "Con tiempo 20, las cinco series quedan entre 0.18 y 0.21, cerca del reparto parejo de 0.20. El tiempo del modelo no son meses. La red tarda unas 7.6 unidades en acercarse a ese reparto.", {
      sim: { t: 20 }, focus: ["golpe", "equilibrio"], callouts: [{ target: "equilibrio", label: "Reparto parejo", place: "top" }],
    }),
    paso("Ahora tú", "¿Cuánto tarda el PBI en soltar su golpe?", "Sube el tiempo de difusión y mira cuánto del golpe se queda en el PBI. Cada unidad de tiempo lo reparte un poco más.", {
      sim: { t: 2 },
      tryOut: { prompt: "Sube el tiempo hasta que el PBI conserve menos de 0.35 del golpe.", checkSrc: "(sim) => sim.pbi < 0.35", successText: "Con tiempo 3 el PBI conserva 0.34 del golpe: ya soltó casi dos tercios." },
    }),
  ],
});
