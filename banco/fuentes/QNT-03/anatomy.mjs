import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Caja de cambios con la tapa corrida: la corredera cae en calma o en tensión según la probabilidad del modelo.
const { datos } = celda("QNT-03", "tipo_cambio");
const FECHAS = datos.fechas.map((f) => f.slice(0, 7));
const PROB = datos.prob_tension;
const CALMA = datos.estados.find((e) => e.nombre === "Calma");
const TENSION = datos.estados.find((e) => e.nombre === "Tensión");
const N = FECHAS.length;

const BASE = { x: -126, y: -86, w: 252, d: 158, r: 8 };
const PISO = 22; // piso interior de la caja
const MURO = 36; // borde superior de la caja
const ESCALA = 14; // altura del bloque por cada 1 % de volatilidad

// Medidas que comparten el dibujo fijo y el vivo (x: tiempo, y: fondo a frente, z: altura)
const G = {
  x0: -98, paso: 202 / (N - 1), papelZ: 7.2,
  xTension: -36, xCalma: 4, zTension: PISO + ESCALA * TENSION.volatilidad, zCalma: PISO + ESCALA * CALMA.volatilidad,
  pinY: -30, pinLargo: 42, brazoZ: 56, brazoTapa: 62,
  dial: [89, -36], dialTapa: 54, dialPista: 15.6, ang0: (-173 * Math.PI) / 180, giro: (270 * Math.PI) / 180,
  pinon: [28, -44.5],
};

const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [-36, -30, 92], [-112, -70, 50]],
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
const yDe = (p) => 42 - p * 20;
const angDe = (p) => G.ang0 + p * G.giro;
const perilla = (x, y, r, z, h) => S(cil(x, y, r, z, h, 28), MID) + L(k.knurl(x, y, r, z, z + h, Math.round(r * 5.5), P, 0.2), LO) + D([en([x, y, z + h])], { size: 0.45, tone: "hi" });

// ---- Piezas que se mueven: las mismas funciones viajan al script de la página ----

// Altura de la punta del pasador: baja en cada alojamiento y sube para cruzar
function puntaDe(G, x) {
  const t = (x - G.xTension) / (G.xCalma - G.xTension);
  const alto = G.zTension + 2;
  const u = Math.min(1, Math.min(Math.abs(t), Math.abs(1 - t)) / 0.25);
  const piso = t < 0.5 ? G.zTension : G.zCalma;
  return piso + (alto - piso) * u * u * (3 - 2 * u);
}

// Torre de la corredera sobre su riel (va detrás de los bloques)
function dibTorre(k, P, x) {
  const losa = (dx, y, w, d, r, z, h) => k.slabOf({ x: x + dx, y, w, d, r }, z, h, P, 4, 0.4);
  return (
    k.solidSvg(losa(-9, -64, 18, 14, 1.4, 26, 5), { tone: "mid" }) +
    k.dotsSvg([[-7, -52.4], [7, -52.4]].map(([a, b]) => k.iso([x + a, b, 31], P)), { size: 0.45 }) +
    k.solidSvg(losa(-5, -63, 10, 11, 1.2, 31, 25), { lit: true })
  );
}

