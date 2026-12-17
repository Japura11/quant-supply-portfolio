import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Volante de inercia con freno: el golpe del día lo empuja y la velocidad (volatilidad) baja despacio.
const { datos, metricas } = celda("QNT-04", "bvl_diario");
const FECHAS = datos.fechas;
const CHOQUE = datos.retornos.map(Math.abs);
const SIGMA = datos.sigma;
const NORMAL = datos.sigma_largo_plazo;
const ALFA = metricas["α (impacto)"];
const BETA = metricas["β (inercia)"];
const N = FECHAS.length;

const BASE = { x: -126, y: -86, w: 252, d: 166, r: 8 };
const PAPEL = { x: -110, y: 29, w: 220, d: 26, r: 0.3 };

// Medidas que comparten el dibujo fijo y el vivo (x: tiempo, y: fondo a frente, z: altura)
const G = {
  x0: -100, paso: 200 / (N - 1), papelZ: 7.2,
  eje: [-44, -22], radio: 38, ruedaZ: 14, ruedaTapa: 24,
  dialR: 24, dialTapa: 70, dialPista: 17.4, dialMax: 3, ang0: (-173 * Math.PI) / 180, giro: (270 * Math.PI) / 180,
  palanca: [18, -22], martillo: [84, -13.5], brazo: 36, gradosPorPunto: 9,
};

const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [-44, -72, 82], [-44, -22, 72]],
  640, 420, { pad: 46, azimuth: 50, elevation: 31 },
);

const en = (pt) => k.iso(pt, P);
const S = k.solidSvg;
const L = k.lineSvg;
const D = k.dotsSvg;
const losa = (x, y, w, d, r, z, h, bisel = 0.4) => k.slabOf({ x, y, w, d, r }, z, h, P, 4, bisel);
const cil = (x, y, r, z, h, pasos = 24, bisel = 0) => k.cylinder(x, y, r, z, h, P, pasos, bisel);
const MID = { tone: "mid" };
const LO = { tone: "lo" };
const LISO = { tone: "mid", crease: "none" };
const porProf = (pts) => [...pts].sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
const xDe = (i) => G.x0 + i * G.paso;
const yDe = (v) => 54 - (v / G.dialMax) * 24;
const angDe = (v) => G.ang0 + (v / G.dialMax) * G.giro;
const perilla = (x, y, r, z, h) => S(cil(x, y, r, z, h, 28), MID) + L(k.knurl(x, y, r, z, z + h, Math.round(r * 5.5), P, 0.2), LO) + D([en([x, y, z + h])], { size: 0.45, tone: "hi" });

// ---- Piezas que se mueven: las mismas funciones viajan al script de la página ----

// Pesas, cubo y eje que giran con el volante
function dibVolante(k, P, G, giro) {
  const [cx, cy] = G.eje;
  const z = G.ruedaTapa;
  const pesas = [];
  for (let i = 0; i < 6; i++) {
    const a = giro + (i * Math.PI) / 3;
    pesas.push([cx + 25 * Math.cos(a), cy + 25 * Math.sin(a)]);
  }
  const prof = (p) => k.depthOf([p[0], p[1], 0], P);
  pesas.sort((a, b) => prof(a) - prof(b));
  const pesa = ([x, y]) =>
    k.solidSvg(k.cylinder(x, y, 5, z, 3.4, P, 24, 0.4), { tone: "mid" }) +
    k.lineSvg(k.ring(x, y, 2, z + 3.4, P, 14), { tone: "lo" }) + k.dotsSvg([k.iso([x, y, z + 3.4], P)], { size: 0.4 });
  let canto = "";
  const [vx, vy] = k.towardViewer(P);
  for (let i = 0; i < 72; i++) {
    const a = giro + (i * Math.PI) / 36;
    const nx = Math.cos(a), ny = Math.sin(a);
    if (nx * vx + ny * vy < 0.1) continue;
    canto += k.segment([cx + G.radio * nx, cy + G.radio * ny, G.ruedaZ + 2.6], [cx + G.radio * nx, cy + G.radio * ny, z - 2.6], P);
  }
  let radios = "";
  for (let i = 0; i < 6; i++) {
    const a = giro + ((i + 0.5) * Math.PI) / 3;
    radios += k.lineOnTop([cx + 13 * Math.cos(a), cy + 13 * Math.sin(a)], [cx + 34 * Math.cos(a), cy + 34 * Math.sin(a)], z, P);
  }
  const cubo =
    k.solidSvg(k.cylinder(cx, cy, 9, z, 4, P, 32, 0.4), { tone: "mid" }) +
    k.solidSvg(k.cylinder(cx, cy, 5.4, z + 4, 3, P, 24), { tone: "mid" }) +
    k.solidSvg(k.cylinder(cx, cy, 3, z + 7, 25, P, 20), { tone: "mid", crease: "none" });
  const antes = pesas.filter((p) => prof(p) < prof(G.eje));
  const despues = pesas.filter((p) => prof(p) >= prof(G.eje));
  return k.lineSvg(canto, { tone: "lo" }) + k.lineSvg(radios, { tone: "lo" }) + antes.map(pesa).join("") + cubo + despues.map(pesa).join("");
}

