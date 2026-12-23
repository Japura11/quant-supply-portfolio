import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Clasificador de monedas: una tecla elige cómo fue el mes anterior y las cuatro pilas muestran
// con qué frecuencia vino después cada estado. El medidor da la sorpresa de la moneda que cae: -log2(frecuencia).
const { datos, metricas } = celda("FND-03", "importaciones_fob");
const BASE = { x: -122, y: -36, w: 244, d: 92, r: 8 };
const M = {
  estados: datos.etiquetas, pct: datos.matriz_transicion_pct,
  conPista: datos.entropia_condicional_bits, sinPista: datos.entropia_bits,
  inicio: [3, 3], xs: [-74, -42, -10, 22], y: -5, r: 10, grueso: 2, copa: 5, boca: 66,
  rampa: { x0: -108, z0: 104, x1: 42, z1: 88 },
  medidor: { x: 86, z: 17, r: 34, cara: 6.6, max: 4 },
};
const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [-110, -20, 134], [44, -5, 112]], 640, 420, { pad: 44, azimuth: 60 },
);

function en(p) { return k.iso(p, P); }
function S(s, o) { return k.solidSvg(s, o); }
function L(d, o) { return k.lineSvg(d, o); }
function D(pts, o) { return k.dotsSvg(pts.map(en), o); }
function losa(x, y, w, d, r, z, h, o, b = 0.4) { return S(k.slabOf({ x, y, w, d, r }, z, h, P, 3, b), o); }
function suave(t) { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); }
function enRampa(x) { const q = M.rampa; return q.z0 + ((x - q.x0) / (q.x1 - q.x0)) * (q.z1 - q.z0); }
function bits(i, j) { return -Math.log2(M.pct[i][j] / 100); }
function enCara(b, r) { const a = ((b / M.medidor.max) * 100 - 50) * (Math.PI / 180); return en([M.medidor.x + r * Math.sin(a), M.medidor.cara, M.medidor.z + r * Math.cos(a)]); }

// Prisma convexo dibujado en el plano x-z y extendido en y: rampa, monedas de canto y marco
function prisma(poli, y0, y1) {
  let area = 0;
  poli.forEach(([x, z], i) => { const [a, b] = poli[(i + 1) % poli.length]; area += x * b - a * z; });
  const q = area > 0 ? poli : [...poli].reverse(), n = q.length, cam = k.cameraOf(P);
  const f = q.map(([x, z]) => en([x, y1, z])), t = q.map(([x, z]) => en([x, y0, z]));
  const lados = q.map(([x, z], i) => {
    const [a, b] = q[(i + 1) % n], l = Math.hypot(a - x, b - z) || 1, nx = (b - z) / l, nz = (x - a) / l;
    return { ve: nx * cam.cosA * cam.cosE + nz * cam.sinE > 1e-6, nx, nz };
  });
  const tonos = [[], [], [], []], arriba = [], borde = [], arista = [];
  tonos[2].push(k.pathOf(f, true));
  lados.forEach((s, i) => {
    const j = (i + 1) % n;
    if (s.ve) {
      const cara = k.pathOf([f[i], t[i], t[j], f[j]], true);
      if (s.nz > 0.8) arriba.push(cara); else tonos[Math.max(0, Math.min(3, Math.floor((1 - s.nx * cam.sinA + s.nz) * 2)))].push(cara);
      arista.push(k.pathOf([f[i], f[j]])); borde.push(k.pathOf([t[i], t[j]]));
    } else borde.push(k.pathOf([f[i], f[j]]));
    if (s.ve !== lados[(i + n - 1) % n].ve) borde.push(k.pathOf([f[i], t[i]]));
  });
  const caras = [k.pathOf(f, true), ...lados.map((s, i) => (s.ve ? k.pathOf([f[i], t[i], t[(i + 1) % n], f[(i + 1) % n]], true) : ""))];
  return { fill: caras.join(""), shades: tonos.map((c) => c.join("")), top: arriba.join(""), crease: arista.join(""), outline: borde.join("") };
}
function disco(x, z, r, y0, y1, o, pasos = 24) {
  return S(prisma(Array.from({ length: pasos }, (_, i) => [x + r * Math.cos((i / pasos) * Math.PI * 2), z + r * Math.sin((i / pasos) * Math.PI * 2)]), y0, y1), o);
}

