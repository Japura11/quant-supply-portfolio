// Fig 1 · Banco de diagnóstico. Construido con el kit de Anatomy (MIT, github.com/wheresryan22/anatomy).
//
// La idea hecha objeto: la serie es una tira de papel de un registrador; un cabezal lector
// la recorre; cuatro relojes comparadores miden su firma (A: CV, B: p-valor ADF, C: curtosis,
// D: fuerza estacional); una placa de Syntetos-Boylan con un pasador marca el tipo de demanda;
// y un selector rotativo apunta al modelo que ganó el backtest.
//
// Uso:  node build.mjs            → banco_diagnostico.html (oscuro)
//       node build.mjs --light    → banco_diagnostico-light.html
// La app reemplaza el marcador DIAGNOSTICO_JSON por los números reales del diagnóstico.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "./kit/iso-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const kitScript = () => readFileSync(join(HERE, "kit", "iso-kit.mjs"), "utf8").replace(/^export /gm, "");

const WIDTH = 640;
const HEIGHT = 420;

const PLATE = { x: -150, y: -70, w: 300, d: 140, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

// Tira de papel del registrador (frente) y rieles del cabezal
const PAPER = { x: -140, y: 18, w: 196, d: 42, r: 1.5 };
const PAPER_TOP = 0.8;
const RAILS_Y = [PAPER.y - 7, PAPER.y + PAPER.d + 2];
const RAIL_FROM = PAPER.x - 2, RAIL_TO = PAPER.x + PAPER.w + 2;
const BRIDGE_Z = 16;

// Relojes comparadores (fondo)
const DIALS = [
  { letra: "A", x: -118, y: -38, min: 0, max: 1.5, marcas: [0.5, 1.0] },     // CV
  { letra: "B", x: -66, y: -38, min: 0, max: 1, marcas: [0.05] },            // p-valor ADF
  { letra: "C", x: -14, y: -38, min: 0, max: 15, marcas: [3, 5] },           // curtosis
  { letra: "D", x: 38, y: -38, min: 0, max: 1, marcas: [0.3, 0.6] },         // fuerza estacional
];
const DIAL_R = 17;
const DIAL_Z = 20;
const DIAL_H = 7;
const DIAL_TOP = DIAL_Z + DIAL_H;
const SWEEP_FROM = -0.75 * Math.PI, SWEEP = 1.5 * Math.PI;

// Placa Syntetos-Boylan (fondo derecha): ADI 1→4 en x, CV² 0→1.5 en y
const SB = { x: 82, y: -60, w: 52, d: 52, r: 2 };
const SB_TOP = 5;
const SB_RANGO = { adi: [1, 4], cv2: [0, 1.5] };
const SB_CORTES = { adi: 1.32, cv2: 0.49 };

// Selector rotativo del modelo (frente derecha)
const KNOB = [108, 38];
const KNOB_R = 15;
const KNOB_Z = 4;
const KNOB_H = 9;
const MODELOS = ["Naive", "Seasonal naive", "ETS", "ARIMA", "Croston SBA"];
const KNOB_ANGULOS = MODELOS.map((_, i) => (-60 + 30 * i) * Math.PI / 180);

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), ...DIALS.map((d) => [d.x, d.y + DIAL_R, DIAL_TOP + 2]), [KNOB[0], KNOB[1], KNOB_Z + KNOB_H]],
  WIDTH, HEIGHT, { pad: 26, azimuth: 40 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (items, xy) => [...items].sort((a, b) => k.depthOf([...xy(a), 0], P) - k.depthOf([...xy(b), 0], P));

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 22), (p) => p)) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // regla grabada junto al papel: marca el eje del tiempo
  const strip = { x: PAPER.x, y: PAPER.y + PAPER.d + 6, w: PAPER.w, d: 5, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.5, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 3, strip.x + strip.w - 3, 4, 5, strip.y + 0.6, 0.5, [1.6, 3], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  // placa de identificación del banco: tres renglones grabados y cuatro tornillos
  const placa = { x: -138, y: -62, w: 34, d: 14, r: 1.2 };
  out.push(S(k.slabOf(placa, 0, 0.8, P, 3, 0.3), { tone: "mid" }));
  for (const [i, largo] of [[0, 24], [1, 18], [2, 21]]) out.push(L(k.lineOnTop([placa.x + 5, placa.y + 4 + i * 3], [placa.x + 5 + largo, placa.y + 4 + i * 3], 0.8, P), { tone: "lo", free: "both" }));
  out.push(D(k.corners(placa, 1.8).map(([x, y]) => at([x, y, 0.8])), { size: 0.4 }));
  return out.join("");
}