// Rectángulo girado sobre un pivote, en planta
function barraGirada(pivote, ang, u0, u1, v0, v1) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [pivote[0] + u * c - v * s, pivote[1] + u * s + v * c]);
}

// Martillo: su ángulo es el choque del día. Debajo, el índice sobre la escala de 0 a 6.5 %
function dibMartillo(k, P, G, ang, barraGirada) {
  const giro = Math.PI - ang;
  const pieza = (u0, u1, v, z, h, bisel) => k.extrude(barraGirada(G.martillo, giro, u0, u1, -v, v), z, h, P, { bevel: bisel });
  return (
    k.solidSvg(pieza(28, 43, 0.7, 0.8, 1, 0), { tone: "hi", crease: "none" }) +
    k.solidSvg(pieza(5.1, G.brazo - 4, 2.2, 16, 4, 0.3), { tone: "mid" }) +
    k.solidSvg(pieza(G.brazo - 5, G.brazo + 5, 6, 11, 14, 0.5), { tone: "hi", crease: "lo" }) +
    k.dotsSvg([k.iso([G.martillo[0] + G.brazo * Math.cos(giro), G.martillo[1] + G.brazo * Math.sin(giro), 25], P)], { size: 0.5 })
  );
}

function dibPalanca(k, P, G, ang, barraGirada) {
  const pieza = k.extrude(barraGirada(G.palanca, -ang, -23.6, 34, -2.5, 2.5), 16, 4, P, { bevel: 0.3 });
  const [x, y] = G.palanca;
  return k.solidSvg(pieza, { tone: "mid" }) + k.solidSvg(k.cylinder(x, y, 3.8, 20, 2.4, P, 24), { tone: "mid" }) + k.dotsSvg([k.iso([x, y, 22.4], P)], { size: 0.45 });
}

function trazoAguja(k, P, G, valor) {
  const a = G.ang0 + (valor / G.dialMax) * G.giro;
  const [x, y] = G.eje;
  return k.lineOnTop([x - Math.sin(a) * 4, y + Math.cos(a) * 4], [x + Math.sin(a) * G.dialPista, y - Math.cos(a) * G.dialPista], G.dialTapa + 0.2, P);
}

