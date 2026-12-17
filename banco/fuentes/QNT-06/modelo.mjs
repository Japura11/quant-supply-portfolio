// Exponente de Hurst por DFA sobre los puntos reales de banco/metodos/qnt_06.py. Puro y determinista.
function simModel(params, variant) {
  const serie = DATOS.serie, n = serie.length;
  const hRaw = params && Number.isFinite(+params.h) ? +params.h : DATOS.hDefecto;
  const h = Math.round(hRaw * 10000) / 10000;
  const lx = DATOS.escalas.map((v) => Math.log10(v));
  const ly = DATOS.fluctuaciones.map((v) => Math.log10(v));
  const m = lx.length;
  let xm = 0, ym = 0;
  for (let i = 0; i < m; i++) { xm += lx[i] / m; ym += ly[i] / m; }
  const recta = lx.map((x) => ym + h * (x - xm));
  let err = 0;
  for (let i = 0; i < m; i++) err += Math.abs(ly[i] - recta[i]) / m;
  const [lo, hi] = DATOS.intervalo;
  const bajo = [], alto = [];
  for (let i = 0; i < m; i++) {
    const a = ym + lo * (lx[i] - xm), b = ym + hi * (lx[i] - xm);
    bajo.push(Math.min(a, b)); alto.push(Math.max(a, b));
  }
  const enAzar = h >= lo && h <= hi;
  return {
    h, error: +err.toFixed(3), veredicto: enAzar ? "azar" : "memoria",
    vista: { paneles: [
      { id: "serie", titulo: "IPC Lima (sin estacionalidad)", unidad: "variación mensual, %", peso: 1.4, x: [0, n - 1], y: [-0.8, 1.6], ejeX: DATOS.ejeX, ejeY: [-0.8, 0, 0.8, 1.6], capas: [
        { id: "cero", tipo: "horizontal", y: 0, color: "suave" },
        { id: "dato", tipo: "linea", y: serie, color: "azul", grosor: 1.5 },
      ] },
      { id: "escala", titulo: "Escalamiento DFA (IPC Lima)", unidad: "log10 fluctuación (%) vs ventana en meses", peso: 1.8, x: [0.87, 1.73], y: [-0.98, 0.16], ejeX: DATOS.ejeEscala, ejeY: [-0.9, -0.6, -0.3, 0], capas: [
        { id: "azar", tipo: "banda", x: lx, bajo, alto, color: "suave", ancla: [lx[12], bajo[12]] },
        { id: "recta", tipo: "linea", x: lx, y: recta, color: enAzar ? "cian" : "rosa", grosor: 2.6, ancla: [lx[11], recta[11]] },
        { id: "puntos", tipo: "puntos", x: lx, y: ly, color: "ambar", radio: 4.2, ancla: [lx[14], ly[14]] },
      ] },
    ] },
  };
}
