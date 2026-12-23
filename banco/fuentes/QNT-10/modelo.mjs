// Backtest walk-forward con los pronósticos y errores de metodos/qnt_10.py: el control elige cuál corte mirar. Puro.
function simModel(params, variant) {
  const K = DATOS.mEts.length, h = DATOS.h;
  const c = params && Number.isFinite(+params.corte) ? Math.max(1, Math.min(K, Math.round(+params.corte))) : K;
  const a = (c - 1) * h, b = c * h;
  const dentro = (arr) => arr.map((v, i) => (i >= a && i < b ? v : null));
  const media = (arr, n) => { let s = 0; for (let i = 0; i < n; i++) s += arr[i]; return s / n; };
  const ets = DATOS.mEts[c - 1], base = DATOS.mBase[c - 1];
  const aEts = media(DATOS.mEts, c), aBase = media(DATOS.mBase, c);
  const idx = DATOS.mEts.map((_, i) => i), n = DATOS.real.length;
  return {
    corte: c, fecha: DATOS.origenes[c - 1], ets: +ets.toFixed(4), ingenuo: +base.toFixed(4), dif: +(ets - base).toFixed(4),
    acumEts: +aEts.toFixed(3), acumIngenuo: +aBase.toFixed(3), mejora: +((1 - aEts / aBase) * 100).toFixed(1),
    gana: DATOS.mEts.slice(0, c).filter((v, i) => v < DATOS.mBase[i]).length,
    vista: { paneles: [
      { id: "serie", titulo: "Importaciones FOB desde el corte " + DATOS.origenes[c - 1], unidad: "millones de US$ por mes · cian: real · rosa: ETS · ámbar: ingenuo (repite el último dato)", peso: 1.3, x: [0, n - 1], y: [3400, 7100], ejeY: [4000, 5000, 6000, 7000], ejeX: DATOS.ejeX, capas: [
        { id: "ventana", tipo: "tramo", x0: a, x1: b - 1, color: "lavanda" },
        { id: "real", tipo: "linea", y: DATOS.real, color: "cian", grosor: 2, ancla: [a + 2, DATOS.real[a + 2]] },
        { id: "pEts", tipo: "linea", y: dentro(DATOS.pEts), color: "rosa", grosor: 3.4, ancla: [a + 3, DATOS.pEts[a + 3]] },
        { id: "pBase", tipo: "linea", y: dentro(DATOS.pBase), color: "ambar", grosor: 3, trazo: true },
        { id: "corteV", tipo: "vertical", x: a, color: "lavanda", texto: "corte " + DATOS.origenes[c - 1] },
      ] },
      { id: "errores", titulo: "Error de cada corte", unidad: "error relativo (menor es mejor) · rosa: ETS · ámbar: ingenuo · franja: el corte elegido", peso: 1, x: [-0.6, K - 0.4], y: [0, 1.7], ejeY: [0, 0.5, 1, 1.5], ejeX: DATOS.origenes.map((f, i) => [i, f]), capas: [
        { id: "elegido", tipo: "tramo", x0: c - 1.5, x1: c - 0.5, color: "lavanda" },
        { id: "bEts", tipo: "barras", x: idx.map((i) => i - 0.2), y: DATOS.mEts, ancho: 0.36, color: "rosa", ancla: [c - 1.2, ets] },
        { id: "bBase", tipo: "barras", x: idx.map((i) => i + 0.2), y: DATOS.mBase, ancho: 0.36, color: "ambar" },
      ] },
    ] },
  };
}
