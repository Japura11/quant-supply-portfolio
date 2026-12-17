// GARCH(1,1) con los parámetros estimados por metodos/qnt_04.py. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const { omega, alpha, beta, sigma } = DATOS, rho = alpha + beta, dias = 500;
  const choque = params && Number.isFinite(+params.choque) ? +params.choque : 5;
  const normal2 = omega / (1 - rho), normal = Math.sqrt(normal2);
  const manana2 = omega + alpha * choque * choque + beta * normal2;
  const camino = [normal];
  for (let t = 1; t <= dias; t++) camino.push(Math.sqrt(normal2 + (manana2 - normal2) * Math.pow(rho, t - 1)));
  let vuelta = 0;
  for (let t = 1; t <= dias; t++) if (camino[t] > 1.05 * normal) vuelta = t;
  const mitad = Math.log(0.5) / Math.log(rho), n = sigma.length;
  return {
    choque, normal: +normal.toFixed(3), manana: +camino[1].toFixed(3), vuelta, mitad: +mitad.toFixed(1),
    vista: { paneles: [
      { id: "historia", titulo: "Volatilidad de la bolsa de Lima", unidad: "% diario, estimada por GARCH", peso: 1.5, x: [0, n - 1], y: [0, DATOS.techo], ejeX: DATOS.ejeX, capas: [
        { id: "sigma", tipo: "linea", y: sigma, color: "morado", grosor: 1.8, ancla: [DATOS.pico, sigma[DATOS.pico]] },
        { id: "normal", tipo: "horizontal", y: normal, color: "cian", texto: "normal " + normal.toFixed(2) + "%" },
      ] },
      { id: "golpe", titulo: "Si hoy la bolsa se mueve " + choque.toFixed(1) + "%", unidad: "volatilidad esperada, % diario · partiendo de lo normal", peso: 1.5, x: [0, dias], y: [1.2, 3], ejeX: [0, 100, 200, 300, 400, 500].map((v) => [v, v ? v + " días" : "hoy"]), ejeY: [1.5, 2, 2.5, 3], capas: [
        { id: "base", tipo: "horizontal", y: normal, color: "cian" },
        { id: "camino", tipo: "linea", y: camino, color: "rosa", grosor: 2.8, ancla: [40, camino[40]] },
        { id: "mitad", tipo: "vertical", x: mitad, color: "ambar", texto: "mitad del golpe" },
      ] },
    ] },
  };
}
