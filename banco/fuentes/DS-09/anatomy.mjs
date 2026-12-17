import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Criba de precisión: cada ficha mide de alto su puntaje de rareza; la reja deja pasar solo las que quedan bajo el umbral.
const { datos, metricas } = celda("DS-09", "bvl_diario");
const UMBRAL = datos.umbral_puntaje;

// Fichas: la muestra guardada de la serie más todas las fechas atípicas, en orden de fecha.
const porFecha = new Map(datos.fechas.map((f, i) => [f, datos.puntajes[i]]));
datos.fechas_anomalas.forEach((f, i) => porFecha.set(f, datos.puntajes_anomalos[i]));
const FICHAS = [...porFecha].sort((a, b) => (a[0] < b[0] ? -1 : 1));
const RARAS = FICHAS.map(([, p], i) => (p > UMBRAL ? i : -1)).filter((i) => i >= 0);
const MAXIMA = FICHAS.findIndex(([f]) => f === metricas["Fecha más anómala"]);

const BASE = { x: -128, y: -46, w: 256, d: 114, r: 8 };
const M = {
  fichas: FICHAS, raras: RARAS, umbral: UMBRAL, n: FICHAS.length, inicio: MAXIMA,
  xs: 10, paso: 13, banda: 12, canal: 6, escala: 24, entra: -84, sale: 100,
  dial: [10, 0], dialR: 18, dialZ: 60, dialTop: 68,
};
const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [10, -32, 78], [28, 0, 68]], 640, 420, { pad: 46, azimuth: 50 },
);

function en(p) { return k.iso(p, P); }
function S(s, o) { return k.solidSvg(s, o); }
function L(d, o) { return k.lineSvg(d, o); }
function D(pts, o) { return k.dotsSvg(pts.map(en), o); }
function losa(x, y, w, d, r, z, h, o, b = 0.4) { return S(k.slabOf({ x, y, w, d, r }, z, h, P, 3, b), o); }
function suave(t) { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); }

