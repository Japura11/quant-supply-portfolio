// Umbral de rareza de Isolation Forest (metodos/ds_09.py) con los puntajes guardados. Puro y determinista.
// Los 37 puntajes marcados por la corrida son exactos; más abajo del umbral solo hay la muestra de 250 fechas, que se escala al total.
function simModel(params, variant) {
  const N = DATOS.total, pun = DATOS.puntajes, z = DATOS.z, ex = DATOS.marcados, K = ex.length;
  const ns = pun.filter((p) => p < DATOS.umbral).sort((a, b) => b - a), w = (N - K) / ns.length;
  const pedido = params && Number.isFinite(+params.porcentaje) ? +params.porcentaje : 2.5;
  const porcentaje = Math.max(0.5, Math.min(5, pedido));
  const puntajeEn = (r) => {
    if (r <= K) return ex[r - 1];
    const f = Math.max(0, Math.min(ns.length - 1, (r - K) / w - 0.5)), i = Math.floor(f), j = Math.min(ns.length - 1, i + 1);
    return ns[i] + (ns[j] - ns[i]) * (f - i);
  };
  const umbralDe = (m) => (puntajeEn(m) + puntajeEn(m + 1)) / 2;
  const contar = (t) => { let a = 0, b = 0; for (let i = 0; i < pun.length; i++) if (pun[i] >= t) { a++; if (Math.abs(z[i]) <= 3) b++; } return [a, b]; };
  const marcadas = Math.round((porcentaje / 100) * N), umbral = umbralDe(marcadas);
  const [enMuestra, falsas] = contar(umbral);
  const nx = [], ny = [], ax = [], ay = [], fx = [], fy = [];
  for (let i = 0; i < pun.length; i++) {
    if (pun[i] < umbral) { nx.push(i); ny.push(pun[i]); } else if (Math.abs(z[i]) > 3) { ax.push(i); ay.push(pun[i]); } else { fx.push(i); fy.push(pun[i]); }
  }
  const cx = [], cm = [], cf = [];
  for (let c = 0.5; c <= 5.001; c += 0.5) { const [a, b] = contar(umbralDe(Math.round((c / 100) * N))); cx.push(+c.toFixed(1)); cm.push(a); cf.push(b); }
  return {
    porcentaje, marcadas, umbral: +umbral.toFixed(3), enMuestra, falsas,
    vista: { paneles: [
      { id: "puntajes", titulo: "Puntaje de rareza de 250 fechas del índice", unidad: "puntaje · gris normales · rosa raras con salto extremo · ámbar raras sin salto extremo", peso: 1.7, x: [0, pun.length - 1], y: [0.3, 0.9], ejeY: [0.4, 0.5, 0.6, 0.7, 0.8], ejeX: DATOS.ejeX, capas: [
        { id: "umbral", tipo: "horizontal", y: umbral, color: "lavanda", texto: "Umbral " + umbral.toFixed(3) },
        { id: "normales", tipo: "puntos", x: nx, y: ny, color: "suave", radio: 2.5 },
        { id: "extremas", tipo: "puntos", x: ax, y: ay, color: "rosa", radio: 5 },
        { id: "falsas", tipo: "puntos", x: fx, y: fy, color: "ambar", radio: 5 },
      ] },
      { id: "efecto", titulo: "Fechas marcadas de la muestra según el porcentaje", unidad: "número de fechas de la muestra · azul marcadas · ámbar sin salto extremo", peso: 1.2, x: [0.25, 5.25], y: [0, 26], ejeY: [0, 5, 10, 15, 20, 25], ejeX: cx.map((v) => [v, v + "%"]), capas: [
        { id: "marcadasCurva", tipo: "linea", x: cx, y: cm, color: "azul", grosor: 2.5 },
        { id: "falsasCurva", tipo: "linea", x: cx, y: cf, color: "ambar", grosor: 2.5 },
        { id: "aquiMarcadas", tipo: "puntos", x: [porcentaje], y: [enMuestra], color: "rosa", radio: 6 },
        { id: "aquiFalsas", tipo: "puntos", x: [porcentaje], y: [falsas], color: "rosa", radio: 6 },
      ] },
    ] },
  };
}
