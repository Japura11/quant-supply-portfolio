// Convergencia a la campana con lo guardado por metodos/fnd_05.py (bootstrap de bloques, cobre LME). Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const { k, asim, curt, err } = DATOS, m = k.length;
  const op = Math.min(m, Math.max(1, Math.round(params && Number.isFinite(+params.opcion) ? +params.opcion : 4))), i = op - 1;
  const ok = k.map((_, j) => Math.abs(asim[j]) <= 0.5 && Math.abs(curt[j]) <= 1 && err[j] <= 10);
  let kn = 0; for (let j = 0; j < m; j++) if (ok.slice(j).every(Boolean)) { kn = k[j]; break; }
  const xs = k.map((_, j) => j);
  return {
    opcion: op, meses: k[i], asimetria: asim[i], curtosis: curt[i], errorSS: err[i], cumple: ok[i] ? 1 : 0, kNormal: kn, ancho: +(100 / Math.sqrt(k[i])).toFixed(1),
    vista: { paneles: [
      { id: "forma", titulo: "Qué tanto se parece el promedio a una campana", unidad: "asimetría y curtosis, 0 es campana · azul: asimetría · ámbar: curtosis · eje: meses promediados", peso: 1.3, x: [-0.5, m - 0.5], y: [-1.2, 1.2], ejeY: [-1, -0.5, 0, 0.5, 1], ejeX: k.map((v, j) => [j, String(v)]), capas: [
        { id: "sel", tipo: "tramo", x0: i - 0.4, x1: i + 0.4, color: "morado" },
        { id: "campana", tipo: "horizontal", y: 0, color: "suave", texto: "campana: 0" },
        { id: "asim", tipo: "linea", x: xs, y: asim, color: "azul", grosor: 2.6, ancla: [1, asim[1]] },
        { id: "curt", tipo: "linea", x: xs, y: curt, color: "ambar", grosor: 2.6, ancla: [0, curt[0]] },
        { id: "aqui", tipo: "puntos", x: [i, i], y: [asim[i], curt[i]], color: "rosa", radio: 6 },
      ] },
      { id: "error", titulo: "Cuánto se equivoca el stock de seguridad normal", unidad: "% de diferencia con el real · celeste: cumple las tres reglas · rosa: falla · eje: meses promediados", peso: 1, x: [-0.5, m - 0.5], y: [0, 20], ejeY: [0, 10, 20], ejeX: k.map((v, j) => [j, String(v)]), capas: [
        { id: "sel", tipo: "tramo", x0: i - 0.4, x1: i + 0.4, color: "morado" },
        { id: "limite", tipo: "horizontal", y: 10, color: "suave", texto: "límite: 10%" },
        { id: "barras", tipo: "barras", x: xs, y: err, colores: ok.map((v) => (v ? "cian" : "rosa")), ancho: 0.5 },
      ] },
    ] },
  };
}
