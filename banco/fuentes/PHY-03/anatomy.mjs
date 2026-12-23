import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;

const { datos } = celda("PHY-03", "tasa_interbancaria");

const FECHAS = datos.fechas.map((f) => f.slice(0, 7));
const SERIE = datos.serie;
const N_SERIE = SERIE.length;
const EQUILIBRIO = datos.equilibrio;
const VIDA_MEDIA = datos.vida_media;
const IC_VIDA_MEDIA = datos.ic_vida_media;
const HORIZONTE = datos.horizonte;
const DECAIMIENTO = datos.decaimiento_pct;

const MES_MAX = Math.round(HORIZONTE[HORIZONTE.length - 1]);
const DEC_MAX = Math.max(...DECAIMIENTO);
const MES_PICO = DECAIMIENTO.reduce((m, v, i) => (v > DECAIMIENTO[m] ? i : m), 0);
const ESCALA_MAX = Math.ceil(Math.max(100, DEC_MAX) / 10) * 10;
const MES_INICIAL = Math.min(MES_MAX, Math.max(0, Math.round(VIDA_MEDIA)));

// Planos en unidades de mundo (x: largo del banco, y: fondo a frente, z: altura)
const BASE = { x: -130, y: -56, w: 262, d: 118, r: 8 };
const BASE_H = 12;
const PATA_H = 5;

// Torre de ensayo de resortes y amortiguador (zona trasera izquierda)
const ZOCALO = { x: -117, y: -40, w: 121, d: 34, r: 3 };
const ZOC_H = 8;
const Y_TORRE = -23;
const X_PI = -86;
const X_RES = -62;
const X_AMO = -34;
const X_PD = -10;
const RADIO_RES = 4.8;
const VUELTAS_RES = 7;
const Z_RES0 = 12;
const Z_SELLO_AMO = 27.6;
const Z_PUENTE = 114;

const REGLA_V = { x: -111, y: -25, w: 9, d: 4, r: 0 };
const REGLA_SPINE_X = REGLA_V.x + REGLA_V.w - 0.5;
const REGLA_FRENTE_Y = REGLA_V.y + REGLA_V.d;
const Z_CERO = 36;
const Z_TOPE_ESCALA = 108.6;
const Z_POR_PCT = (Z_TOPE_ESCALA - Z_CERO) / ESCALA_MAX;
const zDePct = (pct) => Z_CERO + pct * Z_POR_PCT;
const Z_50 = zDePct(50);

// Mesa y tira de papel con la serie real del BCRP (zona frontal izquierda)
const MESA = { x: -118, y: 8, w: 162, d: 36, r: 2.5 };
const MESA_H = 5;
const PAPEL = { x: -114, y: 11, w: 154, d: 30, r: 0.3 };
const PAPEL_H = 1.2;
const PAPEL_Z = MESA_H + PAPEL_H;
const SERIE_X0 = -108;
const SERIE_X1 = 34;
const V_MIN = Math.min(0, Math.floor(Math.min(...SERIE)));
const V_MAX = Math.ceil(Math.max(...SERIE)) + 0.5;
const xSerie = (i) => SERIE_X0 + (i / (N_SERIE - 1)) * (SERIE_X1 - SERIE_X0);
const ySerie = (v) => PAPEL.y + 3 + ((V_MAX - v) / (V_MAX - V_MIN)) * (PAPEL.d - 6);

// Pedestal y dial de meses transcurridos (costado derecho)
const PEDESTAL = { x: 56, y: -34, w: 64, d: 46, r: 3 };
const PED_H = 14;
const POSTE_D = [66, -12];
const POSTE_D_TOP = 66;
const ABRAZ_Z = 44;
const DIAL = [98, -12];
const DIAL_R = 18.5;
const DIAL_Z = 44;
const DIAL_H = 8;
const DIAL_TOP = DIAL_Z + DIAL_H;
const DIAL_PISTA = 13.0;
const DIAL_INI = (-Math.PI * 5) / 6;
const DIAL_ARCO = (Math.PI * 5) / 3;

const P = k.fitProjection(
  [
    ...k.boxCorners(BASE, -BASE_H - PATA_H, 0),
    [-113, -30, Z_PUENTE + 13],
    [-1, -16, Z_PUENTE + 13],
    [POSTE_D[0], POSTE_D[1], POSTE_D_TOP + 2],
    [DIAL[0] + DIAL_R + 6, DIAL[1], DIAL_TOP + 2],
  ],
  ANCHO,
  ALTO,
  { pad: 32, azimuth: 48, elevation: 30 },
);

const en = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const porProf = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function resorteVertical(cx, cy, z0, z1, radio, vueltas, porVuelta = 18) {
  const { sinA, cosA } = k.cameraOf(P);
  const a0 = Math.atan2(sinA, cosA) + Math.PI;
  const total = Math.max(2, Math.round(vueltas * porVuelta));
  const atras = [];
  const frente = [];
  let tramo = [];
  let cerca = null;
  for (let i = 0; i <= total; i++) {
    const f = i / total;
    const ang = a0 + f * vueltas * Math.PI * 2;
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const z = z0 + (z1 - z0) * f;
    const p = k.iso([cx + radio * nx, cy + radio * ny, z], P);
    const vis = nx * cosA + ny * sinA > 0;
    if (cerca === null) cerca = vis;
    if (vis !== cerca) {
      tramo.push(p);
      (cerca ? frente : atras).push(k.pathOf(tramo));
      tramo = [p];
      cerca = vis;
      continue;
    }
    tramo.push(p);
  }
  if (tramo.length > 1) (cerca ? frente : atras).push(k.pathOf(tramo));
  return { back: atras.join(""), front: frente.join("") };
}

