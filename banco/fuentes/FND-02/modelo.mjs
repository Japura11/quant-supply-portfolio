// Filtro de nivel local con ganancia fija, sobre el PBI trimestral sin efecto estacional de metodos/fnd_02.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const z = DATOS.z, n = z.length;
  const k = Math.round((params && Number.isFinite(+params.ganancia) ? +params.ganancia : DATOS.k) * 1e4) / 1e4;
  const m = [z[0]];
  for (let i = 1; i < n; i++) m.push(m[i - 1] + k * (z[i] - m[i - 1]));
  let zig = 0; for (let i = 1; i < n; i++) zig += Math.abs(m[i] - m[i - 1]) / (n - 1);
  const retraso = (1 - k) / k, q = (k * k) / (1 - k), j = DATOS.choque;
  const pesos = Array.from({ length: 8 }, (_, i) => 100 * k * (1 - k) ** i);
  return {
    ganancia: k, retraso: +retraso.toFixed(2), cambioMedio: Math.round(zig), enChoque: Math.round(m[j]), datoChoque: Math.round(z[j]), senalRuido: +q.toFixed(3),
    vista: { paneles: [
      { id: "serie", titulo: "PBI trimestral del Perú", unidad: "millones de S/ de 2007, sin efecto estacional · gris: dato · celeste: filtro · ámbar: nivel suavizado · rosa: 2.º trimestre de 2020", peso: 2.2, x: [0, n - 1], y: [70000, 165000], ejeY: [80000, 100000, 120000, 140000, 160000], ejeX: DATOS.ejeX, capas: [
        { id: "dato", tipo: "linea", y: z, color: "suave", grosor: 1.4 },
        { id: "nivel", tipo: "linea", y: DATOS.nivel, color: "ambar", grosor: 1.6, trazo: true },
        { id: "filtro", tipo: "linea", y: m, color: "cian", grosor: 3, ancla: [j + 6, m[j + 6]] },
        { id: "choque", tipo: "puntos", x: [j], y: [z[j]], color: "rosa", radio: 5 },
      ] },
      { id: "pesos", titulo: "Cuánto pesa cada dato en el filtro", unidad: "% del peso · eje: trimestres hacia atrás, 0 es el dato de hoy", peso: 1, x: [-0.6, 7.6], y: [0, 100], ejeY: [0, 50, 100], ejeX: pesos.map((_, i) => [i, i === 0 ? "hoy" : String(i)]), capas: [
        { id: "barras", tipo: "barras", y: pesos, color: "cian", ancho: 0.7, x: pesos.map((_, i) => i) },
      ] },
    ] },
  };
}