// ---- Piezas fijas ----
function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 22))) out.push(S(cil(x, y, 7, -17, 1.6, 28), LO), S(cil(x, y, 5.4, -15.4, 3.4, 28), MID));
  out.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.6), MID), L(k.planOutline(k.insetPlan(BASE, 3.5), 0, P), LO));
  const tornillos = k.corners(BASE, 8.5);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), LO), D(tornillos.map(([x, y]) => en([x, y, 0]))));

  // Placa de rótulo, a la derecha del martillo
  const placa = { x: 100, y: -16, w: 15, d: 38, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.8, P, 4), { tone: "lo", crease: "none" }), L(k.planOutline(k.insetPlan(placa, 1.5), 0.8, P, 4), { tone: "faint" }));
  [[4.5, 25], [7.5, 18], [10.5, 22]].forEach(([dx, w]) => out.push(L(k.lineOnTop([placa.x + dx, placa.y + 32], [placa.x + dx, placa.y + 32 - w], 0.8, P), { tone: "lo", free: true })));
  out.push(D([en([placa.x + 7.5, placa.y + 3.4, 0.8]), en([placa.x + 7.5, placa.y + 34.6, 0.8])], { size: 0.4 }));

  // Escala del martillo: sector con una marca por cada 1 % de choque
  const [mx, my] = G.martillo;
  const enArco = (grados, r) => { const a = Math.PI - (grados * Math.PI) / 180; return [mx + r * Math.cos(a), my + r * Math.sin(a)]; };
  const arco = (r) => Array.from({ length: 27 }, (_, i) => enArco(-2 + (i * 62.5) / 26, r));
  out.push(S(k.extrude([...arco(43), ...arco(28).reverse()], 0, 0.8, P, { convex: false }), { tone: "lo", crease: "none" }));
  for (let m = 0; m <= 13; m++) {
    const g = (m / 2) * G.gradosPorPunto;
    out.push(L(k.lineOnTop(enArco(g, 43), enArco(g, m % 2 ? 41.2 : 39.6), 0.8, P), { tone: m % 2 ? "lo" : "mid" }));
  }
  return out.join("");
}

function posteTrasero() {
  const [x] = G.eje;
  const y = -72;
  const anillos = [22, 40].map((z) => k.sideArc(x, y, 3.2, z, P, 16)).join("");
  return [
    S(losa(x - 10, y - 8, 20, 16, 2, 0, 3), MID), D([[-7, -5], [7, -5], [-7, 5], [7, 5]].map(([a, b]) => en([x + a, y + b, 3])), { size: 0.4 }),
    S(cil(x, y, 5, 3, 4, 28), MID), S(cil(x, y, 3.2, 7, 51), { ...LISO, inner: L(anillos, { tone: "faint" }) }),
  ].join("");
}

function brazoDial() {
  const [x, y] = G.eje;
  const py = -72;
  return [
    S(losa(x - 7, py - 7, 14, 14, 2, 58, 12, 0.5), MID), S(cil(x, py, 3.2, 70, 8), LISO), S(cil(x, py, 4.2, 78, 2.4), MID),
    S(losa(x + 7, py - 1.6, 3, 3.2, 0.6, 62, 4, 0), LISO), perilla(x + 12.4, py, 2.8, 61.5, 5),
    S(losa(x - 3, py + 7, 6, y - G.dialR - py - 5, 1, 63, 4), MID), D([en([x, py + 10, 67])], { size: 0.45 }),
  ].join("");
}

// Freno: bloque, resorte horizontal, zapata curva contra el canto del volante
function freno() {
  const [cx, cy] = G.eje;
  const res = k.coil(-107, -93, [cy, 19], 3.6, 5, "x", P);
  const curva = Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i - 4) * 0.075; return [cx + (G.radio + 0.3) * Math.cos(a), cy + (G.radio + 0.3) * Math.sin(a)]; });
  const y0 = curva[0][1], y1 = curva[8][1];
  return [
    S(losa(-119, cy - 13, 12, 26, 2, 0, 5), MID), D([en([-113, cy - 10, 5]), en([-113, cy + 10, 5])], { size: 0.45 }),
    S(losa(-117, cy - 7, 10, 14, 1.5, 5, 22, 0.5), MID), perilla(-112, cy, 3.6, 27, 4.5),
    S(losa(-94, cy - 5, 7, 10, 1, 0, 14), MID),
    L(k.sideRing([-107, cy, 19], 3.6, "x", P), MID), L(res.back, LO), S(losa(-107, cy - 1.6, 15, 3.2, 1.4, 17.4, 3.2, 0), LISO), L(res.front, MID),
    S(k.extrude([[-93, y0], [-93, y1], ...curva.reverse()], 14, 10, P, { convex: false }), { tone: "hi", crease: "lo" }),
  ].join("");
}

