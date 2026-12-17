// Supervivencia de rachas de caída (Kaplan-Meier) contra el azar geométrico, con la curva guardada de metodos/ds_07.py. Puro y determinista.
// El control es cuántos meses lleva la racha; el modelo da la probabilidad de que caiga un mes más.
function simModel(params, variant) {
  const km = DATOS.km, az = DATOS.azar, d = DATOS.duraciones, kmax = DATOS.tMax;
  const pedido = params && Number.isFinite(+params.meses) ? Math.round(+params.meses) : 1;
  const t = Math.max(1, Math.min(kmax, pedido));
  const sigueKm = +(100 * km[t + 1] / km[t]).toFixed(1), sigueAzar = +(100 * DATOS.p).toFixed(1);
  const llegaron = d.filter((v) => v >= t).length, siguen = d.filter((v) => v > t).length;
  const conteo = [], colores = [], pos = [];
  for (let k = 1; k <= DATOS.largo; k++) { conteo.push(d.filter((v) => v === k).length); colores.push(k > t ? "cian" : "suave"); pos.push(k); }
  const pct = (a) => a.map((v) => +(100 * v).toFixed(2));
  const tiempos = km.map((_, i) => i);
  return {
    meses: t, sigueKm, sigueAzar, supervivenciaKm: +(100 * km[t]).toFixed(1), supervivenciaAzar: +(100 * az[t]).toFixed(1), llegaron, siguen,
    vista: { paneles: [
      { id: "conteo", titulo: "Rachas de caída del dólar según su duración", unidad: "número de rachas · cian: duraron más que lo que lleva la actual", peso: 1.5, x: [0.5, DATOS.largo + 0.5], y: [0, 22], ejeY: [0, 5, 10, 15, 20], ejeX: pos.map((k) => [k, k + (k === 1 ? " mes" : " meses")]), capas: [
        { id: "barras", tipo: "barras", x: pos, y: conteo, ancho: 0.7, colores },
        { id: "lleva", tipo: "vertical", x: t + 0.5, color: "rosa", texto: "Lleva " + t + (t === 1 ? " mes" : " meses") },
      ] },
      { id: "curva", titulo: "Rachas que siguen cayendo después de cada mes", unidad: "% de rachas · azul banda de 95% · cian datos · ámbar azar", peso: 1.5, x: [0, DATOS.largo], y: [0, 105], ejeY: [0, 25, 50, 75, 100], ejeX: tiempos.map((v) => [v, v + ""]), capas: [
        { id: "banda", tipo: "banda", x: tiempos, bajo: pct(DATOS.bajo), alto: pct(DATOS.alto), color: "azul" },
        { id: "km", tipo: "linea", x: tiempos, y: pct(km), color: "cian", grosor: 3 },
        { id: "azar", tipo: "linea", x: tiempos, y: pct(az), color: "ambar", grosor: 2, trazo: true },
        { id: "aquiKm", tipo: "puntos", x: [t], y: [100 * km[t]], color: "rosa", radio: 7 },
        { id: "aquiAzar", tipo: "puntos", x: [t], y: [100 * az[t]], color: "ambar", radio: 6 },
      ] },
    ] },
  };
}
