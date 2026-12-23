export const datosDe = (ficha) => {
  const { datos: d } = ficha.celdas.find((c) => c.dataset === "pbi_trimestral");
  const n = d.serie.length, y = d.serie.map(Math.log), mt = (n - 1) / 2, my = y.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; y.forEach((v, i) => { sxy += (i - mt) * (v - my); sxx += (i - mt) ** 2; });
  const b = sxy / sxx, yd = y.map((v, i) => v - my - b * (i - mt)), md = yd.reduce((a, v) => a + v) / n;
  const sd = Math.sqrt(yd.reduce((a, v) => a + (v - md) ** 2, 0) / (n - 1));
  return {
    n, z: yd.map((v) => (v - md) / sd), per: d.periodos_fft, pot: d.potencia_fft, umb: d.umbral_rojo_95,
    ejeX: d.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => d.fechas[i].slice(5, 7) === "01" && +d.fechas[i].slice(0, 4) % 3 === 1),
  };
};
const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});
export default () => ({
  sceneId: "phy-01",
  title: "¿Hay un ciclo real en el PBI?",
  about: "Fourier contra ruido rojo · PBI trimestral del INEI",
  variants: [{ name: "pbi", label: "PBI trimestral", defaults: { ciclos: 39 } }],
  controls: [{ id: "ciclos", label: "Veces que se repite el ciclo en los 79 trimestres", min: 3, max: 39, step: 1, unit: "" }],
  telemetry: [
    { id: "periodo", label: "Ciclo probado", formatSrc: "(s) => s.periodo.toFixed(2) + ' trim.'" },
    { id: "explica", label: "Explica", formatSrc: "(s) => s.explica.toFixed(1) + '%'" },
    { id: "umbral", label: "Del umbral del ruido", formatSrc: "(s) => s.umbral.toFixed(1) + '%'" },
    { id: "pValor", label: "p contra ruido rojo", formatSrc: "(s) => s.pValor.toFixed(3)" },
  ],
  steps: [
    paso("El vaivén", "¿Qué queda del PBI sin su tendencia?", "Al PBI trimestral se le quitó la tendencia de largo plazo. Queda un vaivén. ¿Se repite un ciclo, o es ruido que solo lo parece?", { focus: ["dato"], callouts: [{ target: "dato", label: "PBI sin tendencia", place: "bottom" }] }),
    paso("Probar", "¿Cómo se prueba un ciclo?", "Se prueba un ciclo a la vez. Este dura casi cuatro trimestres, como un año. Se dibuja su onda y se mide qué parte del vaivén explica: apenas 1.6%.", { sim: { ciclos: 20 }, focus: ["onda", "dato", "aqui"], callouts: [{ target: "onda", label: "Ciclo que se prueba", place: "top" }] }),
    paso("El ruido", "¿Cuándo un ciclo cuenta como real?", "El ruido rojo tiene inercia: cada trimestre se parece al anterior. Puede dibujar ciclos falsos. Cada ciclo tiene un umbral, y el de 3.95 trimestres llega a 20.1% de ese umbral.", { sim: { ciclos: 20 }, focus: ["espectro"], callouts: [{ target: "aqui", label: "Este ciclo", place: "top" }] }),
    paso("El único", "¿Hay algún ciclo que resuene?", "Solo uno supera el umbral, y por poco: el de 2.03 trimestres, con 101.3%. Alterna un trimestre alto y uno bajo. Tras corregir por haber probado 37 ciclos, p = 0.046.", { sim: { ciclos: 39 }, focus: ["espectro", "onda", "aqui"], callouts: [{ target: "aqui", label: "Único sobre el límite", place: "left" }] }),
    paso("Ahora tú", "¿Cuál es el ciclo que resuena?", "Recorre los ciclos de largo a corto. Mira cuál pasa la línea de 100%.", {
      sim: { ciclos: 20 },
      tryOut: { prompt: "Encuentra el ciclo que supera el umbral del ruido.", checkSrc: "(sim) => sim.umbral > 100", successText: "El ciclo de 2.03 trimestres llega a 101.3% del umbral. Ninguno de los otros 36 lo supera." },
    }),
  ],
});