function volanteFijo() {
  const [x, y] = G.eje;
  const canto = k.sideArc(x, y, G.radio, G.ruedaZ + 2.6, P, 56) + k.sideArc(x, y, G.radio, G.ruedaTapa - 2.6, P, 56);
  return [
    S(cil(x, y, 18, 0, 5, 40, 0.5), MID), S(cil(x, y, 11, 5, 9, 32), MID),
    S(cil(x, y, G.radio, G.ruedaZ, 10, 80, 0.8), { ...MID, inner: L(canto, LO) }),
    L(k.ring(x, y, 34, G.ruedaTapa, P, 72) + k.ring(x, y, 13, G.ruedaTapa, P, 40), LO),
  ].join("");
}

function dial() {
  const [x, y] = G.eje;
  const R = G.dialR;
  const T = G.dialTapa;
  const marcas = k.radialTicks(x, y, R - 2.4, 30, 10, T, [1.6, 3.4], P, G.ang0, G.giro);
  const a = angDe(NORMAL);
  const s = Math.sin(a), c = -Math.cos(a);
  const punto = (r, lado) => [x + s * r - c * lado, y + c * r + s * lado];
  return [
    S(cil(x, y, 5, 56, 6, 28), MID),
    S(cil(x, y, R, 62, 8, 72, 0.8), { tone: "hi", crease: "lo", inner: L(k.sideArc(x, y, R, 66, P, 48), { tone: "faint" }) }),
    L(k.knurl(x, y, R, 66, 70, 84, P, 0.3), LO), L(k.ring(x, y, R - 2.4, T, P, 72), LO),
    L(marcas.minor, LO), L(marcas.major, MID),
    ...[0, 1, 2, 3].map((v) => { const b = angDe(v); return k.faceTextSvg(k.topMatrix([x + Math.sin(b) * 13.6, y - Math.cos(b) * 13.6 + 1.2], T, P), String(v), { size: 3.6, tone: "mid", anchor: "middle" }); }),
    // Marca fija de la volatilidad normal: cuña apoyada en el aro
    S(k.extrude([punto(R - 5.6, 0), punto(R - 0.8, 1.7), punto(R - 0.8, -1.7)], T, 1.4, P), { tone: "hi", crease: "none" }),
    L(k.ring(x, y, G.dialPista, T, P, 64), { tone: "faint" }), L(k.ring(x, y, 1.8, T, P, 16), MID),
  ].join("");
}

function soporteMartillo() {
  const [x, y] = G.martillo;
  return S(cil(x, y, 8, 0, 3, 32, 0.4), MID) + S(cil(x, y, 4, 3, 12), { ...LISO, inner: L(k.sideArc(x, y, 4, 9, P, 16), { tone: "faint" }) });
}
const tapaMartillo = () => { const [x, y] = G.martillo; return S(cil(x, y, 5.4, 15, 6, 28), MID) + perilla(x, y, 3.6, 21, 4); };
const soportePalanca = () => { const [x, y] = G.palanca; return S(cil(x, y, 6, 0, 3, 28), MID) + S(cil(x, y, 3.4, 3, 13), LISO); };
const topePalanca = () => S(cil(7, -26.5, 3, 0, 2, 20), LO) + S(cil(7, -26.5, 1.8, 2, 17, 18), MID);

// Consola con dos perillas: empuje del golpe (alfa) e inercia (beta), de 0 a 1
function consola() {
  const caja = { x: 47, y: -79, w: 62, d: 37, r: 3 };
  const out = [S(k.slabOf(caja, 0, 8, P, 5, 0.7), { ...MID, inner: L(k.sideSeam(caja, 3, P, 5), { tone: "faint" }) }), D(k.corners(caja, 3.4).map(([x, y]) => en([x, y, 8])), { size: 0.45 })];
  [[63, ALFA, "α"], [93, BETA, "β"]].forEach(([x, valor, letra]) => {
    const y = -64.5;
    const a = G.ang0 + valor * G.giro;
    const m = k.radialTicks(x, y, 11.6, 10, 5, 8, [1.4, 2.4], P, G.ang0, G.giro);
    out.push(L(k.ring(x, y, 11.6, 8, P, 40), LO), L(m.minor, LO), L(m.major, MID));
    out.push(S(cil(x, y, 7.6, 8, 5.5, 36, 0.4), MID), L(k.knurl(x, y, 7.6, 8, 13.5, 40, P, 0.2), LO));
    out.push(L(k.lineOnTop([x, y], [x + Math.sin(a) * 7.6, y - Math.cos(a) * 7.6], 13.5, P), { tone: "hi" }), D([en([x, y, 13.5])], { tone: "hi" }));
    out.push(k.faceTextSvg(k.topMatrix([x, -46.4], 8, P), `${letra} ${valor.toFixed(3)}`, { size: 4.6, tone: "hi", anchor: "middle" }));
  });
  return out.join("");
}

