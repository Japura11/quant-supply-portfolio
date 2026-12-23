// Entropía y información mutua (Miller-Madow) como en metodos/fnd_03.py, a partir de la matriz de transición guardada. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const peso = params && Number.isFinite(+params.peso) ? Math.min(100, Math.max(0, +params.peso)) : 100, w = peso / 100;
  const C = DATOS.cuentas, n = DATOS.n, f = DATOS.fila, g = [0, 1, 2, 3].map((j) => C.reduce((s, r) => s + r[j], 0));
  const M = C.map((r, i) => r.map((v, j) => w * v + ((1 - w) * f[i] * g[j]) / n));
  const H = (a) => { const nz = a.filter((v) => v > 0); let h = 0; for (const v of nz) h -= (v / n) * Math.log2(v / n); return h + (nz.length - 1) / (2 * n * Math.LN2); };
  const hx = H(f), hy = H(g), hxy = H(M.flat()), mi = Math.max(0, hx + hy - hxy);
  const pct = M.map((r, i) => r.map((v) => (100 * v) / f[i]));
  const E = DATOS.etiquetas;
  return {
    peso, ayuda: +((100 * mi) / hy).toFixed(2), sorpresa: +hy.toFixed(4), queda: +(hy - mi).toFixed(4), anticipada: +mi.toFixed(4),
    vista: { paneles: [
      { id: "matriz", titulo: "Qué grupo sigue a cada grupo", unidad: "% de las veces · morado: baja fuerte · azul: baja · celeste: sube · ámbar: sube fuerte", peso: 1.5, x: [-1, 19], y: [0, 60], ejeY: [0, 25, 50],
        ejeX: E.map((e, i) => [i * 5 + 1.5, "tras " + e.toLowerCase()]), capas: [
          { id: "azar", tipo: "horizontal", y: 25, color: "suave", texto: "sin pista: 25%" },
          { id: "barras", tipo: "barras", x: pct.flatMap((r, i) => r.map((_, j) => i * 5 + j)), y: pct.flat(), colores: pct.flatMap((r) => ["morado", "azul", "cian", "ambar"]), ancho: 0.85 },
        ] },
      { id: "bits", titulo: "Sorpresa del próximo mes", unidad: "bits · dos bits equivalen a elegir entre cuatro opciones parejas", peso: 1, x: [-0.6, 2.6], y: [0, 2.4], ejeY: [0, 1, 2], ejeX: [[0, "sorpresa total"], [1, "sorpresa que queda"], [2, "sorpresa anticipada"]], capas: [
        { id: "total", tipo: "barras", x: [0], y: [hy], color: "suave", ancho: 0.6 },
        { id: "queda", tipo: "barras", x: [1], y: [hy - mi], color: "azul", ancho: 0.6 },
        { id: "anticipada", tipo: "barras", x: [2], y: [mi], color: "rosa", ancho: 0.6 },
      ] },
    ] },
  };
}