// t: avance de la moneda (0 a 1 rueda, 1 a 1.4 se hunde en la compuerta, 1.4 a 2 cae sobre la pila)
function pintar({ j, i, t, altos, teclas, sorpresa }) {
  const salida = {};
  M.xs.forEach((x, q) => {
    const z = M.copa, h = Math.max(0.4, altos[q]);
    let cantos = "";
    for (let c = M.grueso; c < h - 0.3; c += M.grueso) cantos += k.sideArc(x, M.y, M.r, z + c, P, 24);
    let pila = S(k.cylinder(x, M.y, M.r, z, h, P, 40), { tone: "mid", inner: L(cantos, { tone: "lo" }) }) + L(k.ring(x, M.y, 7, z + h, P, 32), { tone: "faint" });
    if (q === j && t > 1.4) {
      const caida = Math.min(1, (t - 1.4) / 0.6), zc = M.boca + 4 + (z + h - M.boca - 4) * caida * caida;
      pila += S(k.cylinder(x, M.y, M.r, zc, M.grueso, P, 40), { tone: "hi", crease: "lo" }) + L(k.ring(x, M.y, 7, zc + M.grueso, P, 32), { tone: "lo" });
    }
    salida["pila" + q] = pila;
  });
  let rueda = "";
  if (t < 1.4) {
    const x0 = M.rampa.x0 - 2, avance = t < 1 ? t * t * (1.6 - 0.6 * t) : 1;
    const x = x0 + (M.xs[j] - x0) * avance, baja = t > 1 ? 22 * ((t - 1) / 0.4) ** 2 : 0;
    const z = enRampa(x) + M.r + 0.2 - baja, g = -(x - x0) / M.r;
    const aro = (r) => k.pathOf(Array.from({ length: 28 }, (_, n) => en([x + r * Math.cos((n / 28) * 2 * Math.PI), M.y + 1.2, z + r * Math.sin((n / 28) * 2 * Math.PI)])), true);
    const marca = [0, 1, 2].map((n) => { const a = g + (n * 2 * Math.PI) / 3; return en([x + 4.4 * Math.cos(a), M.y + 1.2, z + 4.4 * Math.sin(a)]); });
    rueda = disco(x, z, M.r, M.y - 1.2, M.y + 1.2, { tone: "hi", crease: "lo" }, 36) + L(aro(7.4), { tone: "lo" }) + L(k.pathOf(marca, true), { tone: "mid" });
  }
  salida.rueda = rueda;
  // Teclas del mes anterior: la elegida queda hundida
  salida.teclas = teclas.map((h, q) => {
    const x = 44 + q * 17, y = 34, z = 5 + 2, alto = 5.5 - 3.6 * h;
    return S(k.cylinder(x, y, 6, z, alto, P, 32, 0.4), { tone: q === i ? "hi" : "mid" }) + L(flechas(q, x, y, z + alto), { tone: q === i ? "hi" : "mid" });
  }).join("");
  salida.aguja = S(prisma([[-0.7, 0], [-0.4, 29], [0.4, 29], [0.7, 0]].map(([a, b]) => {
    const g = ((sorpresa / M.medidor.max) * 100 - 50) * (Math.PI / 180);
    return [M.medidor.x + a * Math.cos(g) + b * Math.sin(g), M.medidor.z - a * Math.sin(g) + b * Math.cos(g)];
  }), M.medidor.cara, M.medidor.cara + 0.8), { tone: "hi", lit: true });
  return salida;
}

// Símbolo de cada estado: dos triángulos si el cambio fue fuerte, uno si fue leve; hacia el fondo sube, hacia el frente baja
function flechas(q, x, y, z) {
  const s = q < 2 ? 1 : -1, tri = (c) => k.onTop([[x - 2.4, c - s * 1.3], [x + 2.4, c - s * 1.3], [x, c + s * 1.5]], z, P, true);
  return q % 3 ? tri(y) : tri(y - 1.9) + tri(y + 1.9);
}

function leer({ i, j, sorpresa }) {
  return M.estados[i] + " → " + M.estados[j] + " · " + M.pct[i][j] + "% · " + sorpresa.toFixed(1) + " bits";
}

