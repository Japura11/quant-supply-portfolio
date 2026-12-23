// Recta de crecimiento constante (mínimos cuadrados sobre el logaritmo) como en metodos/fnd_04.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const { t, y, obs } = DATOS, n = y.length;
  const g = params && Number.isFinite(+params.pendiente) ? +params.pendiente : 3.25, d = params && Number.isFinite(+params.arranque) ? +params.arranque : 0;
  let mt = 0, my = 0; for (let i = 0; i < n; i++) { mt += t[i] / n; my += y[i] / n; }
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (t[i] - mt) * (y[i] - my); sxx += (t[i] - mt) ** 2; syy += (y[i] - my) ** 2; }
  const b1 = sxy / sxx, b0 = my - b1 * mt;                              // la mejor recta (OLS)
  const suma = (a, b) => { let s = 0; for (let i = 0; i < n; i++) s += (y[i] - a - b * t[i]) ** 2; return s; };
  const bu = Math.log(1 + g / 100), au = b0 + Math.log(1 + d / 100), su = suma(au, bu), sm = suma(b0, b1);
  const linea = (a, b) => t.map((v) => Math.exp(a + b * v)), res = t.map((v, i) => 100 * (y[i] - au - bu * v));
  return {
    pendiente: g, arranque: d, r2: +(1 - su / syy).toFixed(3), extra: +(100 * (su / sm - 1)).toFixed(2), mejorPendiente: +(100 * (Math.exp(b1) - 1)).toFixed(2),
    vista: { paneles: [
      { id: "serie", titulo: "PBI trimestral del Perú", unidad: "millones de S/ de 2007 · gris: dato · celeste: tu recta · ámbar: la mejor recta", peso: 2, x: [0, n - 1], y: [60000, 230000], ejeY: [80000, 120000, 160000, 200000], ejeX: DATOS.ejeX, capas: [
        { id: "dato", tipo: "linea", y: obs, color: "suave", grosor: 1.6 },
        { id: "mejor", tipo: "linea", y: linea(b0, b1), color: "ambar", grosor: 2, trazo: true, ancla: [30, Math.exp(b0 + b1 * t[30])] },
        { id: "recta", tipo: "linea", y: linea(au, bu), color: "cian", grosor: 3, ancla: [60, Math.exp(au + bu * t[60])] },
      ] },
      { id: "errores", titulo: "Cuánto se aleja cada trimestre de tu recta", unidad: "% · celeste: dato sobre la recta · rosa: dato bajo la recta · se elevan al cuadrado y se suman", peso: 1.1, x: [-1, n], y: [-60, 40], ejeY: [-60, -40, -20, 0, 20, 40], ejeX: DATOS.ejeX, capas: [
        { id: "barras", tipo: "barras", y: res, colores: res.map((v) => (v >= 0 ? "cian" : "rosa")), ancho: 0.75 },
      ] },
    ] },
  };
}