function prensa(x) {
  const out = [S(losa(x, PAPEL.y - 1.5, 5, PAPEL.d + 3, 1, G.papelZ, 3.2), MID)];
  for (const y of [PAPEL.y + 4, PAPEL.y + PAPEL.d - 4]) out.push(perilla(x + 2.5, y, 2.3, G.papelZ + 3.2, 3.2));
  return out.join("");
}

function registro() {
  const z = G.papelZ;
  const x1 = xDe(N - 1);
  const out = [S(losa(-114, 26.5, 228, 31, 2, 0, 6, 0.6), MID), S(k.slabOf(PAPEL, 6, 1.2, P, 3), { tone: "mid", crease: "faint" })];
  const borde = (x) => k.lineOnTop([x, PAPEL.y], [x, PAPEL.y + PAPEL.d], z, P);
  out.push(L(borde(G.x0) + borde(x1), { tone: "faint" }));
  out.push(L(k.lineOnTop([G.x0, yDe(NORMAL)], [x1, yDe(NORMAL)], z, P), { tone: "mid", dashed: true }));
  out.push(L(k.onTop(SIGMA.map((v, i) => [xDe(i), yDe(v)]), z, P), { tone: "hi" }), prensa(-110));
  // Riel del cursor y regla con un trazo por año
  out.push(S(losa(-114, 59, 228, 4, 1, 0, 5, 0.3), MID), D([-110, 0, 110].map((x) => en([x, 61, 5])), { size: 0.4 }));
  out.push(S(losa(-108, 65, 216, 8.4, 1, 0, 0.7, 0), { tone: "lo", crease: "none" }));
  FECHAS.forEach((f, i) => {
    if (i && f.slice(0, 4) === FECHAS[i - 1].slice(0, 4)) return;
    out.push(L(k.lineOnTop([xDe(i), 65], [xDe(i), 73.4], 0.7, P), MID), k.faceTextSvg(k.topMatrix([xDe(i) + 2, 71.6], 0.7, P), f.slice(0, 4), { size: 4.4, tone: "mid" }));
  });
  return out.join("");
}

// Cursor del papel: se dibuja en x = 0 y se traslada
const hilo = () => S(losa(-0.6, 28, 1.2, 33, 0.3, 8.2, 1.2, 0), { tone: "hi", crease: "none" });
const cursor = () => [
  S(losa(-4, 58, 8, 6, 1.2, 3, 8), MID), S(losa(-0.8, 64, 1.6, 4.5, 0.3, 3, 1.4, 0), { tone: "hi", crease: "none" }), perilla(0, 61, 2.3, 11, 3.4),
].join("");

const texto = (i) => `${FECHAS[i]} · choque ${CHOQUE[i].toFixed(1)}% · volatilidad ${SIGMA[i].toFixed(1)}%`;
const orden = CHOQUE.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
const INICIO = FECHAS.indexOf("2022-05-09");
const PARADAS = [...new Set([INICIO, ...orden.slice(0, 5), SIGMA.indexOf(Math.min(...SIGMA)), SIGMA.indexOf(Math.max(...SIGMA)), N - 1])].sort((a, b) => a - b);
const rad = (v) => (v * G.gradosPorPunto * Math.PI) / 180;

