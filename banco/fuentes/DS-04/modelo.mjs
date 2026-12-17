// Intervalos Split Conformal sobre tipo de cambio, misma regla que banco/metodos/ds_04.py. Puro y determinista.
function simModel(params, variant) {
  const puntajes = DATOS.puntajes, nCal = puntajes.length;
  const real = DATOS.real, pron = DATOS.pronostico, nTest = real.length;
  const cobRaw = params && Number.isFinite(+params.cobertura) ? +params.cobertura : 90;
  const cobertura = Math.max(50, Math.min(98, Math.round(cobRaw)));
  const k = Math.min(nCal, Math.ceil(((nCal + 1) * cobertura) / 100));
  const q = puntajes[k - 1];
  const bajo = [], alto = [], fueraX = [], fueraY = [];
  let dentro = 0;
  for (let i = 0; i < nTest; i++) {
    const lo = pron[i] - q, hi = pron[i] + q;
    bajo.push(lo); alto.push(hi);
    if (real[i] >= lo && real[i] <= hi) dentro++;
    else { fueraX.push(i); fueraY.push(real[i]); }
  }
  const fuera = nTest - dentro;
  const coberturaReal = +((dentro / nTest) * 100).toFixed(1);
  const colores = puntajes.map((_, i) => (i === k - 1 ? "rosa" : i < k - 1 ? "azul" : "suave"));
  const xCal = puntajes.map((_, i) => i + 1);
  return {
    cobertura, posicion: k, margen: +q.toFixed(4), coberturaReal, fuera,
    vista: { paneles: [
      { id: "prueba", titulo: "Tipo de cambio bancario (prueba)", unidad: "S/ por US$", peso: 1.9, x: [0, nTest - 1], y: [3.15, 4.2], ejeX: DATOS.ejeX, ejeY: [3.2, 3.5, 3.8, 4.1], capas: [
        { id: "banda", tipo: "banda", bajo, alto, color: "morado", ancla: [34, alto[34]] },
        { id: "pronostico", tipo: "linea", y: pron, color: "suave", grosor: 1.5, trazo: true },
        { id: "real", tipo: "linea", y: real, color: "cian", grosor: 2 },
        { id: "fuera", tipo: "puntos", x: fueraX, y: fueraY, color: "rosa", radio: 4.5 },
      ] },
      { id: "calibracion", titulo: "Errores de calibración ordenados", unidad: "S/ por US$ · 50 meses", peso: 1.2, x: [0, nCal + 1], y: [0, 0.19], ejeX: [[1, "1"], [25, "25"], [50, "50"]], ejeY: [0, 0.06, 0.12, 0.18], capas: [
        { id: "errores", tipo: "barras", x: xCal, y: puntajes, ancho: 0.72, colores },
        { id: "umbral", tipo: "horizontal", y: q, color: "rosa", texto: "q = S/ " + q.toFixed(3), ancla: [k, q] },
      ] },
    ] },
  };
}
