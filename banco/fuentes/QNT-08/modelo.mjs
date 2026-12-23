// Cierre de la brecha con el equilibrio: u(t) = u0 · phi^t, con phi = 0.5^(1/vida media) de metodos/qnt_08.py. Puro.
function simModel(params, variant) {
  const z0 = params && Number.isFinite(+params.z0) ? +params.z0 : 2;
  const vida = DATOS.vida, phi = Math.pow(0.5, 1 / vida), zona = 0.5;
  const cierre = z0 <= zona ? 0 : vida * Math.log2(z0 / zona);
  const xs = [], ys = [];
  for (let k = 0; k <= 24; k++) { const t = k / 4; xs.push(t); ys.push(z0 * Math.pow(phi, t)); }
  const ent = [0, 1, 2, 3, 4, 5, 6];
  const n = DATOS.serie.length;
  return {
    z0, vida, cierre: +cierre.toFixed(2), mitad: +(z0 / 2).toFixed(2), phi: +phi.toFixed(4), enUno: +(z0 * phi).toFixed(3),
    vista: { paneles: [
      { id: "pbi", titulo: "PBI trimestral y su equilibrio con el IPC", unidad: "millones de S/ de 2007 · cian: PBI observado · ámbar: equilibrio con el IPC", peso: 1.2, x: [0, n - 1], y: [85000, 165000], ejeY: [90000, 110000, 130000, 150000], ejeX: DATOS.ejeX, capas: [
        { id: "dato", tipo: "linea", y: DATOS.serie, color: "cian", grosor: 2.2, ancla: [DATOS.iMin, DATOS.serie[DATOS.iMin]] },
        { id: "equilibrio", tipo: "linea", y: DATOS.equilibrio, color: "ambar", grosor: 2.2, trazo: true },
      ] },
      { id: "cierre", titulo: "Cómo se cierra un desvío de " + z0.toFixed(1), unidad: "desvío en veces su variación habitual (σ) · rosa: desvío · franja: ±0.5σ, ya cerca del equilibrio", peso: 1, x: [0, 6], y: [0, 4.4], ejeY: [0, 1, 2, 3, 4], ejeX: ent.map((v) => [v, v ? v + " trim." : "hoy"]), capas: [
        { id: "zona", tipo: "banda", x: [0, 6], bajo: [0, 0], alto: [zona, zona], color: "cian" },
        { id: "camino", tipo: "linea", x: xs, y: ys, color: "rosa", grosor: 3, ancla: [1.5, z0 * Math.pow(phi, 1.5)] },
        { id: "pasos", tipo: "puntos", x: ent, y: ent.map((t) => z0 * Math.pow(phi, t)), color: "rosa", radio: 4.5 },
        { id: "mitadV", tipo: "vertical", x: vida, color: "ambar", texto: "mitad: " + vida.toFixed(1) + " trim." },
        { id: "cierreV", tipo: "vertical", x: cierre, color: "lavanda", texto: "en la franja: " + cierre.toFixed(1) + " trim." },
      ] },
    ] },
  };
}