const svg = k.figureSvg({
  width: 640, height: 420,
  label: `Volante de inercia con freno. Un martillo se abre según el choque del día y golpea una palanca que empuja el volante. El dial marca la volatilidad diaria de la bolsa de Lima entre ${FECHAS[0]} y ${FECHAS[N - 1]}.`,
  body: [
    base(), posteTrasero(), freno(), volanteFijo(),
    `<g data-part="volante">${dibVolante(k, P, G, 0.2)}</g>`,
    brazoDial(), dial(),
    `<path data-part="aguja" class="iso-line" data-tone="lit" data-free="start" d="${trazoAguja(k, P, G, SIGMA[INICIO])}" style="stroke-width:1.5"/>`,
    consola(), topePalanca(), soportePalanca(), `<g data-part="palanca">${dibPalanca(k, P, G, 0, barraGirada)}</g>`,
    soporteMartillo(), tapaMartillo(), `<g data-part="martillo">${dibMartillo(k, P, G, rad(CHOQUE[INICIO]), barraGirada)}</g>`,
    registro(),
    `<g data-cursor transform="${k.translateAlong(P, [xDe(INICIO), 0, 0])}">${hilo()}</g>`, prensa(105),
    `<g data-cursor transform="${k.translateAlong(P, [xDe(INICIO), 0, 0])}">${cursor()}</g>`,
  ],
});

const fraccion = (i) => en([xDe(i), 42, G.papelZ])[0] / 640;
const live = `
(() => {
  const vk = { iso, depthOf, towardViewer, cylinder, extrude, ring, segment, lineOnTop, solidSvg, lineSvg, dotsSvg };
  const VP = ${JSON.stringify(P)}, VG = ${JSON.stringify(G)};
  const V_FECHAS = ${JSON.stringify(FECHAS)}, V_CHOQUE = ${JSON.stringify(CHOQUE)}, V_SIGMA = ${JSON.stringify(SIGMA)};
  const V_PARADAS = ${JSON.stringify(PARADAS)}, V_F0 = ${fraccion(0).toFixed(4)}, V_F1 = ${fraccion(N - 1).toFixed(4)};
  const V_ULT = V_FECHAS.length - 1;
  ${[dibVolante, barraGirada, dibMartillo, dibPalanca, trazoAguja].map(String).join("\n  ")}

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const parte = (n) => lienzo.querySelector('[data-part="' + n + '"]');
  const nVolante = parte("volante"), nMartillo = parte("martillo"), nPalanca = parte("palanca"), nAguja = parte("aguja"), nCursores = lienzo.querySelectorAll("[data-cursor]");
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const entre = (serie, p) => { const i = Math.floor(p), j = Math.min(V_ULT, i + 1); return serie[i] + (serie[j] - serie[i]) * (p - i); };
  const textoDe = (i) => V_FECHAS[i] + " · choque " + V_CHOQUE[i].toFixed(1) + "% · volatilidad " + V_SIGMA[i].toFixed(1) + "%";

  let pos = ${INICIO}, meta = pos, giro = 0.2, golpe = -1, armado = false;
  let abre = V_CHOQUE[pos], cuadro = 0, previo = 0, reloj = 0, turno = V_PARADAS.indexOf(pos), recorrido = !quieto.matches, visible = false, espera = 0, dicho = -1;

  function dibujar(conAria) {
    // Golpe: 0.16 s de ida hasta empujar la palanca y 0.7 s de vuelta al ángulo del choque
    const cocido = abre * VG.gradosPorPunto * Math.PI / 180;
    const fondo = -0.075 * Math.min(1, abre / 3);
    let ang = cocido;
    if (golpe >= 0) {
      if (golpe < 0.16) { const u = golpe / 0.16; ang = cocido + (fondo - cocido) * u * u; }
      else { const u = Math.min(1, (golpe - 0.16) / 0.7); ang = fondo + (cocido - fondo) * u * u * (3 - 2 * u); }
    }
    const empuje = ang < 0 ? Math.asin(VG.brazo * Math.sin(-ang) / 30) : 0;
    nVolante.innerHTML = dibVolante(vk, VP, VG, giro);
    nMartillo.innerHTML = dibMartillo(vk, VP, VG, ang, barraGirada);
    nPalanca.innerHTML = dibPalanca(vk, VP, VG, empuje, barraGirada);
    nAguja.setAttribute("d", trazoAguja(vk, VP, VG, entre(V_SIGMA, pos)));
    nCursores.forEach((n) => n.setAttribute("transform", translateAlong(VP, [VG.x0 + pos * VG.paso, 0, 0])));
    const i = Math.round(pos);
    const t = textoDe(i);
    if (lectura.textContent !== t) lectura.textContent = t;
    if (conAria && i !== dicho) {
      dicho = i;
      escenario.setAttribute("aria-valuenow", String(i));
      escenario.setAttribute("aria-valuetext", t);
    }
  }

  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    const calma = quieto.matches;
    if (recorrido) {
      reloj += dt;
      if (reloj > 3.4) { reloj = 0; turno = (turno + 1) % V_PARADAS.length; meta = V_PARADAS[turno]; armado = true; }
    }
    pos = calma ? meta : pos + (meta - pos) * (1 - Math.exp(-dt / 0.24));
    if (Math.abs(meta - pos) < 0.02) pos = meta;
    const choque = entre(V_CHOQUE, pos);
    abre = calma ? choque : abre + (choque - abre) * (1 - Math.exp(-dt / 0.12));
    if (Math.abs(choque - abre) < 0.005) abre = choque;
    if (!calma) {
      giro += entre(V_SIGMA, pos) * 0.7 * dt; // velocidad del volante proporcional a la volatilidad
      if (armado && pos === meta && abre === choque) { armado = false; golpe = 0; }
      if (golpe >= 0) { golpe += dt; if (golpe > 0.86 || pos !== meta) golpe = -1; }
    }
    dibujar(!recorrido);
    cuadro = visible && !(calma && pos === meta) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const moverA = (i) => {
    recorrido = false;
    const nueva = limitar(Math.round(i), 0, V_ULT);
    if (nueva !== meta) { meta = nueva; armado = true; }
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 3600);
    arrancar();
  };

  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; arrancar(); }, { rootMargin: "120px 0px" }).observe(escenario);
  const dePuntero = (ev) => {
    const c = lienzo.getBoundingClientRect();
    moverA(limitar(((ev.clientX - c.left) / c.width - V_F0) / (V_F1 - V_F0), 0, 1) * V_ULT);
  };
  escenario.addEventListener("pointermove", dePuntero);
  escenario.addEventListener("pointerdown", dePuntero);
  escenario.addEventListener("keydown", (ev) => {
    const salto = ev.shiftKey ? 10 : 1;
    const ahora = Math.round(recorrido ? pos : meta);
    const destino = { ArrowRight: ahora + salto, ArrowUp: ahora + salto, ArrowLeft: ahora - salto, ArrowDown: ahora - salto, Home: 0, End: V_ULT }[ev.key];
    if (destino === undefined) return;
    ev.preventDefault();
    moverA(destino);
  });
  dibujar(true);
})();
`;