// Pasador con resorte, brazo y perilla (van encima de los bloques)
function dibPasador(k, P, G, x) {
  const y = G.pinY;
  const z0 = puntaDe(G, x);
  const z1 = z0 + G.pinLargo;
  const cil = (r, z, h, n) => k.cylinder(x, y, r, z, h, P, n);
  const { sinA, cosA } = k.cameraOf(P);
  // Resorte vertical partido en mitad trasera y delantera
  const cara = [[], []];
  let tramo = [], lado = null;
  const ini = Math.atan2(sinA, cosA) + Math.PI;
  const zR = G.brazoTapa + 2;
  for (let i = 0; i <= 80; i++) {
    const a = ini + (i / 80) * 10 * Math.PI;
    const punto = k.iso([x + 3.8 * Math.cos(a), y + 3.8 * Math.sin(a), zR + ((z1 - zR) * i) / 80], P);
    const cerca = Math.cos(a) * cosA + Math.sin(a) * sinA > 0 ? 1 : 0;
    tramo.push(punto);
    if (lado !== null && cerca !== lado) { cara[lado].push(k.pathOf(tramo)); tramo = [punto]; }
    lado = cerca;
  }
  if (tramo.length > 1) cara[lado].push(k.pathOf(tramo));
  const estrias = k.knurl(x, y, 5, z1 + 1.4, z1 + 6.4, 28, P, 0.2);
  return (
    k.solidSvg(cil(2.2, z0, G.brazoZ - z0, 20), { lit: true, crease: "none" }) +
    k.solidSvg(cil(4, G.brazoZ - 3, 3, 24), { tone: "mid", crease: "none" }) +
    k.solidSvg(k.slabOf({ x: x - 5.5, y: -63, w: 11, d: 39.5, r: 2 }, G.brazoZ, G.brazoTapa - G.brazoZ, P, 5, 0.5), { lit: true }) +
    k.dotsSvg([[-3, -60], [3, -60], [-3, -46], [3, -46]].map(([a, b]) => k.iso([x + a, b, G.brazoTapa], P)), { size: 0.45 }) +
    k.solidSvg(cil(4.6, G.brazoTapa, 2, 24), { tone: "mid" }) +
    k.lineSvg(cara[0].join(""), { tone: "lo" }) +
    k.solidSvg(cil(2.2, zR, z1 - zR, 20), { lit: true, crease: "none" }) +
    k.lineSvg(cara[1].join(""), { tone: "hi" }) +
    k.solidSvg(cil(4.4, z1, 1.4, 24), { tone: "mid", crease: "none" }) +
    k.solidSvg(cil(5, z1 + 1.4, 5, 28), { lit: true }) +
    k.lineSvg(estrias, { tone: "mid" }) +
    k.dotsSvg([k.iso([x, y, z1 + 6.4], P)], { size: 0.5, tone: "hi" })
  );
}

// Rueda moleteada que rueda contra la cremallera del riel
function dibPinon(k, P, G, x) {
  const [cx, cy] = G.pinon;
  const r = 7.4;
  const giro = x / r;
  const [vx, vy] = k.towardViewer(P);
  let estrias = "";
  for (let i = 0; i < 26; i++) {
    const a = giro + (i * Math.PI) / 13;
    const nx = Math.cos(a), ny = Math.sin(a);
    if (nx * vx + ny * vy > 0.12) estrias += k.segment([cx + r * nx, cy + r * ny, 22.2], [cx + r * nx, cy + r * ny, 33.8], P);
  }
  return (
    k.solidSvg(k.cylinder(cx, cy, r, 22, 12, P, 36), { tone: "mid" }) + k.lineSvg(estrias, { tone: "lo" }) +
    k.solidSvg(k.cylinder(cx, cy, 3, 34, 3, P, 24), { tone: "mid" }) +
    k.lineSvg(k.lineOnTop([cx + 3 * Math.cos(giro), cy + 3 * Math.sin(giro)], [cx + r * Math.cos(giro), cy + r * Math.sin(giro)], 34, P), { tone: "hi" }) +
    k.dotsSvg([k.iso([cx, cy, 37], P)], { size: 0.45 })
  );
}

function trazoAguja(k, P, G, p) {
  const a = G.ang0 + p * G.giro;
  const [x, y] = G.dial;
  return k.lineOnTop([x - Math.sin(a) * 4, y + Math.cos(a) * 4], [x + Math.sin(a) * G.dialPista, y - Math.cos(a) * G.dialPista], G.dialTapa + 0.2, P);
}

