// Regla (s,S) simulada sobre la demanda real de metodos/ds_08.py, contra el costo guardado de Q-learning. Puro y determinista.
// El control cambia S (hasta dónde pide la regla); s queda en el valor del método. Misma lógica que Python: s y S se multiplican
// por el nivel reciente (promedio de los 12 meses previos / 10). El dibujo divide por ese nivel, así s y S se ven fijos.
function simModel(params, variant) {
  const dem = DATOS.demanda, f = DATOS.factor, n = dem.length, s = DATOS.s;
  const pedido = params && Number.isFinite(+params.nivel) ? Math.round(+params.nivel) : DATOS.S;
  const nivel = Math.max(s + 1, Math.min(16, pedido));
  let inv = 10, total = 0, falta = 0, vacios = 0; const cum = [], fin = [];
  dem.forEach((d, i) => {
    const q = inv <= s * f[i] ? Math.max(0, nivel * f[i] - inv) : 0, disp = inv + q, sobra = Math.max(0, disp - d), corto = Math.max(0, d - disp);
    total += (q > 0 ? 4 : 0) + sobra + 5 * corto; falta += corto; if (sobra < 1e-6) vacios++;
    cum.push(+total.toFixed(2)); fin.push(sobra / f[i]); inv = sobra;
  });
  return {
    nivel, costoRegla: +(total / n).toFixed(2), costoAprendido: DATOS.costoRl, servicioRegla: +(100 * (1 - falta / dem.reduce((a, b) => a + b, 0))).toFixed(1), vacios,
    vista: { paneles: [
      { id: "demanda", titulo: "Demanda de importaciones y stock de la regla", unidad: "10 = promedio de los 12 meses previos · azul demanda · ámbar stock al cierre (simulado)", peso: 1.5, x: [0, n - 1], y: [0, 17], ejeY: [0, 5, 10, 15], ejeX: DATOS.ejeX, capas: [
        { id: "nivelS", tipo: "horizontal", y: nivel, color: "rosa", texto: "Pide hasta S = " + nivel },
        { id: "demandaReal", tipo: "linea", y: dem.map((d, i) => d / f[i]), color: "azul", grosor: 2 },
        { id: "stock", tipo: "linea", y: fin, color: "ambar", grosor: 2.4 },
      ] },
      { id: "costo", titulo: "Costo acumulado en los meses de prueba", unidad: "unidades de costo · cian aprendido · ámbar regla (s,S)", peso: 1.3, x: [0, n - 1], y: [0, 600], ejeY: [0, 200, 400, 600], ejeX: DATOS.ejeX, capas: [
        { id: "costoRl", tipo: "linea", y: DATOS.acumRl, color: "cian", grosor: 3 },
        { id: "costoSs", tipo: "linea", y: cum, color: "ambar", grosor: 3, trazo: true },
      ] },
    ] },
  };
}