const [mayor] = orden;
const cuerpo = k.plateHtml({
  fig: "Fig QNT-04",
  title: "Volante con freno",
  hint: "Mueve el cursor · flechas",
  readout: texto(INICIO),
  keys: [
    { mark: "lit", label: "Aguja: volatilidad del día, cuánto se mueve la bolsa (%)" },
    { mark: "raised", label: "Martillo: más abierto, mayor el choque del día" },
    { mark: "edge", label: `Cuña del dial y línea punteada: lo normal, ${NORMAL.toFixed(2)}%` },
  ],
  caption: `Un martillo golpea una palanca y empuja el volante. El volante gira más rápido cuanto mayor es la volatilidad, y un freno con resorte lo calma despacio. La perilla α (${ALFA.toFixed(3)}) es cuánto empuja cada golpe; la β (${BETA.toFixed(3)}), cuánta velocidad conserva de un día a otro. Datos: Índice General de la Bolsa de Lima, ${N} fechas tomadas de la serie diaria, de ${FECHAS[0]} a ${FECHAS[N - 1]}. El mayor choque dibujado es ${CHOQUE[mayor].toFixed(1)}% (${FECHAS[mayor]}). Un golpe no pasa en un día: su efecto tarda ${datos.vida_media.toFixed(1)} días de bolsa en bajar a la mitad. La volatilidad cierra en ${SIGMA[N - 1].toFixed(2)}%, cerca de lo normal.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Volante con freno: las flechas recorren las fechas" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${INICIO}" aria-valuetext="${texto(INICIO)}">${svg}</div>`,
});

guardar("QNT-04", { titulo: "QNT-04 · Volante de inercia de la volatilidad", cuerpo, live });
