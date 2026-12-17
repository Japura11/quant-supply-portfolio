// Gradient Boosting contra el ingenuo estacional, con los pronósticos guardados de metodos/ds_05.py. Puro y determinista.
// El control recorta la prueba a los últimos meses; con todos los meses da la cifra de Python.
function simModel(params, variant) {
  const real = DATOS.real, gb = DATOS.gb, ing = DATOS.ingenuo, n = real.length;
  const pedido = params && Number.isFinite(+params.meses) ? Math.round(+params.meses) : n;
  const meses = Math.max(12, Math.min(n, pedido)), desde = n - meses;
  let sg = 0, si = 0;
  const ahorro = [], rg = [], pg = [], pi = [], colores = [];
  for (let i = 0; i < n; i++) {
    const eg = Math.abs(real[i] - gb[i]), ei = Math.abs(real[i] - ing[i]);
    if (i >= desde) { sg += eg / meses; si += ei / meses; }
    const dentro = i >= desde;
    ahorro.push(dentro ? ei - eg : null); rg.push(dentro ? real[i] : null); pg.push(dentro ? gb[i] : null); pi.push(dentro ? ing[i] : null);
    colores.push(ei - eg >= 0 ? "cian" : "rosa");
  }
  let mejor = desde; for (let i = desde; i < n; i++) if (ahorro[i] > ahorro[mejor]) mejor = i;
  const ventaja = +(100 * (1 - sg / si)).toFixed(1);
  let ganados = 0; for (let i = desde; i < n; i++) if (Math.abs(real[i] - gb[i]) < Math.abs(real[i] - ing[i])) ganados++;
  return {
    meses, maeGb: +sg.toFixed(3), maeIng: +si.toFixed(3), ventaja, ganados, desde: DATOS.fechas[desde].slice(0, 7),
    vista: { paneles: [
      { id: "serie", titulo: "PBI mensual del Perú", unidad: "variación mensual, % · azul real · cian Boosting · ámbar ingenuo", peso: 1.9, x: [0, n - 1], y: [-20, 12], ejeY: [-15, -10, -5, 0, 5, 10], ejeX: DATOS.ejeX, capas: [
        { id: "descartado", tipo: "tramo", x0: 0, x1: Math.max(0, desde - 0.5), color: "suave" },
        { id: "real", tipo: "linea", y: rg, color: "azul", grosor: 2 },
        { id: "ingenuo", tipo: "linea", y: pi, color: "ambar", grosor: 1.6, trazo: true },
        { id: "boosting", tipo: "linea", y: pg, color: "cian", grosor: 2.4 },
      ] },
      { id: "ahorro", titulo: "Error que Boosting ahorra cada mes", unidad: "puntos de variación · cian gana Boosting · rosa gana el ingenuo", peso: 1.2, x: [-0.5, n - 0.5], y: [-9, 9], ejeY: [-8, -4, 0, 4, 8], ejeX: DATOS.ejeX, capas: [
        { id: "barras", tipo: "barras", y: ahorro, ancho: 0.72, colores, ancla: [mejor, ahorro[mejor]] },
      ] },
    ] },
  };
}
