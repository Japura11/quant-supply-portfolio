// Análisis paralelo de Horn, como metodos/qnt_09.py: un factor es real si su valor propio supera el percentil 95 del azar. Puro.
function simModel(params, variant) {
  const lam = DATOS.lam, horn = DATOS.horn95, p = lam.length;
  const k = params && Number.isFinite(+params.k) ? Math.max(1, Math.min(p, Math.round(+params.k))) : 5;
  let ganan = 0; for (let i = 0; i < p; i++) { if (lam[i] > horn[i]) ganan++; else break; }
  const suma = (n) => { let s = 0; for (let i = 0; i < n; i++) s += lam[i]; return (s / p) * 100; };
  const idx = lam.map((_, i) => i), n = DATOS.f1.length;
  const colores = lam.map((_, i) => (i >= k ? "suave" : i < ganan ? "cian" : "rosa"));
  return {
    k, horn: ganan, varAcum: +suma(k).toFixed(1), varHorn: +suma(ganan).toFixed(1), var1: +suma(1).toFixed(1),
    ruido: Math.max(0, k - ganan), perdidos: Math.max(0, ganan - k), lambda1: lam[0], umbral1: horn[0],
    vista: { paneles: [
      { id: "serie", titulo: "Factor 1 mes a mes", unidad: "puntaje estandarizado · el movimiento común de las siete series · línea vertical: mitad de la muestra", peso: 1, x: [0, n - 1], y: [-6.5, 3.5], ejeY: [-4, 0, 3], ejeX: DATOS.ejeX, capas: [
        { id: "f1", tipo: "linea", y: DATOS.f1, color: "morado", grosor: 1.6, ancla: [DATOS.iMin, DATOS.f1[DATOS.iMin]] },
        { id: "corte", tipo: "vertical", x: DATOS.iCorte, color: "ambar", texto: "mitad: " + DATOS.corte },
      ] },
      { id: "scree", titulo: "Retienes " + k + " de " + p + " factores", unidad: "valor propio (cuánto explica cada factor) · barras cian: ganan al azar · rosa: ruido · gris: no retenidos · ámbar: nivel del azar", peso: 1.3, x: [-0.6, p - 0.4], y: [0, 2.3], ejeY: [0, 0.5, 1, 1.5, 2], ejeX: idx.map((i) => [i, "Factor " + (i + 1)]), capas: [
        { id: "lambda", tipo: "barras", y: lam, ancho: 0.6, colores, color: "cian", ancla: [Math.min(k, p) - 1, lam[Math.min(k, p) - 1]] },
        { id: "azar", tipo: "linea", x: idx, y: horn, color: "ambar", grosor: 2.6, ancla: [3, horn[3]] },
        { id: "azarP", tipo: "puntos", x: idx, y: horn, color: "ambar", radio: 5 },
      ] },
    ] },
  };
}