const capa = (id, html, extra = "") => `<g data-capa="${id}"${extra}>${html}</g>`;
const tornillo = (x, y, z, r = 1.4) => L(k.ring(x, y, r, z, P, 14)) + D([[x, y, z]], { size: 0.45 });

function base() {
  const o = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of k.corners(BASE, 18).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P))) {
    o.push(S(k.cylinder(x, y, 7, -17, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -15.4, 3.4, P, 28), { tone: "mid" }));
  }
  o.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.4), { tone: "mid" }), L(k.planOutline(k.insetPlan(BASE, 5), 0, P)));
  for (const [x, y] of k.corners(BASE, 11)) o.push(tornillo(x, y, 0, 2.2));
  return o.join("");
}

function espalda() {
  const o = [];
  // Panel trasero con ranuras de ventilación cerradas
  const p = { x: -104, y: -29, w: 148, d: 5, r: 1 };
  o.push(S(k.slabOf(p, 0, 86, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(p, 8, P, 3), { tone: "faint" }) }));
  for (const x of [-58, -26, 6]) for (const z of [34, 40, 46]) {
    o.push(L(k.pathOf([[x - 4, z], [x + 4, z], [x + 4, z + 2], [x - 4, z + 2]].map(([a, b]) => en([a, -24, b])), true), { tone: "lo" }));
  }
  // Escala de frecuencia: una marca cada 10% en el borde izquierdo del panel
  let m = "";
  for (let f = 0; f <= 60; f += 10) m += k.segment([-103, -24, M.copa + f], [-100.4, -24, M.copa + f], P);
  o.push(L(m, { tone: "mid" }), L(k.pathOf([en([-103, -24, M.copa]), en([-103, -24, M.copa + 60])]), { tone: "lo" }));
  return o.join("");
}

function nido(x, q) {
  const o = [];
  for (const dx of [-8.4, 8.4]) o.push(S(k.cylinder(x + dx, M.y - 10.6, 1.3, 0, 72, P, 14), { tone: "mid", crease: "none" }));
  o.push(S(k.cylinder(x, M.y, 13, 0, 2, P, 44), { tone: "lo" }), S(k.cylinder(x, M.y, 11.4, 2, M.copa - 2, P, 40, 0.4), { tone: "mid" }));
  return o.join("");
}

function etiqueta(x, q) {
  return losa(x - 8, 13, 16, 12, 1.4, 0, 1.4, { tone: "mid" }, 0) + L(flechas(q, x, 19, 1.4), { tone: "hi" }) + D([[x - 6.2, 19, 1.4], [x + 6.2, 19, 1.4]], { size: 0.4 });
}

function rampa() {
  const o = [], q = M.rampa;
  M.xs.forEach((x) => o.push(S(k.cylinder(x, M.y, 11.8, M.boca, enRampa(x) - M.boca - 2, P, 40), { tone: "mid", inner: L(k.sideArc(x, M.y, 11.8, M.boca + 2.4, P), { tone: "faint" }) })));
  o.push(S(prisma([[q.x0, q.z0 - 5], [q.x1, q.z1 - 5], [q.x1, q.z1], [q.x0, q.z0]], -24, 9), { tone: "mid" }));
  // Compuertas sobre cada pila
  M.xs.forEach((x) => {
    const z = enRampa;
    o.push(L(k.pathOf([[x - 11, -8], [x + 11, -8], [x + 11, -2], [x - 11, -2]].map(([a, b]) => en([a, b, z(a)])), true), { tone: "hi" }));
    o.push(D([[x - 13, -5, z(x - 13)], [x + 13, -5, z(x + 13)]], { size: 0.45 }));
  });
  // Guía trasera
  o.push(S(prisma([[q.x0, q.z0], [q.x1, q.z1], [q.x1, q.z1 + 4], [q.x0, q.z0 + 4]], -24, -21), { tone: "mid" }));
  return o.join("");
}