// Todo lo que se mueve sale de u: la ficha entera es la que está bajo el palpador.
function pintar(u) {
  const i = Math.min(M.n - 1, Math.floor(u));
  const e = suave(u - i);
  const alto = (j) => M.fichas[j][1] * M.escala;
  const rara = (j) => M.fichas[j][1] > M.umbral;
  const ficha = (j, x0, x1, y, z) => {
    if (x1 - x0 < 0.3) return "";
    const h = alto(j);
    const tapa = x1 - x0 > 5 ? L(k.planOutline({ x: x0 + 1.4, y: y - 4.1, w: x1 - x0 - 2.8, d: 8.2, r: 0.8 }, z + h, P, 2), { tone: "faint" }) : "";
    return S(k.slabOf({ x: x0, y: y - 5.5, w: x1 - x0, d: 11, r: Math.min(1, (x1 - x0) / 3) }, z, h, P, 2, 0.3), { tone: rara(j) ? "hi" : "mid", crease: rara(j) ? "lo" : "faint" }) + tapa;
  };

  // Fichas por medir (salen del alimentador) y listones de la banda
  let llegan = "";
  for (let j = Math.min(M.n - 1, i + 8); j > i; j--) {
    const x = M.xs - (j - i - e) * M.paso;
    if (x + 3.5 > M.entra) llegan += ficha(j, Math.max(M.entra, x - 3.5), x + 3.5, 0, M.banda);
  }
  let listones = "";
  for (let m = -8; m <= 7; m++) {
    const x = M.xs + (m + 0.5 + e) * M.paso;
    if (x > M.entra && x < M.sale - 14) listones += k.lineOnTop([x, -7.5], [x, 7.5], M.banda, P);
  }

  // La ficha medida sigue por la banda o, si es más alta que la reja, el empujador la aparta
  const sacada = 15 * suave(e / 0.25);
  const cabeza = rara(i) ? -7.4 + 15 * suave(e / 0.25) * (1 - suave((e - 0.25) / 0.17)) : -7.4;
  const empuje = losa(8.6, -14, 2.8, cabeza + 14, 0.4, M.banda + 3, 2.8, { tone: "mid", crease: "none" }, 0)
    + losa(5.5, cabeza - 1.6, 9, 2.4, 0.5, M.banda + 0.6, 8, { tone: "mid" }, 0);
  const yMedida = rara(i) ? sacada : 0;
  const zMedida = rara(i) ? M.banda - (M.banda - M.canal) * suave((e - 0.25) / 0.17) : M.banda;
  const previas = M.raras.filter((j) => j < i).slice(-4).reverse();
  let cola = [];
  let y = rara(i) ? Math.max(15, sacada + 11.6) : 15;
  for (const j of previas) { if (y < 50) cola.push(ficha(j, 6.5, 13.5, y, M.canal)); y += 11.6; }
  const medida = rara(i) ? ficha(i, 6.5, 13.5, yMedida, zMedida) : e < 0.36 ? ficha(i, M.xs - 3.5 + e * M.paso, M.xs + 3.5 + e * M.paso, 0, M.banda) : "";

  // Fichas que ya pasaron bajo la reja
  let pasan = "";
  for (let j = Math.max(0, i - 7); j <= i; j++) {
    const x = M.xs + (i - j + e) * M.paso;
    if (rara(j) || (j === i && e < 0.36) || x > M.sale) continue;
    pasan = ficha(j, x - 3.5, x + 3.5, 0, M.banda) + pasan;
  }

  // Palpador y aguja: el alto de la ficha es el puntaje
  const sig = Math.min(M.n - 1, i + 1);
  const puntaje = M.fichas[i][1] + (M.fichas[sig][1] - M.fichas[i][1]) * suave((e - 0.42) / 0.16);
  const z = M.banda + puntaje * M.escala;
  const palpador = S(k.cylinder(10, 0, 2.4, z, 1.8, P, 20), { tone: "mid" })
    + S(k.cylinder(10, 0, 1.3, z + 1.8, 51 - z - 1.8, P, 16), { tone: "mid", crease: "none" });
  const a = puntaje * Math.PI * 2;
  const aguja = L(k.lineOnTop([10 - Math.sin(a) * 3.6, Math.cos(a) * 3.6], [10 + Math.sin(a) * 13.2, -Math.cos(a) * 13.2], M.dialTop + 0.2, P), { tone: "lit", free: "start", className: "ds-aguja" });
  // De atrás hacia adelante la pasada más lejana es la de menor x
  return { listones: L(listones, { tone: "faint" }), empuje, llegan, cola: medida + cola.join(""), palpador, pasan: pasan, aguja };
}

function leer(u) {
  const j = Math.round(u);
  const [fecha, p] = M.fichas[j];
  return fecha + " · puntaje " + p.toFixed(3) + (p > M.umbral ? " · no pasa (" + (M.raras.indexOf(j) + 1) + " de " + M.raras.length + ")" : " · pasa");
}

const capa = (id, html) => `<g data-capa="${id}">${html}</g>`;
const tornillo = (x, y, z, r = 1.4) => L(k.ring(x, y, r, z, P, 14), { tone: "lo" }) + D([[x, y, z]], { size: 0.45 });
function perilla(x, y, r, z, h, o = { tone: "mid" }) {
  return S(k.cylinder(x, y, r, z, h, P, 28), o) + L(k.knurl(x, y, r, z, z + h, 28, P, 0.2), { tone: "lo" }) + D([[x, y, z + h]], { tone: "hi" });
}

