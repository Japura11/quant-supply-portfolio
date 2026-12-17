// Regla (s,S) simulada sobre la demanda real normalizada de metodos/ds_08.py, contra el costo guardado de Q-learning. Puro y determinista.
// El control cambia S (hasta dónde pide la regla); s queda en el valor del método. El stock se simula con la misma lógica de Python.
function simModel(params, variant) {
  const dem = DATOS.demanda, n = dem.length, s = DATOS.s;
  const pedido = params && Number.isFinite(+params.nivel) ? Math.round(+params.nivel) : DATOS.S;
  const nivel = Math.max(s + 1, Math.min(26, pedido));
  const correr = (S) => {
    let inv = 10, total = 0, falta = 0, pedidos = 0, ped = 0; const cum = [], fin = [];
    for (const d of dem) {
      const q = inv <= s ? Math.max(0, S - inv) : 0, disp = inv + q, sobra = Math.max(0, disp - d), f = Math.max(0, d - disp);
      total += (q > 0 ? 4 : 0) + sobra + 5 * f; falta += f; if (q > 0) pedidos++;
      cum.push(+total.toFixed(2)); fin.push(sobra); inv = sobra;
    }
    return { cum, fin, costo: total / n, servicio: 100 * (1 - falta / dem.reduce((a, b) => a + b, 0)), pedidos };
  };
  const r = correr(nivel);
  return {
    nivel, costoRegla: +r.costo.toFixed(2), costoAprendido: DATOS.costoRl, servicioRegla: +r.servicio.toFixed(1), pedidos: r.pedidos,
    vista: { paneles: [
      { id: "demanda", titulo: "Demanda de importaciones y stock de la regla", unidad: "unidades normalizadas · azul demanda · ámbar stock al cierre (simulado)", peso: 1.5, x: [0, n - 1], y: [0, 26], ejeY: [0, 5, 10, 15, 20, 25], ejeX: DATOS.ejeX, capas: [
        { id: "nivelS", tipo: "horizontal", y: nivel, color: "rosa", texto: "Pide hasta S = " + nivel },
        { id: "demandaReal", tipo: "linea", y: dem, color: "azul", grosor: 2 },
        { id: "stock", tipo: "linea", y: r.fin, color: "ambar", grosor: 2.4 },
      ] },
      { id: "costo", titulo: "Costo acumulado en los meses de prueba", unidad: "unidades de costo · cian aprendido · ámbar regla (s,S)", peso: 1.3, x: [0, n - 1], y: [0, 2700], ejeY: [0, 500, 1000, 1500, 2000, 2500], ejeX: DATOS.ejeX, capas: [
        { id: "costoRl", tipo: "linea", y: DATOS.acumRl, color: "cian", grosor: 3 },
        { id: "costoSs", tipo: "linea", y: r.cum, color: "ambar", grosor: 3, trazo: true },
      ] },
    ] },
  };
}