function tolva() {
  const c = { x: -120, y: -27, w: 22, d: 36, r: 2.5 };
  const o = [losa(-116, -24, 12, 30, 2, 0, 92, { tone: "mid" }), D([[-110, 6, 12], [-110, 6, 80]], { size: 0.45 })];
  o.push(S(k.slabOf(c, 92, 38, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(c, 97, P, 4) + k.sideSeam(c, 125, P, 4), { tone: "faint" }) }));
  const boca = [[-98, M.y - 3, enRampa(-98)], [-98, M.y + 3, enRampa(-98)], [-98, M.y + 3, enRampa(-98) + 21], [-98, M.y - 3, enRampa(-98) + 21]].map(en);
  o.push(`<path class="iso-fill" d="${k.pathOf(boca, true)}"/>`, L(k.pathOf(boca, true), { tone: "mid" }));
  o.push(L(k.planOutline({ x: -113, y: -15, w: 8, d: 20, r: 1 }, 130, P, 3)), L(k.planOutline(k.insetPlan(c, 2.4), 130, P, 4), { tone: "faint" }));
  return o.join("");
}

function pilar() {
  const q = M.rampa, o = [losa(q.x1, -24, 7, 33, 1.5, 0, q.z1 + 8, { tone: "mid" }), D([[q.x1 + 3.5, -20, q.z1 + 8], [q.x1 + 3.5, 5, q.z1 + 8]])];
  return o.join("");
}

function medidor() {
  const { x, z, r, cara } = M.medidor, c = { x: 55, y: -26, w: 62, d: 30, r: 3 }, o = [];
  o.push(losa(57, -24, 58, 28, 2, 0, 3, { tone: "lo" }, 0));
  o.push(S(k.slabOf(c, 3, 60, P, 4, 0.8), { tone: "mid" }));
  o.push(L(k.planOutline(k.insetPlan(c, 3), 63, P, 4), { tone: "faint" }), ...k.corners(c, 6).map(([a, b]) => tornillo(a, b, 63)));
  o.push(losa(70, -15, 32, 7, 2, 63, 2, { tone: "mid" }), losa(74, -13.5, 24, 4, 1.5, 65, 4, { tone: "mid" }));
  // Carátula: rectángulo saliente con la escala de 0 a 4 bits
  o.push(S(prisma([[59, 7], [113, 7], [113, 59], [59, 59]], 4, cara), { tone: "hi", crease: "lo" }));
  const arco = (rr, a, b) => Array.from({ length: 41 }, (_, n) => enCara(a + ((b - a) * n) / 40, rr));
  o.push(L(k.pathOf(arco(r, 0, 4))));
  let menor = "", mayor = "";
  for (let q = 0; q <= 40; q += 2) { const d = k.pathOf([enCara(q / 10, r), enCara(q / 10, q % 10 ? r + 2 : r + 4)]); if (q % 10) menor += d; else mayor += d; }
  o.push(L(menor), L(mayor, { tone: "mid" }));
  // Banda clara: de la sorpresa promedio sin pista a la sorpresa promedio con pista
  const banda = [...arco(r - 1, M.conPista, M.sinPista), ...arco(r - 5, M.conPista, M.sinPista).reverse()];
  o.push(`<path d="${k.pathOf(banda, true)}" fill="var(--anatomy-hi)"/>`);
  o.push(D([[61.5, cara, 9.5], [110.5, cara, 9.5], [61.5, cara, 56.5], [110.5, cara, 56.5]]));
  return o.join("");
}

function eje() {
  const { x, z, cara } = M.medidor;
  return disco(x, z, 3.2, cara, cara + 2, { tone: "mid" }) + D([[x, cara + 2, z]], { tone: "hi" });
}

function consola() {
  const c = { x: 34, y: 24, w: 71, d: 20, r: 3 }, o = [];
  o.push(S(k.slabOf(c, 0, 5, P, 4, 0.6), { tone: "mid" }), ...k.corners(c, 2.6).map((p) => D([[...p, 5]])));
  for (let q = 0; q < 4; q++) o.push(S(k.cylinder(44 + q * 17, 34, 7.4, 5, 2, P, 36), { tone: "lo" }));
  return o.join("");
}

function frente() {
  const o = [losa(-92, 33, 74, 11, 1.5, 0, 0.9, { tone: "lo", crease: "none" }, 0), L(k.planOutline({ x: -90.6, y: 34.4, w: 71.2, d: 8.2, r: 1 }, 0.9, P, 3), { tone: "faint" })];
  [[36.4, 46], [38.5, 56], [40.6, 34]].forEach(([y, w]) => o.push(L(k.lineOnTop([-85, y], [-85 + w, y], 0.9, P), { free: true })));
  o.push(D([[-88, 38.5, 0.9], [-22, 38.5, 0.9]]));
  return o.join("");
}