function dial(d) {
  const out = [];
  const { x, y } = d;
  // pie y poste
  out.push(S(k.cylinder(x, y, 7, 0, 3, P, 28), { tone: "mid" }));
  out.push(D([at([x - 5, y, 3]), at([x + 5, y, 3])], { size: 0.4 }));
  out.push(S(k.cylinder(x, y, 3, 3, DIAL_Z - 3, P, 20), { tone: "mid", crease: "none" }));
  out.push(L(k.sideArc(x, y, 3, 10, P, 12), { tone: "faint" }));
  // caja del reloj, bisel moleteado y escala
  out.push(S(k.cylinder(x, y, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.8), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, DIAL_R, DIAL_TOP - 3, DIAL_TOP, 72, P, 0.3), { tone: "lo" }));
  out.push(L(k.ring(x, y, DIAL_R - 2, DIAL_TOP, P, 64), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, DIAL_R - 2.6, 30, 5, DIAL_TOP, [1.1, 2.4], P, SWEEP_FROM, SWEEP);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  // umbrales de la spec v5 marcados como ticks largos
  for (const marca of d.marcas) {
    const a = SWEEP_FROM + ((marca - d.min) / (d.max - d.min)) * SWEEP;
    out.push(L(k.lineOnTop([x + Math.sin(a) * (DIAL_R - 7), y - Math.cos(a) * (DIAL_R - 7)], [x + Math.sin(a) * (DIAL_R - 2.6), y - Math.cos(a) * (DIAL_R - 2.6)], DIAL_TOP, P), { tone: "hi" }));
  }
  out.push(L(k.ring(x, y, 1.5, DIAL_TOP, P, 16), { tone: "mid" }));
  out.push(k.faceTextSvg(k.topMatrix([x, y + 8], DIAL_TOP, P, "x"), d.letra, { size: 3.2, tone: "lo", anchor: "middle" }));
  // tapón superior del vástago
  out.push(S(k.slabOf({ x: x - 2.4, y: y - DIAL_R - 4, w: 4.8, d: 4.4, r: 1.2 }, DIAL_Z + 1.5, 4, P, 3), { tone: "mid" }));
  return out.join("");
}

const needleD = (d, value) => {
  const share = Math.min(1, Math.max(0, (value - d.min) / (d.max - d.min)));
  const a = SWEEP_FROM + share * SWEEP;
  return k.lineOnTop([d.x - Math.sin(a) * 3, d.y + Math.cos(a) * 3], [d.x + Math.sin(a) * (DIAL_R - 4), d.y - Math.cos(a) * (DIAL_R - 4)], DIAL_TOP + 0.2, P);
};