function agujaEn(mes) {
  const ang = DIAL_INI + (mes / MES_MAX) * DIAL_ARCO;
  const [x, y] = DIAL;
  return k.lineOnTop(
    [x - Math.sin(ang) * 3.2, y + Math.cos(ang) * 3.2],
    [x + Math.sin(ang) * DIAL_PISTA, y - Math.cos(ang) * DIAL_PISTA],
    DIAL_TOP + 0.2,
    P,
  );
}

function formatoLectura(mesIdx) {
  const pct = Math.round(DECAIMIENTO[mesIdx]);
  const pctTxt = Object.is(pct, -0) ? "0" : String(pct);
  return `mes ${Math.round(HORIZONTE[mesIdx])} · queda ${pctTxt}%`;
}

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -BASE_H - PATA_H, BASE_H, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 22))) {
    out.push(S(k.cylinder(x, y, 7, -BASE_H - PATA_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.2, -BASE_H - PATA_H + 1.6, PATA_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, -BASE_H, BASE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 5), 0, P), { tone: "lo" }));

  const tornillos = k.corners(BASE, 10);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(tornillos.map(([x, y]) => en([x, y, 0])), { size: 0.5 }));

  // Regla frontal alineada a los años reales de la serie del BCRP
  const regla = { x: -112, y: 49, w: 152, d: 7, r: 1 };
  out.push(S(k.slabOf(regla, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  let menores = "";
  let mayores = "";
  for (let m = 0, a = 0; m < N_SERIE; m += 12, a++) {
    const xm = xSerie(m);
    const grande = a % 4 === 0;
    const trazo = k.lineOnTop([xm, regla.y], [xm, regla.y + (grande ? 3.8 : 2.1)], 0.7, P);
    if (grande) mayores += trazo;
    else menores += trazo;
  }
  out.push(L(menores, { tone: "lo" }), L(mayores, { tone: "mid" }));
  out.push(D([en([regla.x + 2, regla.y + 3.5, 0.7]), en([regla.x + regla.w - 2, regla.y + 3.5, 0.7])], { size: 0.45 }));

  // Placa de rótulo en la esquina frontal derecha
  const placa = { x: 60, y: 38, w: 54, d: 11, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.9, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(placa, 1.5), 0.9, P, 4), { tone: "faint" }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 3.4], [placa.x + 36, placa.y + 3.4], 0.9, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 5.6], [placa.x + 44, placa.y + 5.6], 0.9, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 7.8], [placa.x + 27, placa.y + 7.8], 0.9, P), { tone: "lo", free: true }));
  out.push(D([en([placa.x + 2.5, placa.y + 5.5, 0.9]), en([placa.x + placa.w - 2.5, placa.y + 5.5, 0.9])], { size: 0.45 }));
  return out.join("");
}

function torreBase() {
  const out = [];
  // Zócalo escalonado de la torre de ensayo
  out.push(S(k.slabOf(ZOCALO, 0, 5, P, 5, 0.6), { tone: "mid" }));
  out.push(S(k.slabOf(k.insetPlan(ZOCALO, 1.4), 5, ZOC_H - 5, P, 5, 0.5), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(ZOCALO, 3.6), ZOC_H, P, 4), { tone: "faint" }));
  out.push(D(k.corners(ZOCALO, 5.2).map(([x, y]) => en([x, y, ZOC_H])), { size: 0.45 }));

  // Abrazadera trasera del tope fijo en 50% (detrás de la regla)
  out.push(S(k.slabOf({ x: -117, y: -26, w: 6, d: 6, r: 1 }, Z_50 - 3.2, 6.4, P, 3, 0.4), { tone: "mid" }));

  // Regla vertical graduada de 0% hasta ESCALA_MAX% (cubre el pico > 100%)
  out.push(S(k.slabOf(REGLA_V, ZOC_H, Z_PUENTE - ZOC_H, P, 1, 0), { tone: "mid", crease: "faint" }));
  out.push(L(k.rise([REGLA_SPINE_X, REGLA_FRENTE_Y], ZOC_H, Z_PUENTE, P), { tone: "lo" }));
  let ticksMen = "";
  let ticksMed = "";
  let ticksHi = "";
  for (let pct = 0; pct <= ESCALA_MAX; pct += 10) {
    const z = zDePct(pct);
    if (pct === 0 || pct === 50 || pct === 100 || pct === 200) {
      const linea = k.segment([REGLA_V.x, REGLA_FRENTE_Y, z], [REGLA_SPINE_X, REGLA_FRENTE_Y, z], P);
      if (pct === 50 || pct === 100 || pct === 0) ticksHi += linea;
      else ticksMed += linea;
    } else if (pct % 50 === 0) {
      ticksMed += k.segment([REGLA_SPINE_X - 4.5, REGLA_FRENTE_Y, z], [REGLA_SPINE_X, REGLA_FRENTE_Y, z], P);
    } else {
      ticksMen += k.segment([REGLA_SPINE_X - 2.7, REGLA_FRENTE_Y, z], [REGLA_SPINE_X, REGLA_FRENTE_Y, z], P);
    }
  }
  out.push(L(ticksMen, { tone: "lo" }), L(ticksMed, { tone: "mid" }), L(ticksHi, { tone: "hi" }));

  // Quijada frontal y tornillo moleteado del tope fijo en 50%
  out.push(S(k.slabOf({ x: -115.5, y: REGLA_FRENTE_Y, w: 5.0, d: 2.2, r: 0.4 }, Z_50 - 1.2, 2.4, P, 2), { tone: "hi", crease: "lo" }));
  out.push(S(k.slabOf({ x: -115.2, y: REGLA_FRENTE_Y + 1.8, w: 2.4, d: 2.6, r: 0.5 }, Z_50 - 1.4, 2.8, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(-114.0, REGLA_FRENTE_Y + 5.2, 2.3, Z_50 - 2.3, 4.6, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(-114.0, REGLA_FRENTE_Y + 5.2, 2.3, Z_50 - 2.3, Z_50 + 2.3, 16, P, 0.2), { tone: "lo" }));
  out.push(D([en([-114.0, REGLA_FRENTE_Y + 5.2, Z_50 + 2.3])], { size: 0.45, tone: "hi" }));

  // Collarín del poste izquierdo
  out.push(S(k.cylinder(X_PI, Y_TORRE, 5.4, ZOC_H, 3.5, P, 28, 0.3), { tone: "mid" }));

  // Asiento inferior del resorte vertical
  out.push(S(k.cylinder(X_RES, Y_TORRE, 7.2, ZOC_H, 2.0, P, 32), { tone: "lo" }));
  out.push(S(k.cylinder(X_RES, Y_TORRE, 5.6, ZOC_H + 2.0, 2.0, P, 28), { tone: "mid" }));
  out.push(L(k.ring(X_RES, Y_TORRE, RADIO_RES, Z_RES0, P, 32), { tone: "lo" }));

  // Cilindro fijo del amortiguador vertical (cámara de aceite + tapa + sello)
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 7.2, ZOC_H, 2.0, P, 32), { tone: "lo" }));
  const costAmo = [14.0, 20.5].map((z) => k.sideArc(X_AMO, Y_TORRE, 5.4, z, P, 24)).join("");
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 5.4, ZOC_H + 2.0, 14.4, P, 32), { tone: "mid", inner: L(costAmo, { tone: "faint" }) }));
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 6.2, 24.4, 2.0, P, 32, 0.4), { tone: "mid" }));
  const pernosAmo = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    return en([X_AMO + 4.6 * Math.cos(a), Y_TORRE + 4.6 * Math.sin(a), 26.4]);
  });
  out.push(D(pernosAmo, { size: 0.4, tone: "mid" }));
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 3.2, 26.4, Z_SELLO_AMO - 26.4, P, 24), { tone: "hi", crease: "lo" }));

  // Collarín del poste derecho
  out.push(S(k.cylinder(X_PD, Y_TORRE, 5.4, ZOC_H, 3.5, P, 28, 0.3), { tone: "mid" }));
  return out.join("");
}