// ---- Piezas fijas ----
function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 22))) out.push(S(cil(x, y, 7, -17, 1.6, 28), LO), S(cil(x, y, 5.4, -15.4, 3.4, 28), MID));
  out.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.6), MID), L(k.planOutline(k.insetPlan(BASE, 3.5), 0, P), LO));
  const tornillos = k.corners(BASE, 8.5);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), LO), D(tornillos.map(([x, y]) => en([x, y, 0]))));
  const placa = { x: 66, y: -3, w: 46, d: 14, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.8, P, 4), { tone: "lo", crease: "none" }), L(k.planOutline(k.insetPlan(placa, 1.5), 0.8, P, 4), { tone: "faint" }));
  [[32, 4], [24, 7], [28, 10]].forEach(([w, dy]) => out.push(L(k.lineOnTop([placa.x + 7, placa.y + dy], [placa.x + 7 + w, placa.y + dy], 0.8, P), { tone: "lo", free: true })));
  out.push(D([en([placa.x + 3.6, placa.y + 7, 0.8]), en([placa.x + 42.4, placa.y + 7, 0.8])], { size: 0.4 }));
  return out.join("");
}

// Caja: cuerpo, parte cerrada a la izquierda con las dos hojas de la tapa encima, y muros de la abertura
function cajaFondo() {
  const out = [
    S(losa(-112, -72, 156, 68, 1, 0, PISO, 0), MID),
    S(losa(-112, -72, 156, 6, 1, PISO, MURO - PISO), MID), D([-100, -50, 0, 36].map((x) => en([x, -69, MURO])), { size: 0.45 }),
    S(losa(-112, -66, 50, 62, 1, PISO, MURO - PISO, 0), MID),
  ];
  // Riel con cremallera
  out.push(S(losa(-61, -62, 98, 10, 0.8, PISO, 4, 0.3), MID));
  out.push(L(k.sideTicks(-60, 36, 3, 99, -52, 26, [4, 4], P).minor, LO), D([-57, 33].map((x) => en([x, -59, 26])), { size: 0.45 }));
  return out.join("");
}

function bloque(x, estado, nombre) {
  const h = ESCALA * estado.volatilidad;
  const z = PISO + h;
  const plan = { x: x - 13, y: -43, w: 26, d: 26, r: 1.6 };
  return [
    S(losa(x - 14.5, -44.5, 29, 29, 1.6, PISO, 1.6, 0), LO),
    S(k.slabOf(plan, PISO + 1.6, h - 1.6, P, 4, 0.6), { tone: "hi", crease: "lo", inner: L(k.sideSeam(plan, PISO + 4.4, P, 4), { tone: "faint" }) }),
    L(k.ring(x, G.pinY, 5.2, z, P, 28), LO), L(k.ring(x, G.pinY, 3.2, z, P, 24), MID),
    D([[-10.5, -40.5], [10.5, -40.5]].map(([a, b]) => en([x + a, b, z])), { size: 0.45 }),
    k.faceTextSvg(k.topMatrix([x, -19.2], z, P), nombre, { size: 5, tone: "hi", anchor: "middle" }),
  ].join("");
}

