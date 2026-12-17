export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "pbi_mensual");
  return {
    serie: datos.serie, fechas: datos.fechas, minimo: 6, eps: 1e-4,
    ejeX: datos.fechas.map((f, i) => [i, f.slice(0, 4)]).filter(([i]) => datos.fechas[i].slice(5, 7) === "01"),
    curva: datos.curva_penalidad.map(({ factor, n_quiebres }) => ({ factor, n_quiebres })),
  };
};

const paso = (tab, title, narration, extra = {}) => ({ tab, title, narration, focus: null, accents: {}, reveal: null, camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra });

export default () => ({
  sceneId: "ds-02", title: "¿Cuándo cambió el ritmo del PBI?", about: "Cambio de régimen con PELT · PBI mensual del BCRP",
  variants: [{ name: "pbi", label: "PBI mensual", defaults: { factor: 1 } }],
  controls: [{ id: "factor", label: "Costo de cortar", min: 0.25, max: 3, step: 0.25, unit: "×" }],
  telemetry: [
    { id: "quiebres", label: "Cortes", formatSrc: "(s) => String(s.quiebres)" },
    { id: "ultimoCorte", label: "Último corte", formatSrc: "(s) => s.ultimoCorte" },
    { id: "mediaActual", label: "Ritmo actual", formatSrc: "(s) => s.mediaActual.toFixed(1) + ' %'" },
  ],
  steps: [
    paso("La serie", "Un promedio único engaña", "El PBI creció a ritmos distintos desde 2011. Un solo promedio mezcla la pandemia con los años tranquilos.", { focus: ["dato"] }),
    paso("Cortar", "Cada corte abre un tramo nuevo", "PELT busca los cortes que dejan cada tramo parejo por dentro, en promedio y en variación.", { focus: ["medias", "dato"], callouts: [{ target: "medias", label: "Promedio del tramo", place: "bottom" }] }),
    paso("El precio", "Cortar cuesta", "Si cortar fuera gratis, habría un corte en cada curva. Por eso cada corte paga una penalidad. Con un cuarto del costo normal salen 20 cortes.", { sim: { factor: 0.25 }, focus: ["curva", "serie"] }),
    paso("La regla", "Con la regla BIC quedan 7 cortes", "BIC fija el costo según cuántos datos hay. Quedan 7 cortes: cuatro de ellos rodean la pandemia.", { sim: { factor: 1 } }),
    paso("Ahora tú", "Encuentra los cortes que sobreviven", "Sube el costo de cortar. Los cortes que aguantan son los cambios más claros.", {
      sim: { factor: 1 },
      tryOut: { prompt: "Sube el costo hasta que queden solo 3 cortes.", checkSrc: "(sim) => sim.quiebres === 3", successText: "Quedan 3 cortes: los cambios que más pesan en la serie." },
    }),
  ],
});