function sbPlate() {
  const out = [];
  out.push(S(k.slabOf(SB, 0, SB_TOP, P, 4, 0.6), { tone: "mid" }));
  const inner = k.insetPlan(SB, 4);
  out.push(L(k.planOutline(inner, SB_TOP, P, 3), { tone: "lo" }));
  const xAdi = inner.x + ((SB_CORTES.adi - SB_RANGO.adi[0]) / (SB_RANGO.adi[1] - SB_RANGO.adi[0])) * inner.w;
  const yCv2 = inner.y + inner.d - ((SB_CORTES.cv2 - SB_RANGO.cv2[0]) / (SB_RANGO.cv2[1] - SB_RANGO.cv2[0])) * inner.d;
  out.push(L(k.lineOnTop([xAdi, inner.y], [xAdi, inner.y + inner.d], SB_TOP, P), { tone: "mid" }));
  out.push(L(k.lineOnTop([inner.x, yCv2], [inner.x + inner.w, yCv2], SB_TOP, P), { tone: "mid" }));
  out.push(D(k.corners(SB, 2).map(([x, y]) => at([x, y, SB_TOP])), { size: 0.45 }));
  // ticks de borde: escalas ADI y CV²
  const tx = k.topTicks(inner.x, inner.x + inner.w, inner.w / 12, 4, inner.y + inner.d, SB_TOP, [1.2, 2.4], P);
  out.push(L(tx.minor, { tone: "faint" }), L(tx.major, { tone: "lo" }));
  return out.join("");
}

const sbPin = (adi, cv2) => {
  const inner = k.insetPlan(SB, 9);
  const sx = Math.min(1, Math.max(0, (adi - SB_RANGO.adi[0]) / (SB_RANGO.adi[1] - SB_RANGO.adi[0])));
  const sy = Math.min(1, Math.max(0, (cv2 - SB_RANGO.cv2[0]) / (SB_RANGO.cv2[1] - SB_RANGO.cv2[0])));
  return [inner.x + sx * inner.w, inner.y + inner.d - sy * inner.d];
};

function pin() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: -3, y: -3, w: 6, d: 6, r: 3 }, SB_TOP, 0.1, P)}" style="filter:blur(2px)"/>`];
  out.push(S(k.cylinder(0, 0, 2.6, SB_TOP, 1.2, P, 20), { tone: "mid" }));
  out.push(S(k.cylinder(0, 0, 1.3, SB_TOP + 1.2, 7, P, 16), { tone: "hi", crease: "none", lit: true }));
  out.push(S(k.cylinder(0, 0, 2.2, SB_TOP + 8.2, 2, P, 20), { tone: "hi", lit: true }));
  return out.join("");
}

