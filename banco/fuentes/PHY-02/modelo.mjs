// Modos normales (PCA) de siete series mensuales, con lo guardado por metodos/phy_02.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const v = DATOS.varianza, p = v.length, m = Math.min(p, Math.max(1, Math.round(params && Number.isFinite(+params.modos) ? +params.modos : 2)));
  const acum = []; let s = 0; for (const x of v) { s += x; acum.push(+s.toFixed(2)); }
  let para80 = p; for (let k = 0; k < p; k++) if (acum[k] >= 80) { para80 = k + 1; break; }
  const xs = v.map((_, k) => k + 1);
  return {
    modos: m, explicado: +acum[m - 1].toFixed(1), ultimo: v[m - 1], para80, llega80: acum[m - 1] >= 80 ? 1 : 0,
    vista: { paneles: [
      { id: "serie", titulo: "Los dos primeros modos en el tiempo", unidad: "desviaciones estándar · celeste: modo 1 · ámbar: modo 2 (solo si se conservan al menos dos)", peso: 1.5, x: [0, DATOS.modo1.length - 1], y: [-8, 8], ejeY: [-6, -3, 0, 3, 6], ejeX: DATOS.ejeX, capas: [
        { id: "modo1", tipo: "linea", y: DATOS.modo1, color: "cian", grosor: 1.6, ancla: [100, DATOS.modo1[100]] },
        { id: "modo2", tipo: "linea", y: m >= 2 ? DATOS.modo2 : DATOS.modo2.map(() => null), color: "ambar", grosor: 1.6, ancla: [140, DATOS.modo2[140]] },
      ] },
      { id: "info", titulo: "Cuánta información común queda", unidad: "% de la variación conjunta · barras: cada modo · línea: suma de los modos conservados · eje: número de modo", peso: 1.3, x: [0.4, p + 0.6], y: [0, 105], ejeY: [0, 25, 50, 75, 100], ejeX: xs.map((k) => [k, String(k)]), capas: [
        { id: "meta", tipo: "horizontal", y: 80, color: "suave", texto: "meta: 80%" },
        { id: "barras", tipo: "barras", x: xs, y: v, colores: v.map((_, k) => (k < m ? "cian" : "suave")), ancho: 0.55 },
        { id: "acumulada", tipo: "linea", x: xs.slice(0, m), y: acum.slice(0, m), color: "azul", grosor: 3 },
        { id: "aqui", tipo: "puntos", x: [m], y: [acum[m - 1]], color: "rosa", radio: 7 },
      ] },
    ] },
  };
}