function bajoHtml(zC) {
  const zRes1 = zC - 4.8;
  const zVar1 = zC - 4.6;
  const res = resorteVertical(X_RES, Y_TORRE, Z_RES0, zRes1, RADIO_RES, VUELTAS_RES);
  const out = [];
  out.push(S(k.cylinder(X_PI, Y_TORRE, 3.2, 11.5, Math.max(0.5, zC - 3.5 - 11.5), P, 24), { tone: "mid", crease: "none" }));
  out.push(L(res.back, { tone: "lo" }));
  out.push(S(k.cylinder(X_RES, Y_TORRE, 1.4, Z_RES0, Math.max(0.5, zRes1 - Z_RES0), P, 16), { tone: "mid", crease: "none" }));
  out.push(L(res.front, { tone: "mid" }));
  out.push(S(k.cylinder(X_RES, Y_TORRE, 5.6, zRes1, 1.8, P, 28), { tone: "mid" }));
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 1.6, Z_SELLO_AMO, Math.max(0.5, zVar1 - Z_SELLO_AMO), P, 18), { tone: "hi", crease: "none" }));
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 3.4, zVar1, 1.6, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(X_PD, Y_TORRE, 3.2, 11.5, Math.max(0.5, zC - 3.5 - 11.5), P, 24), { tone: "mid", crease: "none" }));
  return out.join("");
}