function rails() {
  const out = [];
  for (const y of RAILS_Y) {
    out.push(S(k.slabOf({ x: RAIL_FROM, y, w: RAIL_TO - RAIL_FROM, d: 4, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" }));
    out.push(D([RAIL_FROM + 5, RAIL_TO - 5].map((x) => at([x, y + 2, 3])), { size: 0.4 }));
  }
  for (const x of [RAIL_FROM - 5, RAIL_TO]) {
    out.push(S(k.slabOf({ x, y: RAILS_Y[0] - 2, w: 5, d: RAILS_Y[1] - RAILS_Y[0] + 8, r: 1.2 }, 0, 6, P, 3, 0.5), { tone: "mid" }));
    out.push(D([at([x + 2.5, RAILS_Y[0] + 1, 6]), at([x + 2.5, RAILS_Y[1] + 3, 6])], { size: 0.45 }));
  }
  return out.join("");
}

function paper() {
  const out = [S(k.slabOf(PAPER, 0, PAPER_TOP, P, 3), { tone: "hi", crease: "none", flat: true })];
  // cuadrícula del papel: renglones finos de borde a borde
  for (let i = 1; i < 6; i++) {
    const y = PAPER.y + (PAPER.d * i) / 6;
    out.push(L(k.lineOnTop([PAPER.x + 1, y], [PAPER.x + PAPER.w - 1, y], PAPER_TOP, P), { tone: "faint" }));
  }
  for (let i = 1; i < 12; i++) {
    const x = PAPER.x + (PAPER.w * i) / 12;
    out.push(L(k.lineOnTop([x, PAPER.y + 1], [x, PAPER.y + PAPER.d - 1], PAPER_TOP, P), { tone: "faint" }));
  }
  return out.join("");
}

function carriage() {
  // gantry que cruza el papel: dos patines sobre los rieles y un puente
  const out = [];
  for (const y of RAILS_Y) {
    out.push(S(k.slabOf({ x: -6, y: y - 1.5, w: 12, d: 7, r: 1.5 }, 3, 5, P, 3, 0.5), { tone: "mid" }));
    out.push(D([at([-3.5, y + 2, 8]), at([3.5, y + 2, 8])], { size: 0.4, tone: "lo" }));
  }
  for (const y of RAILS_Y) out.push(S(k.cylinder(0, y + 2, 2.2, 8, BRIDGE_Z - 8, P, 16), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf({ x: -4, y: RAILS_Y[0] - 1, w: 8, d: RAILS_Y[1] - RAILS_Y[0] + 6, r: 1.5 }, BRIDGE_Z, 4, P, 3, 0.5), { tone: "mid" }));
  out.push(L(k.lineOnTop([0, RAILS_Y[0] + 1], [0, RAILS_Y[1] + 3], BRIDGE_Z + 4, P), { tone: "faint" }));
  return out.join("");
}

function stylus() {
  const out = [];
  out.push(S(k.slabOf({ x: -4.5, y: -4.5, w: 9, d: 9, r: 1.5 }, BRIDGE_Z - 2, 8, P, 3, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(0, 0, 1, PAPER_TOP, BRIDGE_Z - 2 - PAPER_TOP, P, 14), { tone: "hi", crease: "none", lit: true }));
  out.push(S(k.cylinder(0, 0, 2, PAPER_TOP, 1.4, P, 16), { tone: "hi", lit: true }));
  return out.join("");
}

function knob() {
  const out = [];
  const [x, y] = KNOB;
  out.push(S(k.cylinder(x, y, KNOB_R + 5, 0, KNOB_Z, P, 48, 0.6), { tone: "mid" }));
  const posiciones = KNOB_ANGULOS.map((a) => k.lineOnTop([x + Math.sin(a) * (KNOB_R + 1), y - Math.cos(a) * (KNOB_R + 1)], [x + Math.sin(a) * (KNOB_R + 4), y - Math.cos(a) * (KNOB_R + 4)], KNOB_Z, P));
  out.push(L(posiciones.join(""), { tone: "hi" }));
  out.push(D(KNOB_ANGULOS.map((a) => at([x + Math.sin(a) * (KNOB_R + 4.6), y - Math.cos(a) * (KNOB_R + 4.6), KNOB_Z])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, KNOB_R, KNOB_Z, KNOB_H, P, 64, 0.8), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, KNOB_R, KNOB_Z + 1, KNOB_Z + KNOB_H - 1.5, 60, P, 0.3), { tone: "lo" }));
  out.push(L(k.ring(x, y, KNOB_R - 3, KNOB_Z + KNOB_H, P, 48), { tone: "faint" }));
  return out.join("");
}

const pointerD = (indice) => {
  const a = KNOB_ANGULOS[Math.max(0, indice)];
  const [x, y] = KNOB;
  return k.lineOnTop([x, y], [x + Math.sin(a) * (KNOB_R - 2), y - Math.cos(a) * (KNOB_R - 2)], KNOB_Z + KNOB_H + 0.2, P);
};

// Serie de demostración (PBI mensual BCRP, normalizada) para que la página funcione sola
const DEMO = JSON.parse(readFileSync(join(HERE, "demo_diagnostico.json"), "utf8"));

const traceD = (normalizados) => {
  const puntos = normalizados.map((v, i) => [PAPER.x + 3 + (i / (normalizados.length - 1)) * (PAPER.w - 6), PAPER.y + PAPER.d - 3 - v * (PAPER.d - 6)]);
  return k.onTop(puntos, PAPER_TOP + 0.1, P);
};

const ordenFondo = byDepth([...DIALS.map((d) => ({ tipo: "dial", d })), { tipo: "sb" }], (it) => (it.tipo === "dial" ? [it.d.x, it.d.y] : [SB.x + SB.w / 2, SB.y + SB.d / 2]));

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: "Banco de diagnóstico: una tira de registrador con la serie, un cabezal que la recorre, cuatro relojes que miden CV, p-valor ADF, curtosis y fuerza estacional, una placa de Syntetos-Boylan con un pasador y un selector que apunta al modelo ganador.",
  body: [
    plate(),
    ...ordenFondo.map((it) => (it.tipo === "dial"
      ? dial(it.d) + `<path data-part="aguja-${it.d.letra}" class="iso-line" data-tone="lit" data-free="start" d="${needleD(it.d, it.d.min)}" style="stroke-width:1.1"/>`
      : sbPlate() + `<g data-part="pasador" transform="${k.translateAlong(P, [...sbPin(1, 0), 0])}">${pin()}</g>`)),
    rails(),
    paper(),
    `<path data-part="traza" class="iso-line" data-tone="hi" d="${traceD(DEMO.normalizados)}" style="stroke-width:1"/>`,
    knob(),
    `<path data-part="puntero" class="iso-line" data-tone="lit" data-free="start" d="${pointerD(0)}" style="stroke-width:1.4"/>`,
    `<g data-part="carro" transform="${k.translateAlong(P, [PAPER.x + 3, 0, 0])}">${carriage()}<g data-part="estilete" transform="${k.translateAlong(P, [0, PAPER.y + PAPER.d / 2, 0])}">${stylus()}</g></g>`,
  ],
});

const live = `
const P = ${JSON.stringify(P)};
const DIALS = ${JSON.stringify(DIALS)};
const DIAL_R = ${DIAL_R}, DIAL_TOP = ${DIAL_TOP}, SWEEP_FROM = ${SWEEP_FROM}, SWEEP = ${SWEEP};
const PAPER = ${JSON.stringify(PAPER)}, PAPER_TOP = ${PAPER_TOP};
const SB = ${JSON.stringify(SB)}, SB_RANGO = ${JSON.stringify(SB_RANGO)};
const KNOB = ${JSON.stringify(KNOB)}, KNOB_R = ${KNOB_R}, KNOB_Z = ${KNOB_Z}, KNOB_H = ${KNOB_H};
const KNOB_ANGULOS = ${JSON.stringify(KNOB_ANGULOS)}, MODELOS = ${JSON.stringify(MODELOS)};
const DATOS = /*DIAGNOSTICO_JSON*/${JSON.stringify(DEMO)}/*FIN*/;
const needleD = ${needleD.toString().replace(/k\./g, "")};
const sbPin = ${sbPin.toString().replace(/k\./g, "")};
const pointerD = ${pointerD.toString().replace(/k\./g, "")};
const traceD = ${traceD.toString().replace(/k\./g, "")};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const parte = (n) => svg.querySelector('[data-part="' + n + '"]');
const agujas = DIALS.map((d) => parte("aguja-" + d.letra));
const objetivos = DIALS.map((d) => DATOS.relojes[d.letra]);
const pasador = parte("pasador"), puntero = parte("puntero"), carro = parte("carro"), estilete = parte("estilete");
parte("traza").setAttribute("d", traceD(DATOS.normalizados));
const indiceModelo = Math.max(0, MODELOS.indexOf(DATOS.ganador));
const n = DATOS.normalizados.length;
const yEn = (i) => PAPER.y + PAPER.d - 3 - DATOS.normalizados[i] * (PAPER.d - 6);
const xEn = (i) => PAPER.x + 3 + (i / (n - 1)) * (PAPER.w - 6);
const estado = { agujas: DIALS.map((d) => ({ at: d.min, rate: 0 })), sb: { at: 0, rate: 0 }, giro: { at: 0, rate: 0 } };
let pos = 0, objetivo = 0, frame = 0, last = 0, clock = 0, touring = true, visible = false, idleTimer = 0;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const empujar = (s, quiero, dt, rigidez = 90, freno = 15) => {
  for (let i = 0; i < 4; i++) { s.rate += ((quiero - s.at) * rigidez - s.rate * freno) * dt / 4; s.at += s.rate * dt / 4; }
  if (Math.abs(quiero - s.at) < 1e-4 && Math.abs(s.rate) < 1e-4) { s.at = quiero; s.rate = 0; }
};
function draw() {
  DIALS.forEach((d, i) => agujas[i].setAttribute("d", needleD(d, estado.agujas[i].at)));
  const [px, py] = sbPin(1 + (DATOS.sb.adi - 1) * estado.sb.at, DATOS.sb.cv2 * estado.sb.at);
  pasador.setAttribute("transform", translateAlong(P, [px, py, 0]));
  puntero.setAttribute("d", pointerD(Math.round(estado.giro.at * indiceModelo)));
  const i = clamp(Math.round(pos), 0, n - 1);
  carro.setAttribute("transform", translateAlong(P, [xEn(pos), 0, 0]));
  estilete.setAttribute("transform", translateAlong(P, [0, yEn(i), 0]));
  const texto = DATOS.fechas[i] + " · " + DATOS.valores[i] + " · " + DATOS.ganador;
  if (readout.textContent !== texto) readout.textContent = texto;
  stage.setAttribute("aria-valuenow", String(i));
  stage.setAttribute("aria-valuetext", texto);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) { clock += dt; objetivo = (clock * n / 9) % n; }
  pos = calm ? objetivo : (Math.abs(objetivo - pos) > n / 2 ? objetivo : pos + (objetivo - pos) * (1 - Math.exp(-dt / 0.25)));
  DIALS.forEach((d, k2) => { if (calm) estado.agujas[k2].at = objetivos[k2]; else empujar(estado.agujas[k2], objetivos[k2], dt, 60, 9); });
  if (calm) { estado.sb.at = 1; estado.giro.at = 1; } else { empujar(estado.sb, 1, dt, 40, 11); empujar(estado.giro, 1, dt, 30, 10); }
  draw();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const guiar = (siguiente) => { touring = false; objetivo = clamp(siguiente, 0, n - 1); clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; run(); }, 3600); run(); };
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) touring = false;
stage.addEventListener("pointermove", (ev) => {
  const box = svg.getBoundingClientRect();
  guiar(clamp(((ev.clientX - box.left) / box.width - 0.12) / 0.5, 0, 1) * (n - 1));
});
stage.addEventListener("keydown", (ev) => {
  const paso = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
  if (ev.key === "Home") { ev.preventDefault(); guiar(0); return; }
  if (ev.key === "End") { ev.preventDefault(); guiar(n - 1); return; }
  if (!paso) return;
  ev.preventDefault();
  guiar(Math.round(objetivo) + paso);
});
draw();
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Banco de diagnóstico",
  hint: "Pasa el cursor para mover el cabezal",
  readout: `${DEMO.fechas[0]} · ${DEMO.valores[0]} · ${DEMO.ganador}`,
  keys: [
    { mark: "lit", label: "Agujas, pasador y selector: lo que el diagnóstico mide" },
    { mark: "raised", label: "Relojes A·B·C·D: CV, p-valor ADF, curtosis, fuerza estacional" },
    { mark: "flat", label: "Tira del registrador: la serie, normalizada" },
  ],
  caption: "Cada reloj marca con ticks largos los umbrales de la spec v5 (CV 0.5 y 1, p 0.05, curtosis 3 y 5, Fs 0.3 y 0.6). El pasador cae en el cuadrante de Syntetos-Boylan (ADI 1.32, CV² 0.49) y el selector gira al modelo que le ganó al baseline en el backtest: Naive, Seasonal naive, ETS, ARIMA o Croston, en ese orden.",
  body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Banco de diagnóstico: las flechas mueven el cabezal por la serie" aria-valuemin="0" aria-valuemax="${DEMO.normalizados.length - 1}" aria-valuenow="0">${svg}</div>`,
});

const salida = theme === "light" ? "banco_diagnostico-light.html" : "banco_diagnostico.html";
writeFileSync(join(HERE, salida), k.pageHtml({ title: "Banco de diagnóstico", theme, body, script: kitScript() + live, width: 700 }));
console.log("escrito", salida);