function base() {
  const o = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of k.corners(BASE, 22).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P))) {
    o.push(S(k.cylinder(x, y, 7, -17, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -15.4, 3.4, P, 28)));
  }
  o.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.4), { tone: "mid" }), L(k.planOutline(k.insetPlan(BASE, 5), 0, P)));
  for (const [x, y] of k.corners(BASE, 11)) o.push(tornillo(x, y, 0, 2.2));
  // Regla de paso: una marca mayor por ficha
  o.push(losa(-108, 48, 92, 8, 1, 0, 0.7, { tone: "lo", crease: "none" }, 0));
  const t = k.topTicks(-104, -20, 2.6, 5, 48, 0.7, [2, 3.8], P);
  o.push(L(t.minor), L(t.major, { tone: "mid" }), D([[-105.6, 54, 0.7], [-18.4, 54, 0.7]]));
  o.push(losa(50, 44, 56, 12, 1.5, 0, 0.9, { tone: "lo", crease: "none" }, 0), L(k.planOutline({ x: 51.5, y: 45.5, w: 53, d: 9, r: 1 }, 0.9, P, 3), { tone: "faint" }));
  [[47.6, 36], [50, 44], [52.4, 26]].forEach(([y, w]) => o.push(L(k.lineOnTop([58, y], [58 + w, y], 0.9, P), { free: true })));
  o.push(D([[54.4, 50, 0.9], [102, 50, 0.9]]));
  return o.join("");
}

function atras() {
  const o = [];
  // Poste del dial
  o.push(losa(1, -42, 18, 16, 2, 0, 5, { tone: "mid" }), tornillo(4, -39, 5), tornillo(16, -39, 5), tornillo(4, -29, 5), tornillo(16, -29, 5));
  o.push(S(k.cylinder(10, -34, 4.6, 5, 4, P, 24), { tone: "mid" }));
  o.push(S(k.cylinder(10, -34, 2.8, 9, 50, P, 24), { tone: "mid", crease: "none", inner: L(k.sideArc(10, -34, 2.8, 30, P) + k.sideArc(10, -34, 2.8, 44, P), { tone: "faint" }) }));
  o.push(losa(4, -40, 12, 12, 2, 59, 10, { tone: "mid" }));
  o.push(S(k.cylinder(10, -34, 2.8, 69, 8, P, 24), { tone: "mid", crease: "none" }), S(k.cylinder(10, -34, 3.6, 77, 2, P, 24), { tone: "mid" }));
  o.push(losa(7.4, -28, 5.2, 11, 1, 62, 4, { tone: "mid" }), D([[10, -24, 66]]));
  o.push(losa(16, -35.2, 3, 2.4, 0.5, 62, 4, { tone: "mid", crease: "none" }, 0), perilla(21, -34, 2.6, 61, 6));
  // Caja del empujador
  o.push(losa(2, -26, 16, 13, 1.6, 0, 22, { tone: "mid", inner: L(k.sideSeam({ x: 2, y: -26, w: 16, d: 13, r: 1.6 }, 17, P, 3), { tone: "faint" }) }));
  o.push(L(k.planOutline({ x: 4, y: -24, w: 12, d: 9, r: 1 }, 22, P, 3), { tone: "faint" }), D([[5.6, -22.4, 22], [14.4, -16.6, 22]]), perilla(10, -19.5, 2.6, 22, 2.4));
  return o.join("");
}

function banda() {
  const o = [];
  for (const x of [-70, -30, 40, 76]) o.push(losa(x, -13, 8, 26, 1.2, 0, 3, { tone: "lo" }), D([[x + 4, 11.6, 3]]));
  o.push(losa(-90, -10, 190, 20, 1.2, 3, 7, { tone: "mid", inner: L(k.sideSeam({ x: -90, y: -10, w: 190, d: 20, r: 1.2 }, 6, P, 3), { tone: "faint" }) }));
  o.push(D([-76, -56, -36, -16, 30, 50, 70].map((x) => [x, 10, 8]), { tone: "mid", size: 0.45 }));
  o.push(losa(-90, -7.5, 190, 15, 0.4, 10, 2, { tone: "mid" }, 0));
  return o.join("");
}