function carro() {
  const out = [];
  // Lengüeta puntera del carro frente a la regla vertical
  out.push(S(k.slabOf({ x: -101.6, y: -23.4, w: 9.6, d: 2.8, r: 0.4 }, -1.2, 2.4, P, 2, 0.25), { tone: "hi", crease: "lo", lit: true }));

  // Buje izquierdo sobre el poste izquierdo
  out.push(S(k.slabOf({ x: X_PI - 6, y: Y_TORRE - 7, w: 12, d: 14, r: 2 }, -3.5, 8.0, P, 4, 0.5), { tone: "hi", crease: "lo", lit: true }));
  out.push(L(k.ring(X_PI, Y_TORRE, 4.4, 4.5, P, 24), { tone: "lo" }));
  out.push(D([en([X_PI - 3.8, Y_TORRE + 4.8, 4.5]), en([X_PI + 3.8, Y_TORRE - 4.8, 4.5])], { size: 0.45, tone: "hi" }));

  // Viga principal del carro (única pieza lit)
  out.push(S(k.slabOf({ x: X_PI + 6, y: Y_TORRE - 5.5, w: X_PD - X_PI - 12, d: 11, r: 1.2 }, -3.0, 6.0, P, 4, 0.5), { tone: "hi", crease: "lo", lit: true }));
  out.push(D([-74, -56, -40, -22].map((x) => en([x, Y_TORRE + 3.8, 3.0])), { size: 0.4, tone: "hi" }));

  // Tapas de amarre del resorte y del vástago sobre la viga
  out.push(S(k.cylinder(X_RES, Y_TORRE, 3.8, 3.0, 1.5, P, 24, 0.3), { tone: "hi", crease: "lo" }));
  out.push(D([en([X_RES, Y_TORRE, 4.5])], { size: 0.45, tone: "hi" }));
  out.push(S(k.cylinder(X_AMO, Y_TORRE, 3.2, 3.0, 1.5, P, 24, 0.3), { tone: "hi", crease: "lo" }));
  out.push(D([en([X_AMO, Y_TORRE, 4.5])], { size: 0.45, tone: "hi" }));

  // Perilla frontal de ensayo en el centro del carro
  const xPer = (X_PI + X_PD) / 2;
  out.push(S(k.slabOf({ x: xPer - 2, y: Y_TORRE + 5.5, w: 4, d: 3.4, r: 0.6 }, -1.4, 2.8, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(xPer, Y_TORRE + 9.8, 2.6, -2.3, 4.6, P, 22), { tone: "mid" }));
  out.push(L(k.knurl(xPer, Y_TORRE + 9.8, 2.6, -2.3, 2.3, 18, P, 0.2), { tone: "lo" }));
  out.push(D([en([xPer, Y_TORRE + 9.8, 2.3])], { size: 0.45, tone: "hi" }));

  // Buje derecho sobre el poste derecho
  out.push(S(k.slabOf({ x: X_PD - 6, y: Y_TORRE - 7, w: 12, d: 14, r: 2 }, -3.5, 8.0, P, 4, 0.5), { tone: "hi", crease: "lo", lit: true }));
  out.push(L(k.ring(X_PD, Y_TORRE, 4.4, 4.5, P, 24), { tone: "lo" }));
  out.push(D([en([X_PD - 3.8, Y_TORRE + 4.8, 4.5]), en([X_PD + 3.8, Y_TORRE - 4.8, 4.5])], { size: 0.45, tone: "hi" }));
  return out.join("");
}

function altoHtml(zC) {
  const zSup = zC + 4.5;
  const h = Math.max(0.5, Z_PUENTE - zSup);
  return (
    S(k.cylinder(X_PI, Y_TORRE, 3.2, zSup, h, P, 24), { tone: "mid", crease: "none" }) +
    S(k.cylinder(X_PD, Y_TORRE, 3.2, zSup, h, P, 24), { tone: "mid", crease: "none" })
  );
}

function puente() {
  const out = [];
  const plan = { x: -113, y: Y_TORRE - 7, w: 112, d: 14, r: 2.5 };
  out.push(S(k.slabOf(plan, Z_PUENTE, 6, P, 4, 0.6), { tone: "mid" }));
  out.push(D(k.corners(plan, 3.2).map(([x, y]) => en([x, y, Z_PUENTE + 6])), { size: 0.45 }));

  // Brida de la regla, remates de postes y tornillo central de ajuste
  out.push(S(k.slabOf({ x: -110.5, y: Y_TORRE - 3, w: 8, d: 6, r: 1 }, Z_PUENTE + 6, 1.8, P, 2), { tone: "mid" }));
  out.push(D([en([-108.5, Y_TORRE, Z_PUENTE + 7.8]), en([-104.5, Y_TORRE, Z_PUENTE + 7.8])], { size: 0.4 }));
  out.push(S(k.cylinder(X_PI, Y_TORRE, 4.2, Z_PUENTE + 6, 2.0, P, 24), { tone: "mid" }));
  out.push(D([en([X_PI, Y_TORRE, Z_PUENTE + 8.0])], { size: 0.45 }));

  const xCentro = (X_PI + X_PD) / 2;
  out.push(S(k.cylinder(xCentro, Y_TORRE, 5.2, Z_PUENTE + 6, 2.4, P, 28, 0.3), { tone: "mid" }));
  out.push(S(k.cylinder(xCentro, Y_TORRE, 3.8, Z_PUENTE + 8.4, 4.6, P, 24), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(xCentro, Y_TORRE, 3.8, Z_PUENTE + 8.4, Z_PUENTE + 13.0, 24, P, 0.2), { tone: "lo" }));
  out.push(D([en([xCentro, Y_TORRE, Z_PUENTE + 13.0])], { size: 0.5, tone: "hi" }));

  out.push(S(k.cylinder(X_PD, Y_TORRE, 4.2, Z_PUENTE + 6, 2.0, P, 24), { tone: "mid" }));
  out.push(D([en([X_PD, Y_TORRE, Z_PUENTE + 8.0])], { size: 0.45 }));
  return out.join("");
}

function prensaPapel(x) {
  const out = [];
  out.push(S(k.slabOf({ x, y: PAPEL.y, w: 4, d: PAPEL.d, r: 0.8 }, PAPEL_Z, 2.8, P, 3, 0.35), { tone: "mid" }));
  for (const py of [PAPEL.y + 5.5, PAPEL.y + PAPEL.d - 5.5]) {
    out.push(S(k.cylinder(x + 2, py, 2.4, PAPEL_Z + 2.8, 3.6, P, 22), { tone: "mid" }));
    out.push(L(k.knurl(x + 2, py, 2.4, PAPEL_Z + 2.8, PAPEL_Z + 6.4, 16, P, 0.2), { tone: "lo" }));
    out.push(D([en([x + 2, py, PAPEL_Z + 6.4])], { size: 0.45, tone: "hi" }));
  }
  return out.join("");
}

function mesaPapel() {
  const out = [];
  out.push(S(k.slabOf(MESA, 0, MESA_H, P, 5, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(PAPEL, MESA_H, PAPEL_H, P, 3, 0), { tone: "mid", crease: "faint" }));
  out.push(prensaPapel(PAPEL.x));

  // Márgenes de inicio y fin sobre la tira de papel
  out.push(L(k.lineOnTop([SERIE_X0, PAPEL.y], [SERIE_X0, PAPEL.y + PAPEL.d], PAPEL_Z, P), { tone: "faint" }));
  out.push(L(k.lineOnTop([SERIE_X1, PAPEL.y], [SERIE_X1, PAPEL.y + PAPEL.d], PAPEL_Z, P), { tone: "faint" }));

  // Línea recta en el nivel de equilibrio real (4.09%)
  const yEq = ySerie(EQUILIBRIO);
  out.push(L(k.lineOnTop([SERIE_X0, yEq], [SERIE_X1, yEq], PAPEL_Z, P), { tone: "mid", dashed: true }));

  // Serie histórica real de la tasa interbancaria del BCRP
  const pts = SERIE.map((v, i) => [xSerie(i), ySerie(v)]);
  out.push(L(k.onTop(pts, PAPEL_Z, P), { tone: "hi" }));
  out.push(D([en([SERIE_X0, ySerie(SERIE[0]), PAPEL_Z]), en([SERIE_X1, ySerie(SERIE[N_SERIE - 1]), PAPEL_Z])], { size: 0.6, tone: "hi" }));

  out.push(prensaPapel(PAPEL.x + PAPEL.w - 4));
  return out.join("");
}

function cuadrante() {
  const out = [];
  // Pedestal escalonado del dial
  out.push(S(k.slabOf(PEDESTAL, 0, 8, P, 5, 0.6), { tone: "mid" }));
  out.push(S(k.slabOf(k.insetPlan(PEDESTAL, 1.2), 8, PED_H - 8, P, 5, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PEDESTAL, 3.5), PED_H, P, 4), { tone: "faint" }));
  out.push(D(k.corners(PEDESTAL, 5.2).map(([x, y]) => en([x, y, PED_H])), { size: 0.45 }));

  // Poste lateral, abrazadera, brazo y tornillo moleteado
  const [px, py] = POSTE_D;
  out.push(S(k.cylinder(px, py, 4.6, PED_H, 3.6, P, 28), { tone: "mid" }));
  const costPoste = [26, 35].map((z) => k.sideArc(px, py, 2.8, z, P, 16)).join("");
  out.push(S(k.cylinder(px, py, 2.8, PED_H + 3.6, ABRAZ_Z - (PED_H + 3.6), P, 24), { tone: "mid", crease: "none", inner: L(costPoste, { tone: "faint" }) }));
  const abraz = { x: px - 6, y: py - 6, w: 12, d: 12, r: 2 };
  out.push(S(k.slabOf(abraz, ABRAZ_Z, 10, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(px, py, 2.8, ABRAZ_Z + 10, POSTE_D_TOP - (ABRAZ_Z + 10), P, 24), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(px, py, 3.5, POSTE_D_TOP, 2, P, 24), { tone: "mid" }));

  const brazo = { x: px + 6, y: py - 2.6, w: DIAL[0] - DIAL_R - (px + 6) - 1.5, d: 5.2, r: 1.4 };
  out.push(S(k.slabOf(brazo, ABRAZ_Z + 3, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(D([en([brazo.x + 1.8, py, ABRAZ_Z + 7]), en([brazo.x + brazo.w - 1.8, py, ABRAZ_Z + 7])], { size: 0.45 }));

  out.push(S(k.slabOf({ x: px - 1.3, y: abraz.y + abraz.d, w: 2.6, d: 3, r: 0.7 }, ABRAZ_Z + 3, 3.6, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(px, abraz.y + abraz.d + 4.2, 2.5, ABRAZ_Z + 2.4, 4.4, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(px, abraz.y + abraz.d + 4.2, 2.5, ABRAZ_Z + 2.4, ABRAZ_Z + 6.8, 16, P, 0.2), { tone: "lo" }));

  // Perilla frontal de ajuste sobre el pedestal
  const per = [66, 3];
  out.push(S(k.cylinder(per[0], per[1], 5.0, PED_H, 4.0, P, 32), { tone: "mid" }));
  out.push(L(k.knurl(per[0], per[1], 5.0, PED_H, PED_H + 4.0, 30, P, 0.2), { tone: "lo" }));
  out.push(L(k.lineOnTop([per[0], per[1]], [per[0] + 5.0, per[1]], PED_H + 4.0, P), { tone: "hi" }));
  out.push(D([en([per[0], per[1], PED_H + 4.0])], { size: 0.55, tone: "hi" }));

  // Columna de apoyo y caja del dial de meses (0 a 111)
  const [dx, dy] = DIAL;
  out.push(S(k.cylinder(dx, dy, 6.6, PED_H, 2.0, P, 32), { tone: "lo" }));
  const costCol = [25, 34].map((z) => k.sideArc(dx, dy, 3.2, z, P, 18)).join("");
  out.push(S(k.cylinder(dx, dy, 3.2, PED_H + 2.0, DIAL_Z - 2.0 - (PED_H + 2.0), P, 24), { tone: "mid", crease: "none", inner: L(costCol, { tone: "faint" }) }));
  out.push(S(k.cylinder(dx, dy, 5.2, DIAL_Z - 2.0, 2.0, P, 28), { tone: "mid" }));

  out.push(S(k.slabOf({ x: dx - DIAL_R - 1.5, y: dy - 3.4, w: 3.5, d: 6.8, r: 1.2 }, DIAL_Z + 1.5, 6.0, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(dx, dy, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.7), { tone: "hi", crease: "lo", inner: L(k.sideArc(dx, dy, DIAL_R, DIAL_TOP - 3.0, P, 40), { tone: "faint" }) }));
  out.push(L(k.knurl(dx, dy, DIAL_R, DIAL_TOP - 3.0, DIAL_TOP, 72, P, 0.2), { tone: "lo" }));
  out.push(L(k.ring(dx, dy, DIAL_R - 2.0, DIAL_TOP, P, 64), { tone: "lo" }));
  const ticks = k.radialTicks(dx, dy, DIAL_R - 2.0, 37, 4, DIAL_TOP, [1.2, 2.4], P, DIAL_INI, DIAL_ARCO);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.ring(dx, dy, DIAL_PISTA, DIAL_TOP, P, 56), { tone: "faint" }));

  // Marca fija de la vida media (27.5 meses) sobre la escala del dial
  const angVm = DIAL_INI + (VIDA_MEDIA / MES_MAX) * DIAL_ARCO;
  const sx = Math.sin(angVm);
  const sy = -Math.cos(angVm);
  out.push(L(k.lineOnTop([dx + sx * DIAL_PISTA, dy + sy * DIAL_PISTA], [dx + sx * (DIAL_R - 2.0), dy + sy * (DIAL_R - 2.0)], DIAL_TOP + 0.1, P), { tone: "hi" }));
  out.push(D([en([dx + sx * (DIAL_R - 2.0), dy + sy * (DIAL_R - 2.0), DIAL_TOP + 0.1])], { size: 0.65, tone: "hi" }));

  // Corona lateral del dial
  out.push(S(k.slabOf({ x: dx + DIAL_R - 1, y: dy - 2.2, w: 4.5, d: 4.4, r: 1.0 }, DIAL_Z + 1.8, 4.4, P, 3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: dx + DIAL_R + 3.2, y: dy - 3.0, w: 2.6, d: 6.0, r: 1.0 }, DIAL_Z + 1.0, 6.0, P, 3), { tone: "mid" }));

  out.push(L(k.ring(dx, dy, 1.7, DIAL_TOP, P, 16), { tone: "mid" }));
  out.push(k.faceTextSvg(k.topMatrix([dx, dy + 7.4], DIAL_TOP, P, "x"), `${VIDA_MEDIA.toFixed(1)}m`, { size: 2.2, tone: "lo", anchor: "middle" }));
  return out.join("");
}

const Z_INICIAL = zDePct(DECAIMIENTO[MES_INICIAL]);
const fechaIni = FECHAS[0];
const fechaFin = FECHAS[N_SERIE - 1];
const eqTexto = EQUILIBRIO.toFixed(2);
const vmTexto = VIDA_MEDIA.toFixed(1);
const icMinTexto = IC_VIDA_MEDIA[0].toFixed(1);
const icMaxTexto = IC_VIDA_MEDIA[1].toFixed(1);
const picoPct = Math.round(DEC_MAX);

const svg = k.figureSvg({
  width: ANCHO,
  height: ALTO,
  label:
    `Banco de ensayo de resortes para la tasa interbancaria del BCRP (${fechaIni} a ${fechaFin}). Un carro móvil sube y baja por dos postes junto a una regla vertical graduada de 0 a ${ESCALA_MAX}%, unido a un resorte y un amortiguador vertical, con tope fijo en 50%. Al costado, un dial marca los meses de 0 a ${MES_MAX} con marca en ${vmTexto} meses, y sobre la base se traza la serie real junto a su centro en ${eqTexto}%.`,
  body: [
    base(),
    torreBase(),
    `<g data-capa="bajo">${bajoHtml(Z_INICIAL)}</g>`,
    `<g data-part="carro" transform="${k.translateAlong(P, [0, 0, Z_INICIAL])}">${carro()}</g>`,
    `<g data-capa="alto">${altoHtml(Z_INICIAL)}</g>`,
    puente(),
    mesaPapel(),
    cuadrante(),
    `<path data-part="aguja" class="iso-line" data-tone="hi" data-free="start" d="${agujaEn(MES_INICIAL)}" style="stroke-width:1.1"/>`,
  ],
});

const live = `
(() => {
  const PH_P = ${JSON.stringify(P)};
  const PH_HOR = ${JSON.stringify(HORIZONTE)};
  const PH_DEC = ${JSON.stringify(DECAIMIENTO)};
  const PH_MES_MAX = ${MES_MAX};
  const PH_MES_INI = ${MES_INICIAL};
  const PH_Y_TORRE = ${Y_TORRE};
  const PH_X_PI = ${X_PI};
  const PH_X_RES = ${X_RES};
  const PH_X_AMO = ${X_AMO};
  const PH_X_PD = ${X_PD};
  const PH_RADIO_RES = ${RADIO_RES};
  const PH_VUELTAS_RES = ${VUELTAS_RES};
  const PH_Z_RES0 = ${Z_RES0};
  const PH_Z_SELLO = ${Z_SELLO_AMO};
  const PH_Z_PUENTE = ${Z_PUENTE};
  const PH_Z_CERO = ${Z_CERO};
  const PH_Z_POR_PCT = ${Z_POR_PCT};
  const PH_DIAL = ${JSON.stringify(DIAL)};
  const PH_DIAL_TOP = ${DIAL_TOP};
  const PH_DIAL_PISTA = ${DIAL_PISTA};
  const PH_DIAL_INI = ${DIAL_INI};
  const PH_DIAL_ARCO = ${DIAL_ARCO};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const capaBajo = lienzo.querySelector('[data-capa="bajo"]');
  const nodoCarro = lienzo.querySelector('[data-part="carro"]');
  const capaAlto = lienzo.querySelector('[data-capa="alto"]');
  const nodoAguja = lienzo.querySelector('[data-part="aguja"]');
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");

  const phLimitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const phPctEn = (m) => {
    const ml = phLimitar(m, 0, PH_MES_MAX);
    const i = Math.floor(ml);
    const j = Math.min(PH_MES_MAX, i + 1);
    return PH_DEC[i] + (PH_DEC[j] - PH_DEC[i]) * (ml - i);
  };
  const phZDePct = (pct) => PH_Z_CERO + pct * PH_Z_POR_PCT;

  function phResorteV(z0, z1) {
    const cam = cameraOf(PH_P);
    const a0 = Math.atan2(cam.sinA, cam.cosA) + Math.PI;
    const total = Math.max(2, Math.round(PH_VUELTAS_RES * 18));
    const atras = [];
    const frente = [];
    let tramo = [];
    let cerca = null;
    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const ang = a0 + f * PH_VUELTAS_RES * Math.PI * 2;
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      const z = z0 + (z1 - z0) * f;
      const p = iso([PH_X_RES + PH_RADIO_RES * nx, PH_Y_TORRE + PH_RADIO_RES * ny, z], PH_P);
      const vis = nx * cam.cosA + ny * cam.sinA > 0;
      if (cerca === null) cerca = vis;
      if (vis !== cerca) {
        tramo.push(p);
        (cerca ? frente : atras).push(pathOf(tramo));
        tramo = [p];
        cerca = vis;
        continue;
      }
      tramo.push(p);
    }
    if (tramo.length > 1) (cerca ? frente : atras).push(pathOf(tramo));
    return { back: atras.join(""), front: frente.join("") };
  }

  function phBajoHtml(zC) {
    const zRes1 = zC - 4.8;
    const zVar1 = zC - 4.6;
    const res = phResorteV(PH_Z_RES0, zRes1);
    return (
      solidSvg(cylinder(PH_X_PI, PH_Y_TORRE, 3.2, 11.5, Math.max(0.5, zC - 3.5 - 11.5), PH_P, 24), { tone: "mid", crease: "none" }) +
      lineSvg(res.back, { tone: "lo" }) +
      solidSvg(cylinder(PH_X_RES, PH_Y_TORRE, 1.4, PH_Z_RES0, Math.max(0.5, zRes1 - PH_Z_RES0), PH_P, 16), { tone: "mid", crease: "none" }) +
      lineSvg(res.front, { tone: "mid" }) +
      solidSvg(cylinder(PH_X_RES, PH_Y_TORRE, 5.6, zRes1, 1.8, PH_P, 28), { tone: "mid" }) +
      solidSvg(cylinder(PH_X_AMO, PH_Y_TORRE, 1.6, PH_Z_SELLO, Math.max(0.5, zVar1 - PH_Z_SELLO), PH_P, 18), { tone: "hi", crease: "none" }) +
      solidSvg(cylinder(PH_X_AMO, PH_Y_TORRE, 3.4, zVar1, 1.6, PH_P, 24), { tone: "mid" }) +
      solidSvg(cylinder(PH_X_PD, PH_Y_TORRE, 3.2, 11.5, Math.max(0.5, zC - 3.5 - 11.5), PH_P, 24), { tone: "mid", crease: "none" })
    );
  }

  function phAltoHtml(zC) {
    const zSup = zC + 4.5;
    const h = Math.max(0.5, PH_Z_PUENTE - zSup);
    return (
      solidSvg(cylinder(PH_X_PI, PH_Y_TORRE, 3.2, zSup, h, PH_P, 24), { tone: "mid", crease: "none" }) +
      solidSvg(cylinder(PH_X_PD, PH_Y_TORRE, 3.2, zSup, h, PH_P, 24), { tone: "mid", crease: "none" })
    );
  }

  function phAguja(mes) {
    const ang = PH_DIAL_INI + (mes / PH_MES_MAX) * PH_DIAL_ARCO;
    return lineOnTop(
      [PH_DIAL[0] - Math.sin(ang) * 3.2, PH_DIAL[1] + Math.cos(ang) * 3.2],
      [PH_DIAL[0] + Math.sin(ang) * PH_DIAL_PISTA, PH_DIAL[1] - Math.cos(ang) * PH_DIAL_PISTA],
      PH_DIAL_TOP + 0.2,
      PH_P
    );
  }

  function phTextoDe(mesIdx) {
    const pct = Math.round(PH_DEC[mesIdx]);
    const pctTxt = Object.is(pct, -0) ? "0" : String(pct);
    return "mes " + Math.round(PH_HOR[mesIdx]) + " · queda " + pctTxt + "%";
  }

  // Recorrido suave de mes 0 a 111 y regreso (inicia sin salto en PH_MES_INI)
  const PH_T_IDA = 14;
  const PH_T_PAUSA1 = 1.5;
  const PH_T_VUELTA = 5;
  const PH_T_PAUSA2 = 1.5;
  const PH_CICLO = PH_T_IDA + PH_T_PAUSA1 + PH_T_VUELTA + PH_T_PAUSA2;
  const phRelojDeMes = (m) => (PH_T_IDA / Math.PI) * Math.acos(phLimitar(1 - (2 * m) / PH_MES_MAX, -1, 1));
  function phTourEn(t) {
    const u = ((t % PH_CICLO) + PH_CICLO) % PH_CICLO;
    if (u <= PH_T_IDA) return PH_MES_MAX * (0.5 - 0.5 * Math.cos((Math.PI * u) / PH_T_IDA));
    if (u <= PH_T_IDA + PH_T_PAUSA1) return PH_MES_MAX;
    if (u <= PH_T_IDA + PH_T_PAUSA1 + PH_T_VUELTA) {
      const w = (u - PH_T_IDA - PH_T_PAUSA1) / PH_T_VUELTA;
      return PH_MES_MAX * (0.5 + 0.5 * Math.cos(Math.PI * w));
    }
    return 0;
  }

  let mesActual = PH_MES_INI;
  let objetivo = mesActual;
  let ultimaZ = -1;
  let ultimoMesAguja = -1;
  let ultimoMesAria = -1;
  let reloj = phRelojDeMes(PH_MES_INI);
  let cuadro = 0, previo = 0, recorrido = !quieto.matches, visible = false, espera = 0;

  function phDibujar(conAria) {
    const pct = phPctEn(mesActual);
    const zC = phZDePct(pct);
    if (Math.abs(zC - ultimaZ) > 0.01) {
      ultimaZ = zC;
      capaBajo.innerHTML = phBajoHtml(zC);
      nodoCarro.setAttribute("transform", translateAlong(PH_P, [0, 0, zC]));
      capaAlto.innerHTML = phAltoHtml(zC);
    }
    if (Math.abs(mesActual - ultimoMesAguja) > 0.005) {
      ultimoMesAguja = mesActual;
      nodoAguja.setAttribute("d", phAguja(mesActual));
    }
    const mesRed = phLimitar(Math.round(mesActual), 0, PH_MES_MAX);
    const texto = phTextoDe(mesRed);
    if (lectura.textContent !== texto) lectura.textContent = texto;
    if (conAria && mesRed !== ultimoMesAria) {
      ultimoMesAria = mesRed;
      escenario.setAttribute("aria-valuenow", String(mesRed));
      escenario.setAttribute("aria-valuetext", texto);
    }
  }

  function phPaso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    const calma = quieto.matches;
    if (recorrido) {
      reloj += dt;
      objetivo = phTourEn(reloj);
      mesActual = calma ? objetivo : mesActual + (objetivo - mesActual) * (1 - Math.exp(-dt / 0.18));
    } else {
      mesActual = calma ? objetivo : mesActual + (objetivo - mesActual) * (1 - Math.exp(-dt / 0.22));
    }
    if (Math.abs(objetivo - mesActual) < 0.01) mesActual = objetivo;
    phDibujar(!recorrido);
    const enReposo = !recorrido && mesActual === objetivo;
    cuadro = visible && !enReposo ? requestAnimationFrame(phPaso) : 0;
  }

  const arrancar = () => {
    if (!cuadro && visible) {
      previo = 0;
      cuadro = requestAnimationFrame(phPaso);
    }
  };

  const moverA = (nuevoMes) => {
    recorrido = false;
    objetivo = phLimitar(nuevoMes, 0, PH_MES_MAX);
    clearTimeout(espera);
    espera = setTimeout(() => {
      recorrido = !quieto.matches;
      reloj = phRelojDeMes(mesActual);
      arrancar();
    }, 3600);
    arrancar();
  };

  new IntersectionObserver(
    (entradas) => {
      visible = entradas[entradas.length - 1].isIntersecting;
      if (visible) arrancar();
    },
    { rootMargin: "120px 0px" }
  ).observe(escenario);

  const mesDePuntero = (evento) => {
    const caja = lienzo.getBoundingClientRect();
    const frac = phLimitar(((evento.clientX - caja.left) / caja.width - 0.14) / 0.72, 0, 1);
    return frac * PH_MES_MAX;
  };

  escenario.addEventListener("pointermove", (evento) => moverA(mesDePuntero(evento)));
  escenario.addEventListener("pointerdown", (evento) => moverA(mesDePuntero(evento)));
  escenario.addEventListener("pointerleave", () => moverA(objetivo));

  escenario.addEventListener("keydown", (evento) => {
    const baseMes = recorrido ? Math.round(mesActual) : Math.round(objetivo);
    const paso = evento.shiftKey ? 12 : 1;
    let destino = null;
    if (evento.key === "ArrowRight") destino = baseMes + paso;
    else if (evento.key === "ArrowLeft") destino = baseMes - paso;
    else if (evento.key === "ArrowUp") destino = baseMes + 12;
    else if (evento.key === "ArrowDown") destino = baseMes - 12;
    else if (evento.key === "Home") destino = 0;
    else if (evento.key === "End") destino = PH_MES_MAX;
    if (destino === null) return;
    evento.preventDefault();
    moverA(destino);
  });

  phDibujar(true);
})();
`;

const titulo = "PHY-03 · Banco de ensayo de resortes";
const cuerpo = k.plateHtml({
  fig: "Fig PHY-03",
  title: "Banco de ensayo de resortes",
  hint: "Mueve el cursor · flechas",
  readout: formatoLectura(MES_INICIAL),
  keys: [
    { mark: "lit", label: "Carro móvil: porcentaje del desvío que queda en cada mes" },
    { mark: "raised", label: "Resorte y amortiguador: el resorte devuelve al centro y el aceite frena la vuelta" },
    { mark: "edge", label: `Papel: tasa interbancaria real del BCRP (${fechaIni} a ${fechaFin}) y su centro en ${eqTexto}%` },
  ],
  caption: `Banco de ensayo de resortes aplicado a la tasa interbancaria del BCRP (${fechaIni} a ${fechaFin}, ${N_SERIE} meses). El carro sube y baja por dos postes según cuánto queda de un desvío tras cada mes, mientras la aguja del dial marca el tiempo transcurrido y el tope fijo en 50 señala la mitad. Debajo del carro, el resorte tira de vuelta hacia el centro y el amortiguador con aceite frena el regreso; por la inercia de los primeros meses, el carro supera 100% hasta ${picoPct}% en el mes ${MES_PICO} antes de bajar. Sobre la base se ve la serie real y su centro en ${eqTexto}%. La tasa tarda ${vmTexto} meses en cerrar la mitad de un desvío, con un intervalo de ${icMinTexto} a ${icMaxTexto} meses.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Banco de ensayo de resortes: flechas izquierda y derecha cambian de mes, arriba y abajo saltan un año" aria-valuemin="0" aria-valuemax="${MES_MAX}" aria-valuenow="${MES_INICIAL}" aria-valuetext="${formatoLectura(MES_INICIAL)}">${svg}</div>`,
});

guardar("PHY-03", { titulo, cuerpo, live });
