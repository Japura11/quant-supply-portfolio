// Actualización Beta-Binomial de la probabilidad de subida (metodos/fnd_01.py) con las subidas recuperadas de la media posterior guardada.
// Creencia inicial: Beta(f/2, f/2), centrada en 50%. Con f = 2 es la uniforme Beta(1,1) de Python. Puro y determinista.
function simModel(params, variant) {
  const N = DATOS.subidas.length, cum = DATOS.subidas;
  const n = Math.max(0, Math.min(N, Math.round(params && Number.isFinite(+params.vistos) ? +params.vistos : N)));
  const f = Math.max(2, Math.min(42, params && Number.isFinite(+params.peso) ? +params.peso : 2));
  const lg = (x) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
  const cf = (a, b, x) => { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d; for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; } return h; };
  const cdf = (a, b, x) => { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * cf(a, b, x) / a : 1 - bt * cf(b, a, 1 - x) / b; };
  const ppf = (a, b, q) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; cdf(a, b, m) < q ? (lo = m) : (hi = m); } return (lo + hi) / 2; };
  const a0 = f / 2, s = n ? cum[n - 1] : 0, a = a0 + s, b = a0 + (n - s), media = a / (a + b);
  const bajo = ppf(a, b, 0.025), alto = ppf(a, b, 0.975);
  const camino = [], plano = [];
  for (let k = 1; k <= N; k++) { camino.push(k <= n ? +(100 * (a0 + cum[k - 1]) / (f + k)).toFixed(2) : null); plano.push(+(100 * (1 + cum[k - 1]) / (k + 2)).toFixed(2)); }
  const dens = (p, x) => (x <= 0 || x >= 1 ? 0 : Math.exp(lg(p[0] + p[1]) - lg(p[0]) - lg(p[1]) + (p[0] - 1) * Math.log(x) + (p[1] - 1) * Math.log(1 - x)) / 100);
  const gx = [], gi = [], gp = []; for (let i = 1; i < 100; i++) { gx.push(i); gi.push(dens([a0, a0], i / 100)); gp.push(dens([a, b], i / 100)); }
  return {
    vistos: n, peso: f, subidas: s, probabilidad: +(100 * media).toFixed(1), bajo: +(100 * bajo).toFixed(1), alto: +(100 * alto).toFixed(1), ancho: +(100 * (alto - bajo)).toFixed(1),
    vista: { paneles: [
      { id: "camino", titulo: "Probabilidad de que el IPC de Lima suba en un mes", unidad: "% · cian creencia actual · gris punteada con creencia inicial plana", peso: 1.6, x: [0, N - 1], y: [0, 100], ejeY: [0, 25, 50, 75, 100], ejeX: DATOS.ejeX, capas: [
        { id: "mitad", tipo: "horizontal", y: 50, color: "lavanda", texto: "50%: sin sesgo" },
        { id: "plana", tipo: "linea", y: plano, color: "suave", grosor: 1.6, trazo: true },
        { id: "creencia", tipo: "linea", y: camino, color: "cian", grosor: 3 },
      ] },
      { id: "forma", titulo: "Qué tan creíble es cada probabilidad", unidad: "altura de la curva · gris antes de ver datos · cian ahora · eje: probabilidad de subida, %", peso: 1.3, x: [0, 100], y: [0, 0.17], ejeY: [0, 0.05, 0.1, 0.15], ejeX: [0, 25, 50, 75, 100].map((v) => [v, v + "%"]), capas: [
        { id: "antes", tipo: "linea", x: gx, y: gi, color: "suave", grosor: 2, trazo: true },
        { id: "ahora", tipo: "linea", x: gx, y: gp, color: "cian", grosor: 3, ancla: [100 * media, dens([a, b], media)] },
        { id: "media", tipo: "vertical", x: 100 * media, color: "rosa", texto: (100 * media).toFixed(1) + "%" },
      ] },
    ] },
  };
}