function alimentador() {
  const c = { x: -118, y: -16, w: 34, d: 32, r: 3 };
  const o = [S(k.slabOf(c, 0, 34, P, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(c, 6, P, 4) + k.sideSeam(c, 28, P, 4), { tone: "faint" }) })];
  const boca = [[-84, -7.5, 12], [-84, 7.5, 12], [-84, 7.5, 27], [-84, -7.5, 27]].map(en);
  o.push(`<path class="iso-fill" d="${k.pathOf(boca, true)}"/>`, L(k.pathOf(boca, true), { tone: "mid" }));
  o.push(L(k.planOutline(k.insetPlan(c, 3), 34, P, 4), { tone: "faint" }));
  k.corners(c, 5.5).forEach(([x, y]) => o.push(tornillo(x, y, 34, 1.2)));
  o.push(losa(-108, -8, 14, 16, 1.5, 34, 5, { tone: "mid" }), L(k.planOutline({ x: -105, y: -5, w: 8, d: 10, r: 1 }, 39, P, 3)));
  return o.join("");
}

function canal() {
  const o = [losa(3, 9.8, 12, 36, 0.6, 0, M.canal, { tone: "mid" }, 0)];
  o.push(losa(1, 10.5, 2.2, 35, 0.5, 0, 11, { tone: "mid" }, 0), D([[2.1, 18, 11], [2.1, 38, 11]], { size: 0.4 }));
  return o.join("");
}

function reja() {
  const x = 14.8, zU = M.banda + M.umbral * M.escala;
  const o = [losa(x - 0.4, -15, 4, 4, 0.8, 0, 42, { tone: "mid" })];
  [-8, -4, 0, 4, 8].forEach((y) => o.push(losa(x + 0.6, y - 0.8, 1.8, 1.6, 0.3, zU + 1.6, 38 - zU - 1.6 + 1, { tone: "mid", crease: "none" }, 0)));
  o.push(losa(x, -11, 3, 22, 0.3, zU, 1.6, { tone: "hi", crease: "lo" }, 0));
  // Poste frontal graduado: la marca clara es el umbral
  o.push(losa(x - 0.4, 11, 4, 4, 0.8, 0, 42, { tone: "mid" }));
  const xc = x + 3.6;
  let menor = "", mayor = "";
  for (let p = 0; p <= 20; p++) {
    const z = M.banda + (p / 20) * M.escala;
    if (p % 4) menor += k.segment([xc, 14.2, z], [xc, 13, z], P); else mayor += k.segment([xc, 14.2, z], [xc, 11.9, z], P);
  }
  o.push(L(menor), L(mayor, { tone: "mid" }));
  o.push(losa(x - 1.6, -17, 6.4, 34, 1.2, 38, 6, { tone: "mid" }), D([[x + 1.6, -13, 44], [x + 1.6, 13, 44]]), perilla(x + 1.6, 6, 2.8, 44, 4));
  return o.join("");
}

function salida() {
  const c = { x: 86, y: -16, w: 32, d: 32, r: 3 };
  const o = [S(k.slabOf(c, 0, 32, P, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(c, 6, P, 4) + k.sideSeam(c, 26, P, 4), { tone: "faint" }) })];
  o.push(L(k.planOutline(k.insetPlan(c, 3), 32, P, 4), { tone: "faint" }));
  k.corners(c, 5.5).forEach(([x, y]) => o.push(tornillo(x, y, 32, 1.2)));
  o.push(losa(97, -5, 10, 10, 1.5, 32, 2, { tone: "mid" }), perilla(102, 0, 3.4, 34, 3));
  return o.join("");
}

