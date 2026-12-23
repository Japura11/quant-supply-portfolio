// Difusión de un golpe en la red de correlaciones, como metodos/phy_05.py: u(t) = exp(-t·L) u(0). Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const nom = DATOS.comp, n = nom.length, A = DATOS.enlaces;
  const t = params && Number.isFinite(+params.t) ? +params.t : 2;
  // Laplaciano L = D - W de la componente del PBI
  const L = nom.map(() => nom.map(() => 0));
  for (const [i, j, w] of A) { L[i][j] -= w; L[j][i] -= w; L[i][i] += w; L[j][j] += w; }
  // Valores y vectores propios (Jacobi), suficiente para una matriz de 5 x 5
  const M = L.map((f) => f.slice()), V = nom.map((_, i) => nom.map((_, j) => (i === j ? 1 : 0)));
  for (let vuelta = 0; vuelta < 60; vuelta++) {
    let p = 0, q = 1, mayor = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.abs(M[i][j]) > mayor) { mayor = Math.abs(M[i][j]); p = i; q = j; }
    if (mayor < 1e-14) break;
    const th = 0.5 * Math.atan2(2 * M[p][q], M[q][q] - M[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < n; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = c * a - s * b; M[k][q] = s * a + c * b; }
    for (let k = 0; k < n; k++) { const a = M[p][k], b = M[q][k]; M[p][k] = c * a - s * b; M[q][k] = s * a + c * b; }
    for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
  }
  const u = nom.map((_, i) => { let s = 0; for (let k = 0; k < n; k++) s += V[i][k] * Math.exp(-t * M[k][k]) * V[0][k]; return s; });
  let rec = 1; for (let i = 2; i < n; i++) if (u[i] > u[rec]) rec = i;
  const colores = nom.map((_, i) => (i === 0 ? "rosa" : i === 1 ? "cian" : "lavanda"));
  return {
    t, pbi: +u[0].toFixed(4), manufactura: +u[1].toFixed(4), recibe: u[rec] < 0.005 ? "nadie aún" : nom[rec], recibeValor: +u[rec].toFixed(4), masa: +u.reduce((a, b) => a + b, 0).toFixed(4),
    vista: { paneles: [
      { id: "enlaces", titulo: "Qué tan juntas se mueven dos series", unidad: "correlación de sus variaciones mensuales (r)", peso: 1, x: [-0.6, DATOS.enlacesTodos.length - 0.4], y: [-0.5, 0.9], ejeY: [-0.4, 0, 0.4, 0.8], ejeX: DATOS.enlacesTodos.map((e, i) => [i, e.rotulo]), capas: [
        { id: "r", tipo: "barras", y: DATOS.enlacesTodos.map((e) => e.r), ancho: 0.62, colores: DATOS.enlacesTodos.map((e) => e.color), color: "azul" },
      ] },
      { id: "reparto", titulo: "Dónde está el golpe con tiempo de difusión " + t, unidad: "fracción del golpe inicial · 1.00 = todo en el PBI mensual", peso: 1.3, x: [-0.6, n - 0.4], y: [0, 1.05], ejeY: [0, 0.25, 0.5, 0.75, 1], ejeX: nom.map((s, i) => [i, s]), capas: [
        { id: "equilibrio", tipo: "horizontal", y: DATOS.equilibrio, color: "ambar", texto: "reparto parejo " + DATOS.equilibrio.toFixed(2) },
        { id: "golpe", tipo: "barras", y: u, ancho: 0.62, colores, color: "lavanda", ancla: [rec, u[rec]] },
      ] },
    ] },
  };
}