// Reposo: moneda ya caída; la pila elegida tiene una moneda (2%) menos porque esa moneda se dibuja aparte
const [I0, J0] = M.inicio;
const reposo = { i: I0, j: J0, t: 2, altos: M.pct[I0].map((v, q) => v - (q === J0 ? M.grueso : 0)), teclas: [0, 1, 2, 3].map((q) => (q === I0 ? 1 : 0)), sorpresa: bits(I0, J0) };
const v = pintar(reposo);
// La moneda de canto solo se ve por encima de la rampa y fuera de la tolva
const yc = M.y + 1.2;
const recorte = [[-98, enRampa(-98)], [60, enRampa(60)], [60, 170], [-98, 170]].map(([x, z]) => en([x, yc, z]));
const svg = k.figureSvg({
  width: 640, height: 420,
  label: "Clasificador de monedas. Una moneda rueda por una rampa y cae en una de cuatro pilas, una por cada estado del mes. La altura de cada pila es su frecuencia y un medidor de aguja marca la sorpresa en bits.",
  body: [
    `<clipPath id="fnd3-rampa"><path d="${k.pathOf(recorte, true)}"/></clipPath>`,
    base(), espalda(), ...M.xs.map((x, q) => nido(x, q) + capa("pila" + q, v["pila" + q])), tolva(),
    rampa(), capa("rueda", v.rueda, ' clip-path="url(#fnd3-rampa)"'), pilar(), M.xs.map(etiqueta).join(""),
    medidor(), capa("aguja", v.aguja), eje(), consola(), capa("teclas", v.teclas), frente(),
  ],
});