function bandeja() {
  const c = { x: -5, y: 43, w: 27, d: 20, r: 2 };
  const o = [losa(15, 17, 2.2, 26, 0.5, 0, 11, { tone: "mid" }, 0), D([[16.1, 22, 11], [16.1, 38, 11]], { size: 0.4 })];
  o.push(S(k.slabOf(c, 0, 27, P, 4, 0.8), { tone: "hi", inner: L(k.sideSeam(c, 5, P, 4) + k.sideSeam(c, 22, P, 4), { tone: "faint" }) }));
  o.push(L(k.planOutline({ x: 1, y: 50, w: 15, d: 6, r: 1.5 }, 27, P, 4), { tone: "mid" }), L(k.planOutline({ x: 2, y: 51, w: 13, d: 4, r: 1 }, 27, P, 4), { tone: "faint" }));
  k.corners(c, 3).forEach(([x, y]) => o.push(D([[x, y, 27]])));
  const tirador = [[2, 63, 10], [15, 63, 10], [15, 63, 15], [2, 63, 15]].map(en);
  o.push(L(k.pathOf(tirador, true), { tone: "lo" }), losa(4, 63, 9, 2.4, 0.8, 11, 2.6, { tone: "mid" }, 0));
  return o.join("");
}

function dial() {
  const [x, y] = M.dial, R = M.dialR, z = M.dialZ, t = M.dialTop;
  const o = [S(k.cylinder(x, y, 3.2, 50, 10, P, 20), { tone: "mid", inner: L(k.sideArc(x, y, 3.2, 54, P), { tone: "faint" }) })];
  o.push(S(k.cylinder(x, y, R, z, t - z, P, 64, 0.7), { tone: "hi", crease: "lo" }), L(k.knurl(x, y, R, t - 3.2, t, 80, P, 0.2)), L(k.sideArc(x, y, R, t - 3.2, P, 40), { tone: "faint" }));
  o.push(L(k.ring(x, y, R - 2, t, P, 64)));
  const g = k.radialTicks(x, y, R - 2, 50, 5, t, [1.3, 2.8], P);
  o.push(L(g.minor), L(g.major, { tone: "mid" }));
  const a = M.umbral * Math.PI * 2, r0 = 10.4, r1 = R - 2;
  const punto = (r, b) => [x + Math.sin(b) * r, y - Math.cos(b) * r];
  o.push(L(k.onTop([punto(r1, a - 0.09), punto(r0, a), punto(r1, a + 0.09)], t, P, true), { tone: "hi" }));
  o.push(losa(x + R - 1, y - 2.2, 4.6, 4.4, 1, z + 2, 4, { tone: "mid" }, 0), losa(x + R + 3.2, y - 3, 2.6, 6, 1, z + 1, 6, { tone: "mid" }, 0));
  o.push(L(k.ring(x, y, 1.7, t, P, 16), { tone: "mid" }));
  return o.join("");
}

const v = pintar(M.inicio);
const svg = k.figureSvg({
  width: 640, height: 420,
  label: "Criba de precisión. Las fichas avanzan por una banda, un palpador mide su alto y una reja graduada detiene las más altas, que un empujador aparta hacia una bandeja lateral. Un dial muestra el puntaje.",
  body: [
    base(), atras(), banda(), capa("listones", v.listones), alimentador(),
    losa(-84, -10, 86, 1.8, 0.4, 10, 4, { tone: "mid" }, 0), losa(18.4, -10, 68, 1.8, 0.4, 10, 4, { tone: "mid" }, 0),
    capa("empuje", v.empuje), capa("llegan", v.llegan),
    losa(-84, 8, 86, 2, 0.4, 10, 4, { tone: "mid" }, 0), canal(), capa("cola", v.cola),
    capa("palpador", v.palpador), reja(), capa("pasan", v.pasan),
    losa(18.6, 8, 68, 2, 0.4, 10, 4, { tone: "mid" }, 0), salida(), bandeja(), dial(), capa("aguja", v.aguja),
  ],
});

