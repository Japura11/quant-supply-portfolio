// PELT en el navegador, con los mismos datos y el mismo costo que metodos/ds_02.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const y = DATOS.serie, n = y.length, minimo = DATOS.minimo;
  const factor = params && Number.isFinite(+params.factor) ? +params.factor : 1;
  const pen = 3 * Math.log(n) * factor;
  let m = 0; for (const v of y) m += v / n;
  let s = 0; for (const v of y) s += (v - m) * (v - m) / n;
  s = Math.sqrt(s);
  const a = [0], b = [0];
  for (const v of y) { const z = (v - m) / s; a.push(a[a.length - 1] + z); b.push(b[b.length - 1] + z * z); }
  const costo = (i, j) => { const k = j - i, d = a[j] - a[i]; return k * Math.log(Math.max(0, b[j] - b[i] - d * d / k) / k + DATOS.eps); };
  const F = [-pen], antes = [-1];
  for (let t = 1; t <= n; t++) {
    F[t] = Infinity; antes[t] = -1;
    for (let i = 0; i <= t - minimo; i++) { const c = F[i] + costo(i, t) + pen; if (c < F[t]) { F[t] = c; antes[t] = i; } }
  }
  const cortes = []; for (let t = n; antes[t] > 0; t = antes[t]) cortes.unshift(antes[t]);
  const bordes = [0, ...cortes, n], mx = [], my = [];
  for (let k = 0; k + 1 < bordes.length; k++) {
    let q = 0; for (let i = bordes[k]; i < bordes[k + 1]; i++) q += y[i] / (bordes[k + 1] - bordes[k]);
    mx.push(bordes[k], Math.min(bordes[k + 1], n - 1), bordes[k + 1]); my.push(q, q, null);
  }
  const colores = ["morado", "azul", "cian", "ambar"];
  const ultimo = cortes.length ? cortes[cortes.length - 1] : 0;
  return {
    factor, penalidad: +pen.toFixed(2), quiebres: cortes.length, tramos: cortes.length + 1,
    ultimoCorte: cortes.length ? DATOS.fechas[ultimo].slice(0, 7) : "ninguno", mediaActual: +my[my.length - 2].toFixed(2),
    vista: { paneles: [
      { id: "serie", titulo: "PBI mensual del Perú", unidad: "variación contra el mismo mes del año anterior, %", peso: 2.4, x: [0, n - 1], y: [-45, 65], ejeX: DATOS.ejeX, capas: [
        ...bordes.slice(0, -1).map((i, k) => ({ id: "tramo" + k, tipo: "tramo", x0: i, x1: Math.min(bordes[k + 1], n - 1), color: colores[k % 4] })),
        { id: "dato", tipo: "linea", y, color: "suave", grosor: 1.4 },
        { id: "medias", tipo: "linea", x: mx, y: my, color: "cian", grosor: 3, ancla: [60, my[3 * bordes.findIndex((b, k) => bordes[k + 1] > 60)]] },
        ...cortes.map((i, k) => ({ id: "corte" + k, tipo: "vertical", x: i, color: "rosa", texto: DATOS.fechas[i].slice(0, 7) })),
      ] },
      { id: "curva", titulo: "Cuántos cortes deja cada penalidad", unidad: "penalidad como múltiplo de la regla BIC", peso: 1, x: [0.2, 3.05], y: [0, 22], ejeY: [0, 10, 20], ejeX: [0.25, 0.5, 1, 1.5, 2, 3].map((v) => [v, v + "×"]), capas: [
        { id: "opciones", tipo: "linea", x: DATOS.curva.map((c) => c.factor), y: DATOS.curva.map((c) => c.n_quiebres), color: "azul" },
        { id: "aqui", tipo: "puntos", x: [factor], y: [cortes.length], color: "rosa", radio: 6 },
      ] },
    ] },
  };
}