function cajaFrente() {
  const marco = { x: -56, y: 2, w: 88, d: 1.6, r: 0.3 };
  const cara = marco.y + marco.d;
  const vidrio = k.pathOf([[-51, 12], [27, 12], [27, 25], [-51, 25]].map(([x, z]) => en([x, cara, z])), true);
  const out = [
    S(losa(38, -66, 6, 62, 1, PISO, MURO - PISO), MID), D([-54, -35, -16].map((y) => en([41, y, MURO])), { size: 0.45 }),
    S(losa(-112, -4, 156, 6, 1, 0, MURO), MID), D([-52, -20, 12, 36].map((x) => en([x, -1, MURO])), { size: 0.45 }),
    // Ventanilla de vidrio oscuro: desde fuera no se ve la palanca
    S(k.slabOf(marco, 7.5, 22, P, 2), MID), `<path d="${vidrio}" style="fill:var(--anatomy-shade-0)"/>`, L(vidrio, LO),
    D([[-53.5, 9.7], [29.5, 9.7], [-53.5, 27.2], [29.5, 27.2]].map(([x, z]) => en([x, cara, z])), { size: 0.45 }),
  ];
  // Las dos hojas de la tapa, corridas sobre la parte cerrada
  out.push(S(losa(-112, -71, 50, 72, 1.4, MURO, 3, 0.5), MID), S(losa(-111, -69, 50, 68, 1.4, MURO + 3, 3, 0.5), MID));
  out.push(L(k.planOutline({ x: -105, y: -61, w: 38, d: 52, r: 2 }, MURO + 6, P, 5), LO), D(k.corners({ x: -111, y: -69, w: 50, d: 68 }, 3.4).map(([x, y]) => en([x, y, MURO + 6])), { size: 0.45 }));
  // Tirador de la tapa
  for (const y of [-48, -22]) out.push(S(cil(-76, y, 2, MURO + 6, 5, 18), LISO));
  out.push(S(losa(-78.4, -52, 4.8, 34, 2, MURO + 11, 3.4), MID));
  return out.join("");
}

function medidor() {
  const [x, y] = G.dial;
  const T = G.dialTapa;
  const R = 22;
  const ped = { x: 62, y: -64, w: 54, d: 54, r: 3 };
  const marcas = k.radialTicks(x, y, R - 2.2, 20, 5, T, [1.6, 3.2], P, G.ang0, G.giro);
  const a = angDe(0.5);
  const s = Math.sin(a), c = -Math.cos(a);
  const punto = (r, lado) => [x + s * r - c * lado, y + c * r + s * lado];
  const anillos = [26, 34].map((z) => k.sideArc(x, y, 4.2, z, P, 18)).join("");
  return [
    // Eje de arrastre entre la caja y el medidor
    S(losa(44, -43, 2.4, 14, 1, 3, 12, 0.3), MID), S(losa(46.4, -38.4, 15.6, 4.8, 1.6, 6.6, 4.8, 0.3), MID), S(losa(52, -40.4, 5, 8.8, 1.4, 4.6, 8.8, 0.3), MID),
    S(k.slabOf(ped, 0, 7, P, 5, 0.6), MID), S(k.slabOf(k.insetPlan(ped, 1.6), 7, 5, P, 5, 0.6), MID),
    L(k.planOutline(k.insetPlan(ped, 4.4), 12, P, 5), { tone: "faint" }), D(k.corners(ped, 7).map(([px, py]) => en([px, py, 12])), { size: 0.5 }),
    S(cil(x, y, 10, 12, 3, 36, 0.4), MID), S(cil(x, y, 6.4, 15, 5, 28), MID),
    S(cil(x, y, 4.2, 20, 21, 24), { ...LISO, inner: L(anillos, { tone: "faint" }) }), S(cil(x, y, 7, 41, 5, 28), MID),
    S(cil(x, y, R, 46, 8, 72, 0.8), { tone: "hi", crease: "lo", inner: L(k.sideArc(x, y, R, 50, P, 48), { tone: "faint" }) }),
    L(k.knurl(x, y, R, 50, 54, 78, P, 0.3), LO), L(k.ring(x, y, R - 2.2, T, P, 72), LO),
    L(marcas.minor, LO), L(marcas.major, MID), L(k.ring(x, y, G.dialPista, T, P, 60), { tone: "faint" }),
    ...[0, 50, 100].map((v) => { const b = angDe(v / 100); return k.faceTextSvg(k.topMatrix([x + Math.sin(b) * 11, y - Math.cos(b) * 11 + 1.2], T, P), String(v), { size: 3.6, tone: "mid", anchor: "middle" }); }),
    // Cuña en 50 %: de ahí para arriba la corredera cambia a tensión
    S(k.extrude([punto(R - 5.4, 0), punto(R - 0.8, 1.7), punto(R - 0.8, -1.7)], T, 1.4, P), { tone: "hi", crease: "none" }),
    L(k.ring(x, y, 1.8, T, P, 16), MID),
  ].join("");
}