const live = `
const k = { ${Object.keys(k).join(", ")} };
const M = ${JSON.stringify(M)}, P = ${JSON.stringify(P)};
${[en, S, L, D, losa, suave, enRampa, bits, prisma, disco, flechas, pintar, leer].join("\n")}
(() => {
  const escenario = document.querySelector(".iso-stage"), lienzo = escenario.querySelector("svg");
  const lectura = document.querySelector("[data-readout]"), quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const capas = {}, previa = {};
  lienzo.querySelectorAll("[data-capa]").forEach((n) => { capas[n.dataset.capa] = n; });
  const e = ${JSON.stringify(reposo)};
  let cuadro = 0, antes = 0, gira = !quieto.matches, visible = false, espera = 0, pausa = 2.2;
  const metaAlto = (q) => M.pct[e.i][q] - (q === e.j ? M.grueso : 0);
  function dibujar() {
    const r = pintar(e);
    for (const c in r) if (previa[c] !== r[c]) capas[c].innerHTML = previa[c] = r[c];
    const texto = leer(e);
    if (lectura.textContent !== texto) lectura.textContent = texto;
    if (!gira) { escenario.setAttribute("aria-valuenow", String(e.i * 4 + e.j)); escenario.setAttribute("aria-valuetext", M.estados[e.i] + " y luego " + M.estados[e.j] + ", " + M.pct[e.i][e.j] + "%, " + bits(e.i, e.j).toFixed(1) + " bits"); }
  }
  function elegir(i, j) {
    if (i === e.i && j === e.j) return;
    if (e.t > 1.4) e.altos[e.j] += M.grueso;
    e.i = i; e.j = j; e.t = 0;
    if (quieto.matches) { e.t = 2; e.altos = e.altos.map((_, q) => metaAlto(q)); e.teclas = e.teclas.map((_, q) => (q === i ? 1 : 0)); e.sorpresa = bits(i, j); dibujar(); }
  }
  function paso(ahora) {
    const dt = antes ? Math.min((ahora - antes) / 1000, 1 / 30) : 1 / 60;
    antes = ahora;
    if (gira && e.t >= 2 && (pausa -= dt) <= 0) {
      const s = (e.i * 4 + e.j + 1) % 16;
      elegir(s >> 2, s & 3); pausa = 2.2;
    }
    e.t = Math.min(2, e.t + dt * (e.t < 1 ? 0.8 : 1.6));
    const sigue = 1 - Math.exp(-dt / 0.16);
    let quietas = e.t >= 2;
    const acercar = (a, b) => { if (Math.abs(b - a) < 0.005) return b; quietas = false; return a + (b - a) * sigue; };
    e.altos = e.altos.map((h, q) => acercar(h, metaAlto(q)));
    e.teclas = e.teclas.map((h, q) => acercar(h, q === e.i ? 1 : 0));
    e.sorpresa = acercar(e.sorpresa, bits(e.i, e.j));
    dibujar();
    cuadro = visible && (gira || !quietas) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { antes = 0; cuadro = requestAnimationFrame(paso); } };
  const ir = (i, j) => {
    gira = false; elegir(i, j); clearTimeout(espera);
    espera = setTimeout(() => { gira = !quieto.matches; pausa = 0.5; arrancar(); }, 6000);
    if (!quieto.matches) arrancar();
  };
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "80px 0px" }).observe(escenario);
  // El cursor elige la pila más cercana; un clic pasa a la tecla siguiente o a la que se toca
  const local = (ev) => { const c = lienzo.getBoundingClientRect(); return [((ev.clientX - c.left) / c.width) * 640, ((ev.clientY - c.top) / c.height) * 420]; };
  const cercana = (lista, p) => lista.map((a, n) => [Math.hypot(a[0] - p[0], (a[1] - p[1]) * (a[2] ?? 1)), n]).sort((a, b) => a[0] - b[0])[0];
  escenario.addEventListener("pointermove", (ev) => {
    const p = local(ev), pila = cercana(M.xs.map((x) => [...iso([x, M.y, 40], P), 0.2]), p);
    if (pila[0] < 24) ir(e.i, pila[1]);
  });
  escenario.addEventListener("click", (ev) => {
    const tecla = cercana([0, 1, 2, 3].map((q) => iso([44 + q * 17, 34, 10], P)), local(ev));
    ir(tecla[0] < 16 ? tecla[1] : (e.i + 1) % 4, e.j);
  });
  escenario.addEventListener("keydown", (ev) => {
    const a = { ArrowRight: [e.i, Math.min(3, e.j + 1)], ArrowLeft: [e.i, Math.max(0, e.j - 1)], ArrowUp: [Math.min(3, e.i + 1), e.j], ArrowDown: [Math.max(0, e.i - 1), e.j], Home: [0, 0], End: [3, 3] }[ev.key];
    if (!a) return;
    ev.preventDefault(); ir(a[0], a[1]);
  });
  dibujar();
})();
`;

guardar("FND-03", {
  titulo: "FND-03 · Clasificador de sorpresas", live,
  cuerpo: k.plateHtml({
    fig: "Fig FND-03", title: "Clasificador de sorpresas", hint: "Cursor: pila · clic: tecla", readout: leer(reposo),
    keys: [
      { mark: "lit", label: "Aguja: sorpresa de la moneda que cae, de 0 a 4 bits" },
      { mark: "raised", label: "Pilas: de cada 100 meses, cuántos siguieron así; cada moneda es 2%" },
      { mark: "edge", label: "Teclas: cómo fue el mes anterior, de baja fuerte a sube fuerte" },
    ],
    caption: `Cada mes de importaciones cae en uno de cuatro estados: baja fuerte, baja, sube o sube fuerte. La tecla hundida dice cómo fue el mes anterior y las pilas muestran qué vino después. Cuanto más baja la pila, más sorprende su moneda: 1 bit es como acertar una cara o sello. Tras una baja fuerte, ${M.pct[0][3]}% de las veces siguió una subida fuerte; tras una subida fuerte, solo ${M.pct[3][3]}%. En ${metricas["Transiciones analizadas"]} pares de meses, conocer el mes anterior baja la sorpresa promedio de ${M.sinPista.toFixed(2)} a ${M.conPista.toFixed(2)} bits, la marca clara del medidor: ${metricas["Ayuda del período anterior (%)"].toFixed(1)}% menos incertidumbre.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Clasificador de sorpresas: izquierda y derecha cambian de pila, arriba y abajo cambian el mes anterior" aria-valuemin="0" aria-valuemax="15" aria-valuenow="${I0 * 4 + J0}" aria-valuetext="${leer(reposo)}">${svg}</div>`,
  }),
});