const live = `
const k = { ${Object.keys(k).join(", ")} };
const M = ${JSON.stringify(M)}, P = ${JSON.stringify(P)};
${[en, S, L, D, losa, suave, pintar, leer].join("\n")}
(() => {
  const escenario = document.querySelector(".iso-stage"), lienzo = escenario.querySelector("svg");
  const lectura = document.querySelector("[data-readout]"), quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const capas = {}, previa = {};
  lienzo.querySelectorAll("[data-capa]").forEach((n) => { capas[n.dataset.capa] = n; });
  let u = M.inicio, meta = u, cuadro = 0, antes = 0, gira = !quieto.matches, visible = false, espera = 0;
  const limitar = (x) => Math.min(M.n - 1, Math.max(0, x));
  function dibujar() {
    const r = pintar(u);
    for (const c in r) if (previa[c] !== r[c]) capas[c].innerHTML = previa[c] = r[c];
    const texto = leer(u);
    if (lectura.textContent !== texto) lectura.textContent = texto;
    if (!gira) { escenario.setAttribute("aria-valuenow", String(Math.round(u))); escenario.setAttribute("aria-valuetext", texto); }
  }
  function paso(ahora) {
    const dt = antes ? Math.min((ahora - antes) / 1000, 1 / 30) : 1 / 60;
    antes = ahora;
    if (gira) { meta = u = u >= M.n - 1 ? 0 : limitar(u + dt * 0.7); }
    else u = quieto.matches || Math.abs(meta - u) < 0.002 ? meta : u + (meta - u) * (1 - Math.exp(-dt / 0.3));
    dibujar();
    cuadro = visible && (gira || u !== meta) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { antes = 0; cuadro = requestAnimationFrame(paso); } };
  const ir = (x) => {
    gira = false; meta = Math.round(limitar(x)); clearTimeout(espera);
    espera = setTimeout(() => { gira = !quieto.matches; arrancar(); }, 5000);
    arrancar();
  };
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "80px 0px" }).observe(escenario);
  const puntero = (ev) => { const c = lienzo.getBoundingClientRect(); ir(((ev.clientX - c.left) / c.width - 0.12) / 0.76 * (M.n - 1)); };
  escenario.addEventListener("pointermove", puntero);
  escenario.addEventListener("pointerdown", puntero);
  escenario.addEventListener("keydown", (ev) => {
    const b = Math.round(gira ? u : meta);
    const a = { ArrowRight: b + 1, ArrowLeft: b - 1, Home: 0, End: M.n - 1,
      ArrowUp: M.raras.find((q) => q > b) ?? M.raras[M.raras.length - 1],
      ArrowDown: [...M.raras].reverse().find((q) => q < b) ?? M.raras[0] }[ev.key];
    if (a === undefined) return;
    ev.preventDefault(); ir(a);
  });
  dibujar();
})();
`;

const titulo = "DS-09 · Criba de días atípicos de la bolsa";
guardar("DS-09", {
  titulo, live,
  cuerpo: "<style>.ds-aguja{stroke-width:1.3}</style>" + k.plateHtml({
    fig: "Fig DS-09", title: "Criba de días atípicos", hint: "Mueve el cursor · flechas", readout: leer(M.inicio),
    keys: [
      { mark: "lit", label: "Aguja: puntaje de rareza del día que está bajo el palpador" },
      { mark: "raised", label: "Ficha clara: día atípico, más alto que la reja" },
      { mark: "edge", label: `Reja y marca del dial: umbral ${UMBRAL.toFixed(3)}` },
    ],
    caption: `Cada ficha es un día de la bolsa de Lima y su alto es su puntaje de rareza: sube cuando el salto del día o la agitación reciente se salen de lo normal. Si la ficha no cabe bajo la reja, el empujador la manda a la bandeja. Entre ${FICHAS[0][0]} y ${FICHAS[FICHAS.length - 1][0]} se apartaron ${metricas["Anomalías detectadas"]} días; el más raro fue ${metricas["Fecha más anómala"]}, con puntaje ${metricas["Puntaje máximo"].toFixed(3)}. Se muestran ${FICHAS.length} fechas: una muestra de la serie más todos los días atípicos.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Criba de días atípicos: izquierda y derecha cambian de día, arriba y abajo saltan entre días atípicos" aria-valuemin="0" aria-valuemax="${M.n - 1}" aria-valuenow="${M.inicio}" aria-valuetext="${leer(M.inicio)}">${svg}</div>`,
  }),
});