function registro() {
  const z = G.papelZ;
  const x1 = xDe(N - 1);
  // Mesa y papel: el papel sale por la boca unida al frente de la caja
  const out = [
    S(losa(-103, 17.5, 217, 29, 1.6, 0, 6, 0.6), MID),
    S(k.slabOf({ x: -103, y: 20, w: 215, d: 24, r: 0.3 }, 6, 1.2, P, 3), { tone: "mid", crease: "faint" }),
  ];
  const borde = (x) => k.lineOnTop([x, 20], [x, 44], z, P);
  out.push(L(borde(G.x0) + borde(x1), { tone: "faint" }), L(k.lineOnTop([G.x0, yDe(0.5)], [x1, yDe(0.5)], z, P), { tone: "mid", dashed: true }));
  out.push(L(k.onTop(PROB.map((p, i) => [xDe(i), yDe(p)]), z, P), { tone: "hi" }));
  out.push(S(losa(-116, 2, 14, 45, 1.6, 0, 17, 0.6), MID), D([[-112, 6], [-106, 6], [-112, 43], [-106, 43]].map(([x, y]) => en([x, y, 17])), { size: 0.45 }));
  // Riel del cursor y regla con un trazo por año
  out.push(S(losa(-114, 49, 228, 4, 1, 0, 5, 0.3), MID), D([-110, 0, 110].map((x) => en([x, 51, 5])), { size: 0.4 }));
  out.push(S(losa(-106, 55.5, 220, 8.4, 1, 0, 0.7, 0), { tone: "lo", crease: "none" }));
  FECHAS.forEach((f, i) => {
    if (!f.endsWith("-01")) return;
    const par = Number(f.slice(0, 4)) % 2 === 0;
    out.push(L(k.lineOnTop([xDe(i), 55.5], [xDe(i), par ? 63.9 : 58.5], 0.7, P), { tone: par ? "mid" : "lo" }));
    if (par && i + 8 < N) out.push(k.faceTextSvg(k.topMatrix([xDe(i) + 2, 62.2], 0.7, P), f.slice(0, 4), { size: 4.4, tone: "mid" }));
  });
  return out.join("");
}

// Prensa del extremo derecho: más cerca del ojo que el hilo del cursor
const prensa = () => S(losa(107, 18.5, 5, 27, 1, G.papelZ, 3.2), MID) + perilla(109.5, 24, 2.3, G.papelZ + 3.2, 3.2) + perilla(109.5, 40, 2.3, G.papelZ + 3.2, 3.2);

// Cursor del papel: se dibuja en x = 0 y se traslada
const hilo = () => S(losa(-0.6, 19, 1.2, 32, 0.3, 8.2, 1.2, 0), { tone: "hi", crease: "none" });
const cursor = () => [
  S(losa(-4, 48, 8, 6, 1.2, 3, 8), MID), S(losa(-0.8, 54, 1.6, 4.5, 0.3, 3, 1.4, 0), { tone: "hi", crease: "none" }), perilla(0, 51, 2.3, 11, 3.4),
].join("");

const enTension = (i) => PROB[i] > 0.5;
const texto = (i) => `${FECHAS[i]} · tensión ${(PROB[i] * 100).toFixed(1)}% · caja en ${enTension(i) ? "tensión" : "calma"}`;
const INICIO = FECHAS.indexOf("2021-08");
const CRUCES = PROB.map((_, i) => i).filter((i) => i && enTension(i) !== enTension(i - 1));
const tramos = [0, ...CRUCES, N];
const PARADAS = [...new Set([...CRUCES, ...tramos.slice(1).map((b, j) => Math.round((tramos[j] + b - 1) / 2)), INICIO, N - 1])].sort((a, b) => a - b);
const X_INI = enTension(INICIO) ? G.xTension : G.xCalma;

