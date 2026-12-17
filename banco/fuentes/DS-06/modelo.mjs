// Encogimiento hacia la media común (metodos/ds_06.py) con las medias guardadas. Puro y determinista.
// El control aplica el mismo encogimiento a los cinco días; el método real usa uno por día (70.4 a 70.8%).
function simModel(params, variant) {
  const suelta = DATOS.suelta, real = DATOS.real, mu = DATOS.mu, k = suelta.length;
  const pedido = params && Number.isFinite(+params.encoge) ? +params.encoge : 70.5;
  const encoge = Math.max(0, Math.min(100, pedido)), s = encoge / 100;
  const error = (a) => { let t = 0; for (let i = 0; i < k; i++) { const e = real[i] - ((1 - a) * suelta[i] + a * mu); t += e * e / k; } return Math.sqrt(t); };
  const est = suelta.map((v) => (1 - s) * v + s * mu);
  const rmse = error(s), rmseSuelta = error(0);
  const cx = [], cy = []; for (let a = 0; a <= 100; a += 5) { cx.push(a); cy.push(error(a / 100)); }
  const px = [], py = []; for (let i = 0; i < k; i++) { px.push(i, i, i); py.push(suelta[i], est[i], null); }
  let mejor = 0; for (let i = 1; i < k; i++) if (Math.abs(real[i] - est[i]) > Math.abs(real[mejor] - est[mejor])) mejor = i;
  return {
    encoge, rmse: +rmse.toFixed(3), rmseSuelta: +rmseSuelta.toFixed(3),
    vista: { paneles: [
      { id: "dias", titulo: "Índice de la bolsa de Lima: variación media por día", unidad: "% por día · azul 1.ª mitad · ámbar 2.ª mitad real · cian estimado", peso: 1.7, x: [-0.5, k - 0.5], y: [-0.2, 0.3], ejeY: [-0.2, -0.1, 0, 0.1, 0.2, 0.3], ejeX: DATOS.grupos.map((g, i) => [i, g]), capas: [
        { id: "comun", tipo: "horizontal", y: mu, color: "lavanda", texto: "Media común" },
        { id: "puente", tipo: "linea", x: px, y: py, color: "suave", grosor: 2, ancla: [mejor, est[mejor]] },
        { id: "suelta", tipo: "puntos", x: suelta.map((_, i) => i), y: suelta, color: "azul", radio: 6 },
        { id: "real", tipo: "puntos", x: real.map((_, i) => i), y: real, color: "ambar", radio: 6 },
        { id: "estimado", tipo: "puntos", x: est.map((_, i) => i), y: est, color: "cian", radio: 8 },
      ] },
      { id: "error", titulo: "Error en la segunda mitad según cuánto se encoge", unidad: "puntos de variación diaria, promedio de los cinco días", peso: 1.2, x: [0, 100], y: [0.1, 0.24], ejeY: [0.1, 0.15, 0.2], ejeX: [0, 25, 50, 75, 100].map((v) => [v, v + "%"]), capas: [
        { id: "sin", tipo: "horizontal", y: rmseSuelta, color: "ambar", texto: "Sin encoger " + rmseSuelta.toFixed(3) },
        { id: "curva", tipo: "linea", x: cx, y: cy, color: "azul", grosor: 2.5 },
        { id: "aqui", tipo: "puntos", x: [encoge], y: [rmse], color: "rosa", radio: 7 },
      ] },
    ] },
  };
}
