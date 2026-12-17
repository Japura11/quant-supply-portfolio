// Filtro HMM de dos estados con los parámetros estimados por metodos/qnt_03.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const cambio = params && Number.isFinite(+params.cambio) ? +params.cambio : -0.1;
  const meses = params && Number.isFinite(+params.meses) ? Math.round(+params.meses) : 0;
  const { calma, tension, A, historia } = DATOS, n = historia.length;
  const densidad = (x, e) => Math.exp(-0.5 * ((x - e.media) / e.volatilidad) ** 2) / (e.volatilidad * Math.sqrt(2 * Math.PI));
  let p = DATOS.hoy; const futuro = [p];
  for (let k = 0; k < meses; k++) {
    const antes = p * A[1][1] + (1 - p) * A[0][1], t = antes * densidad(cambio, tension), c = (1 - antes) * densidad(cambio, calma);
    p = t / (t + c); futuro.push(p);
  }
  const xs = Array.from({ length: 121 }, (_, i) => -4.5 + i * 0.075);
  return {
    cambio, meses, prob: +(100 * p).toFixed(1), estado: p >= 0.5 ? "tensión" : "calma",
    vista: { paneles: [
      { id: "regimen", titulo: "Probabilidad de estar en régimen de tensión", unidad: "%, con lo que se sabía cada mes · dólar en soles", peso: 1.5, x: [0, n + 12], y: [0, 100], ejeX: DATOS.ejeX, ejeY: [0, 50, 100], capas: [
        { id: "umbral", tipo: "horizontal", y: 50, color: "suave" },
        { id: "pasado", tipo: "linea", y: historia.map((v) => 100 * v), color: "morado", grosor: 1.8, ancla: [125, 100 * historia[125]] },
        { id: "futuro", tipo: "linea", x: futuro.map((_, k) => n - 1 + k), y: futuro.map((v) => 100 * v), color: "rosa", grosor: 3 },
        { id: "aqui", tipo: "puntos", x: [n - 1 + meses], y: [100 * p], color: "rosa", radio: 6 },
      ] },
      { id: "estados", titulo: "Qué tan común es cada variación mensual", unidad: "variación del dólar en un mes · celeste: calma · ámbar: tensión", peso: 1.3, x: [-4.5, 4.5], y: [0, 0.7], ejeX: [-4, -2, 0, 2, 4].map((v) => [v, v + "%"]), ejeY: [], capas: [
        { id: "calma", tipo: "linea", x: xs, y: xs.map((x) => densidad(x, calma)), color: "cian", grosor: 2.4, ancla: [0.45, densidad(0.45, calma)] },
        { id: "tension", tipo: "linea", x: xs, y: xs.map((x) => densidad(x, tension)), color: "ambar", grosor: 2.4, ancla: [2.1, densidad(2.1, tension)] },
        { id: "mes", tipo: "vertical", x: cambio, color: "rosa", texto: cambio.toFixed(1) + "%" },
      ] },
    ] },
  };
}