const svg = k.figureSvg({
  width: 640, height: 420,
  label: `Caja de cambios con la tapa corrida. Adentro, una corredera con pasador descansa sobre el bloque bajo de calma o sobre el bloque alto de tensión. Un dial y una tira de papel muestran la probabilidad de tensión del tipo de cambio entre ${FECHAS[0]} y ${FECHAS[N - 1]}.`,
  body: [
    base(), cajaFondo(),
    `<g data-part="torre">${dibTorre(k, P, X_INI)}</g>`,
    bloque(G.xTension, TENSION, "tensión"), bloque(G.xCalma, CALMA, "calma"),
    `<g data-part="pinon">${dibPinon(k, P, G, X_INI)}</g>`,
    cajaFrente(),
    `<g data-part="pasador">${dibPasador(k, P, G, X_INI)}</g>`,
    medidor(), `<path data-part="aguja" class="iso-line" data-tone="hi" data-free="start" d="${trazoAguja(k, P, G, PROB[INICIO])}" style="stroke-width:1.2"/>`,
    registro(),
    `<g data-cursor transform="${k.translateAlong(P, [xDe(INICIO), 0, 0])}">${hilo()}</g>`, prensa(),
    `<g data-cursor transform="${k.translateAlong(P, [xDe(INICIO), 0, 0])}">${cursor()}</g>`,
  ],
});

const fraccion = (i) => en([xDe(i), 32, G.papelZ])[0] / 640;
const live = `
(() => {
  const ck = { iso, towardViewer, cameraOf, pathOf, cylinder, extrude, slabOf, ring, knurl, segment, lineOnTop, solidSvg, lineSvg, dotsSvg };
  const CP = ${JSON.stringify(P)}, CG = ${JSON.stringify(G)};
  const C_FECHAS = ${JSON.stringify(FECHAS)}, C_PROB = ${JSON.stringify(PROB)}, C_PARADAS = ${JSON.stringify(PARADAS)};
  const C_F0 = ${fraccion(0).toFixed(4)}, C_F1 = ${fraccion(N - 1).toFixed(4)}, C_ULT = C_FECHAS.length - 1;
  ${[puntaDe, dibTorre, dibPasador, dibPinon, trazoAguja].map(String).join("\n  ")}

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const parte = (n) => lienzo.querySelector('[data-part="' + n + '"]');
  const nTorre = parte("torre"), nPasador = parte("pasador"), nPinon = parte("pinon"), nAguja = parte("aguja"), nCursores = lienzo.querySelectorAll("[data-cursor]");
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const probEn = (p) => { const i = Math.floor(p), j = Math.min(C_ULT, i + 1); return C_PROB[i] + (C_PROB[j] - C_PROB[i]) * (p - i); };
  const textoDe = (i) => C_FECHAS[i] + " · tensión " + (C_PROB[i] * 100).toFixed(1) + "% · caja en " + (C_PROB[i] > 0.5 ? "tensión" : "calma");
  const casaDe = (i) => C_PROB[i] > 0.5 ? CG.xTension : CG.xCalma;

  let pos = ${INICIO}, meta = pos, corredera = casaDe(pos), dibujada = null;
  let cuadro = 0, previo = 0, reloj = 0, turno = C_PARADAS.indexOf(pos), recorrido = !quieto.matches, visible = false, espera = 0, dicho = -1;

  function dibujar(conAria) {
    if (corredera !== dibujada) {
      dibujada = corredera;
      nTorre.innerHTML = dibTorre(ck, CP, corredera);
      nPasador.innerHTML = dibPasador(ck, CP, CG, corredera);
      nPinon.innerHTML = dibPinon(ck, CP, CG, corredera);
    }
    nAguja.setAttribute("d", trazoAguja(ck, CP, CG, probEn(pos)));
    nCursores.forEach((n) => n.setAttribute("transform", translateAlong(CP, [CG.x0 + pos * CG.paso, 0, 0])));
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
      if (reloj > 2.8) { reloj = 0; turno = (turno + 1) % C_PARADAS.length; meta = C_PARADAS[turno]; }
    }
    pos = calma ? meta : pos + (meta - pos) * (1 - Math.exp(-dt / 0.24));
    if (Math.abs(meta - pos) < 0.02) pos = meta;
    // La corredera cambia de alojamiento cuando la probabilidad cruza 50 %
    const casa = casaDe(Math.round(pos));
    corredera = calma ? casa : corredera + (casa - corredera) * (1 - Math.exp(-dt / 0.2));
    if (Math.abs(casa - corredera) < 0.05) corredera = casa;
    dibujar(!recorrido);
    cuadro = visible && (recorrido || pos !== meta || corredera !== casa) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const moverA = (i) => {
    recorrido = false;
    meta = limitar(Math.round(i), 0, C_ULT);
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 3600);
    arrancar();
  };

  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; arrancar(); }, { rootMargin: "120px 0px" }).observe(escenario);
  const dePuntero = (ev) => {
    const c = lienzo.getBoundingClientRect();
    moverA(limitar(((ev.clientX - c.left) / c.width - C_F0) / (C_F1 - C_F0), 0, 1) * C_ULT);
  };
  escenario.addEventListener("pointermove", dePuntero);
  escenario.addEventListener("pointerdown", dePuntero);
  escenario.addEventListener("keydown", (ev) => {
    const salto = ev.shiftKey ? 12 : 1;
    const ahora = Math.round(recorrido ? pos : meta);
    const destino = { ArrowRight: ahora + salto, ArrowUp: ahora + salto, ArrowLeft: ahora - salto, ArrowDown: ahora - salto, Home: 0, End: C_ULT }[ev.key];
    if (destino === undefined) return;
    ev.preventDefault();
    moverA(destino);
  });
  dibujar(true);
})();
`;

const veces = (TENSION.volatilidad / CALMA.volatilidad).toFixed(1);
const cuerpo = k.plateHtml({
  fig: "Fig QNT-03",
  title: "Caja de cambios oculta",
  hint: "Mueve el cursor · flechas",
  readout: texto(INICIO),
  keys: [
    { mark: "lit", label: "Corredera con pasador: el estado más probable del mes" },
    { mark: "raised", label: `Bloques: altura según la volatilidad, calma ${CALMA.volatilidad.toFixed(2)}% y tensión ${TENSION.volatilidad.toFixed(2)}%` },
    { mark: "edge", label: "Papel y dial: probabilidad de tensión, con la marca en 50%" },
  ],
  caption: `El tipo de cambio alterna entre dos estados, calma y tensión, que nadie ve: se deducen de cuánto tiembla la serie. Aquí la tapa está corrida para mirar adentro. Cuando la probabilidad de tensión pasa de 50%, la corredera cruza y el pasador sube al bloque alto. Datos: tipo de cambio bancario promedio, ${N} meses, de ${FECHAS[0]} a ${FECHAS[N - 1]}. En tensión la serie se mueve ${veces} veces lo que en calma, y esa etapa dura en promedio ${TENSION.duracion_media.toFixed(1)} meses. La corredera cambió de lugar ${CRUCES.length} veces. Cierra en tensión, con ${(PROB[N - 1] * 100).toFixed(1)}% de probabilidad.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Caja de cambios: las flechas recorren los meses" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${INICIO}" aria-valuetext="${texto(INICIO)}">${svg}</div>`,
});

guardar("QNT-03", { titulo: "QNT-03 · Caja de cambios de regímenes ocultos", cuerpo, live });
