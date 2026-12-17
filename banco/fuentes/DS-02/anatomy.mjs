import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;

const corrida = celda("DS-02", "pbi_mensual");
const { datos, metricas } = corrida;

const FECHAS = datos.fechas.map((f) => f.slice(0, 7));
const SERIE = datos.serie;
const N_MESES = FECHAS.length;
const idxFecha = new Map(datos.fechas.map((f, i) => [f, i]));
const QUIEBRES = datos.fechas_quiebre.map((f) => idxFecha.get(f));
const TRAMOS = datos.tramos.map((t, i) => ({
  num: i + 1,
  i0: idxFecha.get(t.inicio),
  i1: idxFecha.get(t.fin),
  media: t.media,
  n: t.n,
}));
const BIC = Number(metricas["Penalidad BIC"]);
const DIAL_MAX = 50;

// Planos principales en unidades de mundo (x: tiempo, y: ancho, z: altura)
const BASE = { x: -152, y: -56, w: 304, d: 112, r: 8 };
const BASE_H = 12;
const PATA_H = 5;

const MESA = { x: -138, y: -28, w: 216, d: 54, r: 2.5 };
const MESA_H = 6;
const PAPEL = { x: -134, y: -24, w: 206, d: 46, r: 0.3 };
const PAPEL_H = 1.2;
const PAPEL_Z = MESA_H + PAPEL_H;
const PAPEL_X0 = -124;

const REGLETA_H = 2.0;
const REGLETA_D = 2.8;

const RIEL_X0 = -132;
const RIEL_X1 = 72;
const RIEL_H = 4;
const RIEL_T_Y = -40;
const RIEL_F_Y = 32;
const RIEL_D = 5;

const RES_T_Y = -31.5;
const RES_F_Y = 29.5;
const Z_ASIENTO = 10;
const CUCHILLA_H = 8;
const PORTA_H = 3;
const Z_PUENTE = 38;
const Z_BAJA = 7.4;
const Z_ALTA = 16.0;

const PEDESTAL = { x: 90, y: -28, w: 54, d: 52, r: 3 };
const PED_H = 14;
const POSTE = [98, -2];
const POSTE_TOP = 64;
const ABRAZ_Z = 44;
const DIAL = [124, -2];
const DIAL_R = 17.5;
const DIAL_Z = 44;
const DIAL_H = 8;
const DIAL_TOP = DIAL_Z + DIAL_H;
const DIAL_PISTA = 12.3;

const V_MIN = Math.floor(Math.min(...SERIE) / 4) * 4 - 4;
const V_MAX = Math.ceil(Math.max(...SERIE) / 4) * 4 + 4;
const xMes = (i) => PAPEL_X0 + i;
const yValor = (v) => PAPEL.y + 3 + ((V_MAX - v) / (V_MAX - V_MIN)) * (PAPEL.d - 6);

const X_QUIEBRES = QUIEBRES.map(xMes);
const REGLETAS = TRAMOS.map((t, i) => {
  const x0 = i === 0 ? xMes(0) + 1.0 : xMes(t.i0) + 0.9;
  const x1 = i === TRAMOS.length - 1 ? xMes(N_MESES - 1) - 1.0 : xMes(t.i1 + 1) - 0.9;
  return { ...t, x0, x1, y: yValor(t.media) };
});

const cuchillaZEn = (cx) => {
  let dMin = Infinity;
  for (let i = 0; i < X_QUIEBRES.length; i++) {
    const d = Math.abs(cx - X_QUIEBRES[i]);
    if (d < dMin) dMin = d;
  }
  return Z_BAJA + (Z_ALTA - Z_BAJA) * (1 - Math.exp(-(dMin * dMin) / 0.55));
};

const P = k.fitProjection(
  [
    ...k.boxCorners(BASE, -BASE_H - PATA_H, 0),
    [PAPEL_X0, -40, 50],
    [PAPEL_X0 + N_MESES - 1, 38, 50],
    [POSTE[0], POSTE[1], POSTE_TOP + 2],
    [DIAL[0] + DIAL_R + 7, DIAL[1], DIAL_TOP + 2],
  ],
  ANCHO,
  ALTO,
  { pad: 36, azimuth: 52, elevation: 30 },
);

const en = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const porProf = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function resorteVertical(cx, cy, z0, z1, radio, vueltas, porVuelta = 16) {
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
    const visible = nx * cosA + ny * sinA > 0;
    if (cerca === null) cerca = visible;
    if (visible !== cerca) {
      tramo.push(p);
      (cerca ? frente : atras).push(k.pathOf(tramo));
      tramo = [p];
      cerca = visible;
      continue;
    }
    tramo.push(p);
  }
  if (tramo.length > 1) (cerca ? frente : atras).push(k.pathOf(tramo));
  return { back: atras.join(""), front: frente.join("") };
}

function agujaEn(valor) {
  const ang = (valor / DIAL_MAX) * Math.PI * 2;
  const [x, y] = DIAL;
  return k.lineOnTop(
    [x - Math.sin(ang) * 3.0, y + Math.cos(ang) * 3.0],
    [x + Math.sin(ang) * DIAL_PISTA, y - Math.cos(ang) * DIAL_PISTA],
    DIAL_TOP + 0.2,
    P,
  );
}

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -BASE_H - PATA_H, BASE_H, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 24))) {
    out.push(S(k.cylinder(x, y, 7, -BASE_H - PATA_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.2, -BASE_H - PATA_H + 1.6, PATA_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, -BASE_H, BASE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 5), 0, P), { tone: "lo" }));

  const tornillos = k.corners(BASE, 10);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(tornillos.map(([x, y]) => en([x, y, 0])), { size: 0.5 }));

  // Regla frontal alineada a los trimestres y anos reales (3 meses menor, 12 meses mayor)
  const regla = { x: PAPEL_X0 - 4, y: 42, w: N_MESES + 7, d: 7.5, r: 1 };
  out.push(S(k.slabOf(regla, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  const marcas = k.topTicks(PAPEL_X0, PAPEL_X0 + N_MESES - 1, 3, 4, regla.y, 0.7, [2.0, 3.8], P);
  out.push(L(marcas.minor, { tone: "lo" }), L(marcas.major, { tone: "mid" }));
  out.push(D([en([regla.x + 2, regla.y + 3.8, 0.7]), en([regla.x + regla.w - 2, regla.y + 3.8, 0.7])], { size: 0.45 }));

  // Placa de rotulo en la esquina frontal derecha
  const placa = { x: 86, y: 40, w: 54, d: 9.5, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.9, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(placa, 1.5), 0.9, P, 4), { tone: "faint" }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 3.0], [placa.x + 36, placa.y + 3.0], 0.9, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 5.0], [placa.x + 44, placa.y + 5.0], 0.9, P), { tone: "lo", free: true }));
  out.push(L(k.lineOnTop([placa.x + 5, placa.y + 7.0], [placa.x + 28, placa.y + 7.0], 0.9, P), { tone: "lo", free: true }));
  out.push(D([en([placa.x + 2.5, placa.y + 4.8, 0.9]), en([placa.x + placa.w - 2.5, placa.y + 4.8, 0.9])], { size: 0.45 }));
  return out.join("");
}

function riel(y, incluirTopeDer) {
  const out = [];
  out.push(S(k.slabOf({ x: RIEL_X0 - 5, y: y - 1, w: 5, d: RIEL_D + 2, r: 1.2 }, 0, 8, P, 3, 0.4), { tone: "mid" }));
  out.push(D([en([RIEL_X0 - 2.5, y + 1, 8]), en([RIEL_X0 - 2.5, y + RIEL_D - 1, 8])], { size: 0.4 }));
  out.push(S(k.slabOf({ x: RIEL_X0, y, w: RIEL_X1 - RIEL_X0, d: RIEL_D, r: 1 }, 0, RIEL_H, P, 3, 0.4), { tone: "mid" }));
  out.push(D([RIEL_X0 + 8, 0, RIEL_X1 - 8].map((x) => en([x, y + RIEL_D / 2, RIEL_H])), { size: 0.4 }));
  if (incluirTopeDer) out.push(topeDerecho(y));
  return out.join("");
}

function topeDerecho(y) {
  const out = [];
  out.push(S(k.slabOf({ x: RIEL_X1, y: y - 1, w: 5, d: RIEL_D + 2, r: 1.2 }, 0, 8, P, 3, 0.4), { tone: "mid" }));
  out.push(D([en([RIEL_X1 + 2.5, y + 1, 8]), en([RIEL_X1 + 2.5, y + RIEL_D - 1, 8])], { size: 0.4 }));
  return out.join("");
}

function prensaPapel(x) {
  const out = [];
  out.push(S(k.slabOf({ x, y: PAPEL.y - 2, w: 5, d: PAPEL.d + 4, r: 1 }, PAPEL_Z, 3.8, P, 3, 0.4), { tone: "mid" }));
  for (const py of [PAPEL.y + 6, PAPEL.y + PAPEL.d - 6]) {
    out.push(S(k.cylinder(x + 2.5, py, 2.8, PAPEL_Z + 3.8, 3.8, P, 24), { tone: "mid" }));
    out.push(L(k.knurl(x + 2.5, py, 2.8, PAPEL_Z + 3.8, PAPEL_Z + 7.6, 18, P, 0.2), { tone: "lo" }));
    out.push(D([en([x + 2.5, py, PAPEL_Z + 7.6])], { size: 0.45, tone: "hi" }));
  }
  return out.join("");
}

function mesaYPapel() {
  const out = [];
  out.push(S(k.slabOf(MESA, 0, MESA_H, P, 5, 0.6), { tone: "mid" }));
  out.push(S(k.slabOf(PAPEL, MESA_H, PAPEL_H, P, 3, 0), { tone: "mid", crease: "faint" }));

  // Margenes de inicio y fin de datos (de borde a borde del papel)
  const xIni = xMes(0);
  const xFin = xMes(N_MESES - 1);
  out.push(L(k.lineOnTop([xIni, PAPEL.y], [xIni, PAPEL.y + PAPEL.d], PAPEL_Z, P), { tone: "faint" }));
  out.push(L(k.lineOnTop([xFin, PAPEL.y], [xFin, PAPEL.y + PAPEL.d], PAPEL_Z, P), { tone: "faint" }));

  // Linea de referencia 0% (de margen a margen)
  const yCero = yValor(0);
  out.push(L(k.lineOnTop([xIni, yCero], [xFin, yCero], PAPEL_Z, P), { tone: "lo", dashed: true }));

  // Cortes de guillotina en cada fecha real de quiebre (de borde a borde del papel)
  const cortes = X_QUIEBRES.map((xq) => k.lineOnTop([xq, PAPEL.y], [xq, PAPEL.y + PAPEL.d], PAPEL_Z, P)).join("");
  out.push(L(cortes, { tone: "mid" }));

  // Trazo real de la serie del PBI mensual sobre el papel
  const ptsSerie = SERIE.map((v, i) => [xMes(i), yValor(v)]);
  out.push(L(k.onTop(ptsSerie, PAPEL_Z, P), { tone: "hi" }));
  out.push(D([en([xIni, yValor(SERIE[0]), PAPEL_Z]), en([xFin, yValor(SERIE[N_MESES - 1]), PAPEL_Z])], { size: 0.6, tone: "hi" }));

  // Prensapapel izquierdo (detras del carro)
  out.push(prensaPapel(-136));
  return out.join("");
}

function regletaHtml(r, idx) {
  const plan = { x: r.x0, y: r.y - REGLETA_D / 2, w: r.x1 - r.x0, d: REGLETA_D, r: 0.5 };
  const s = S(k.slabOf(plan, PAPEL_Z, REGLETA_H, P, 3, 0.3), { tone: "hi", crease: "lo" });
  const puntos = plan.w >= 8
    ? D([en([r.x0 + 1.4, r.y, PAPEL_Z + REGLETA_H]), en([r.x1 - 1.4, r.y, PAPEL_Z + REGLETA_H])], { size: 0.4, tone: "mid" })
    : D([en([(r.x0 + r.x1) / 2, r.y, PAPEL_Z + REGLETA_H])], { size: 0.4, tone: "mid" });
  return `<g data-regleta="${idx}">${s}${puntos}</g>`;
}

function cuchillaHtml() {
  const plan = { x: -0.5, y: PAPEL.y, w: 1.0, d: PAPEL.d, r: 0.2 };
  return S(k.slabOf(plan, 0, CUCHILLA_H, P, 2, 0.25), { tone: "hi", crease: "lo", lit: true });
}

function carroTrasero(zCuchilla) {
  const zPorta = zCuchilla + CUCHILLA_H;
  const res = resorteVertical(0, RES_T_Y, Z_ASIENTO, zPorta, 1.9, 5);
  const out = [];
  out.push(S(k.slabOf({ x: -5, y: RIEL_T_Y - 1, w: 10, d: RIEL_D + 2, r: 1.5 }, RIEL_H - 0.4, 5, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: -3.2, y: RIEL_T_Y, w: 6.4, d: 6, r: 1.2 }, RIEL_H + 4.6, Z_PUENTE - (RIEL_H + 4.6), P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: -3.6, y: RIEL_T_Y + 6, w: 7.2, d: 5, r: 1 }, RIEL_H, 5, P, 3, 0.3), { tone: "mid" }));
  out.push(S(k.cylinder(0, RES_T_Y, 2.0, 9, 1, P, 20), { tone: "lo" }));
  out.push(L(res.back, { tone: "lo", className: "ds-res-tb" }));
  out.push(`<g data-part="barra-ti">${S(k.cylinder(0, RES_T_Y, 1.0, Z_ASIENTO, zPorta - Z_ASIENTO, P, 16), { tone: "mid", crease: "none" })}</g>`);
  out.push(L(res.front, { tone: "mid", className: "ds-res-tf" }));
  return out.join("");
}

function carroFrente(zCuchilla) {
  const zPorta = zCuchilla + CUCHILLA_H;
  const res = resorteVertical(0, RES_F_Y, Z_ASIENTO, zPorta, 1.9, 5);
  const out = [];

  // Repisa interior, asiento, resorte y barra guia inferior frontal (detras del buje frontal)
  out.push(S(k.slabOf({ x: -3.6, y: 27, w: 7.2, d: 4.5, r: 1 }, RIEL_H, 5, P, 3, 0.3), { tone: "mid" }));
  out.push(S(k.cylinder(0, RES_F_Y, 2.0, 9, 1, P, 20), { tone: "lo" }));
  out.push(L(res.back, { tone: "lo", className: "ds-res-fb" }));
  out.push(`<g data-part="barra-fi">${S(k.cylinder(0, RES_F_Y, 1.0, Z_ASIENTO, zPorta - Z_ASIENTO, P, 16), { tone: "mid", crease: "none" })}</g>`);
  out.push(L(res.front, { tone: "mid", className: "ds-res-ff" }));

  // Portacuchilla movil (apoya sobre los dos resortes y sujeta la cuchilla por arriba)
  const portaPlan = { x: -2.4, y: -33.8, w: 4.8, d: 65.6, r: 1 };
  const portaSvg = S(k.slabOf(portaPlan, CUCHILLA_H, PORTA_H, P, 3, 0.4), { tone: "mid" }) +
    D([en([0, -26, CUCHILLA_H + PORTA_H]), en([0, 0, CUCHILLA_H + PORTA_H]), en([0, 24, CUCHILLA_H + PORTA_H])], { size: 0.4, tone: "lo" });
  out.push(`<g data-part="portacuchilla" transform="${k.translateAlong(P, [0, 0, zCuchilla])}">${portaSvg}</g>`);

  // Barras guia superiores (desde la cara superior del portacuchilla hasta el puente)
  const zSup = zPorta + PORTA_H;
  out.push(`<g data-part="barra-ts">${S(k.cylinder(0, RES_T_Y, 1.0, zSup, Z_PUENTE - zSup, P, 16), { tone: "mid", crease: "none" })}</g>`);
  out.push(`<g data-part="barra-fs">${S(k.cylinder(0, RES_F_Y, 1.0, zSup, Z_PUENTE - zSup, P, 16), { tone: "mid", crease: "none" })}</g>`);

  // Buje y columna frontales (delante del portacuchilla y del resorte frontal)
  out.push(S(k.slabOf({ x: -5, y: RIEL_F_Y - 1, w: 10, d: RIEL_D + 2, r: 1.5 }, RIEL_H - 0.4, 5, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: -3.2, y: RIEL_F_Y - 0.2, w: 6.4, d: 6, r: 1.2 }, RIEL_H + 4.6, Z_PUENTE - (RIEL_H + 4.6), P, 3, 0.4), { tone: "mid" }));

  // Puente superior que une ambas columnas
  const puente = { x: -3.6, y: RIEL_T_Y, w: 7.2, d: RIEL_F_Y + 5.8 - RIEL_T_Y, r: 1.4 };
  out.push(S(k.slabOf(puente, Z_PUENTE, 5, P, 4, 0.6), { tone: "mid" }));
  out.push(D([en([0, RIEL_T_Y + 3, Z_PUENTE + 5]), en([0, RIEL_F_Y + 3, Z_PUENTE + 5])], { size: 0.45 }));

  // Remates de guias y actuador central sobre el puente
  out.push(S(k.cylinder(0, RES_T_Y, 2.2, Z_PUENTE + 5, 1.6, P, 20), { tone: "mid" }));
  out.push(S(k.cylinder(0, -1, 5.0, Z_PUENTE + 5, 3.4, P, 28, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(0, -1, 3.6, Z_PUENTE + 8.4, 3.6, P, 24), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(0, -1, 3.6, Z_PUENTE + 8.4, Z_PUENTE + 12.0, 22, P, 0.2), { tone: "lo" }));
  out.push(D([en([0, -1, Z_PUENTE + 12.0])], { size: 0.5, tone: "hi" }));
  out.push(S(k.cylinder(0, RES_F_Y, 2.2, Z_PUENTE + 5, 1.6, P, 20), { tone: "mid" }));

  // Indice de lectura sobre la regla y perilla de avance manual
  out.push(S(k.slabOf({ x: -1.1, y: RIEL_F_Y + RIEL_D + 1, w: 2.2, d: 4.2, r: 0.4 }, 3.6, 1.6, P, 2), { tone: "hi", crease: "lo" }));
  out.push(S(k.slabOf({ x: 1.8, y: RIEL_F_Y + RIEL_D + 0.5, w: 2.6, d: 3.2, r: 0.6 }, 4.2, 2.8, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(3.1, RIEL_F_Y + RIEL_D + 4.4, 2.8, 3.2, 4.4, P, 22), { tone: "mid" }));
  out.push(L(k.knurl(3.1, RIEL_F_Y + RIEL_D + 4.4, 2.8, 3.2, 7.6, 18, P, 0.2), { tone: "lo" }));
  out.push(D([en([3.1, RIEL_F_Y + RIEL_D + 4.4, 7.6])], { size: 0.45, tone: "hi" }));
  return out.join("");
}

function balanzaBic() {
  const out = [];
  // Pedestal escalonado
  out.push(S(k.slabOf(PEDESTAL, 0, 8, P, 5, 0.6), { tone: "mid" }));
  const sup = k.insetPlan(PEDESTAL, 1.2);
  out.push(S(k.slabOf(sup, 8, PED_H - 8, P, 5, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PEDESTAL, 3.5), PED_H, P, 4), { tone: "faint" }));
  out.push(D(k.corners(PEDESTAL, 5.5).map(([x, y]) => en([x, y, PED_H])), { size: 0.45 }));

  // Poste vertical, abrazadera, brazo y tornillo moleteado
  const [px, py] = POSTE;
  out.push(S(k.cylinder(px, py, 4.6, PED_H, 3.6, P, 28), { tone: "mid" }));
  const costPoste = [26, 35].map((z) => k.sideArc(px, py, 2.8, z, P, 16)).join("");
  out.push(S(k.cylinder(px, py, 2.8, PED_H + 3.6, ABRAZ_Z - (PED_H + 3.6), P, 24), { tone: "mid", crease: "none", inner: L(costPoste, { tone: "faint" }) }));
  const abraz = { x: px - 6, y: py - 6, w: 12, d: 12, r: 2 };
  out.push(S(k.slabOf(abraz, ABRAZ_Z, 10, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(px, py, 2.8, ABRAZ_Z + 10, POSTE_TOP - (ABRAZ_Z + 10), P, 24), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(px, py, 3.5, POSTE_TOP, 2, P, 24), { tone: "mid" }));

  const brazo = { x: px + 6, y: py - 2.6, w: DIAL[0] - DIAL_R - (px + 6) + 2, d: 5.2, r: 1.5 };
  out.push(S(k.slabOf(brazo, ABRAZ_Z + 3, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(D([en([brazo.x + 2.5, py, ABRAZ_Z + 7])], { size: 0.45 }));

  // Tornillo de sujecion en la cara frontal de la abrazadera
  out.push(S(k.slabOf({ x: px - 1.3, y: abraz.y + abraz.d, w: 2.6, d: 3, r: 0.7 }, ABRAZ_Z + 3, 3.6, P, 2), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(px, abraz.y + abraz.d + 4.2, 2.5, ABRAZ_Z + 2.4, 4.4, P, 20), { tone: "mid" }));
  out.push(L(k.knurl(px, abraz.y + abraz.d + 4.2, 2.5, ABRAZ_Z + 2.4, ABRAZ_Z + 6.8, 16, P, 0.15), { tone: "lo" }));

  // Perilla de ajuste sobre el frente del pedestal
  const per = [100, 15];
  out.push(S(k.cylinder(per[0], per[1], 5.0, PED_H, 4, P, 32), { tone: "mid" }));
  out.push(L(k.knurl(per[0], per[1], 5.0, PED_H, PED_H + 4, 30, P, 0.2), { tone: "lo" }));
  out.push(L(k.lineOnTop([per[0], per[1]], [per[0] + 5.0, per[1]], PED_H + 4, P), { tone: "hi" }));
  out.push(D([en([per[0], per[1], PED_H + 4])], { size: 0.55, tone: "hi" }));

  // Balanza de resorte vertical con contrapeso calibrado al BIC
  const [dx, dy] = DIAL;
  out.push(S(k.cylinder(dx, dy, 7.2, PED_H, 2.0, P, 32), { tone: "lo" }));
  out.push(S(k.cylinder(dx, dy, 4.4, PED_H + 2.0, 2.0, P, 28), { tone: "mid" }));
  out.push(S(k.cylinder(dx, dy, 5.4, PED_H + 4.0, 6.0, P, 32, 0.4), { tone: "hi", crease: "lo", inner: L(k.sideArc(dx, dy, 5.4, PED_H + 7.0, P, 24), { tone: "faint" }) }));
  const zRes0 = PED_H + 10.0;
  const zRes1 = DIAL_Z - 6.0;
  out.push(L(k.ring(dx, dy, 3.4, zRes0, P, 28), { tone: "lo" }));
  const resBic = resorteVertical(dx, dy, zRes0, zRes1, 3.4, 6);
  out.push(L(resBic.back, { tone: "lo" }));
  out.push(S(k.cylinder(dx, dy, 1.5, zRes0, zRes1 - zRes0 + 1, P, 18), { tone: "mid", crease: "none" }));
  out.push(L(resBic.front, { tone: "mid" }));
  out.push(S(k.cylinder(dx, dy, 3.4, zRes1, DIAL_Z - zRes1, P, 24), { tone: "mid", inner: L(k.sideArc(dx, dy, 3.4, zRes1 + 3, P, 18), { tone: "faint" }) }));

  // Oreja de montaje y caja del dial BIC
  out.push(S(k.slabOf({ x: dx - DIAL_R - 4, y: dy - 3.6, w: 6, d: 7.2, r: 1.4 }, DIAL_Z + 1, 5, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(dx, dy, DIAL_R, DIAL_Z, DIAL_H, P, 64, 0.7), { tone: "hi", crease: "lo", inner: L(k.sideArc(dx, dy, DIAL_R, DIAL_TOP - 3.0, P, 40), { tone: "faint" }) }));
  out.push(L(k.knurl(dx, dy, DIAL_R, DIAL_TOP - 3.0, DIAL_TOP, 72, P, 0.2), { tone: "lo" }));
  out.push(L(k.ring(dx, dy, DIAL_R - 2.0, DIAL_TOP, P, 64), { tone: "lo" }));
  const ticks = k.radialTicks(dx, dy, DIAL_R - 2.0, DIAL_MAX, 5, DIAL_TOP, [1.2, 2.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(L(k.ring(dx, dy, DIAL_PISTA, DIAL_TOP, P, 56), { tone: "faint" }));

  // Marca fija de la penalidad BIC sobre la escala del dial
  const angBic = (BIC / DIAL_MAX) * Math.PI * 2;
  const sx = Math.sin(angBic);
  const sy = -Math.cos(angBic);
  out.push(L(k.lineOnTop([dx + sx * DIAL_PISTA, dy + sy * DIAL_PISTA], [dx + sx * (DIAL_R - 2.0), dy + sy * (DIAL_R - 2.0)], DIAL_TOP + 0.1, P), { tone: "hi" }));

  // Corona de calibracion en el costado +x del dial
  out.push(S(k.slabOf({ x: dx + DIAL_R - 1, y: dy - 2.2, w: 4.5, d: 4.4, r: 1.0 }, DIAL_Z + 1.8, 4.4, P, 3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: dx + DIAL_R + 3.2, y: dy - 3.0, w: 2.6, d: 6.0, r: 1.0 }, DIAL_Z + 1.0, 6.0, P, 3), { tone: "mid" }));

  out.push(L(k.ring(dx, dy, 1.6, DIAL_TOP, P, 16), { tone: "mid" }));
  out.push(k.faceTextSvg(k.topMatrix([dx, dy + 6.5], DIAL_TOP, P, "x"), `BIC ${BIC.toFixed(1)}`, { size: 2.2, tone: "lo", anchor: "middle" }));
  return out.join("");
}

const MES_INICIAL = QUIEBRES[1] ?? 0;
const CX_INICIAL = xMes(MES_INICIAL);
const Z_INICIAL = cuchillaZEn(CX_INICIAL);

const tramoDeMes = (m) => TRAMOS.find((t) => m >= t.i0 && m <= t.i1) || TRAMOS[0];
const formatoLectura = (m) => {
  const t = tramoDeMes(m);
  const signo = t.media >= 0 ? "+" : "";
  const esCorte = QUIEBRES.includes(m);
  return `${FECHAS[m]} · tramo ${t.num} de ${TRAMOS.length} · media ${signo}${t.media.toFixed(1)}%${esCorte ? " · corte" : ""}`;
};

const capaCorteInicial = [
  ...REGLETAS.map((r, i) => ({ r, i })).filter(({ r }) => r.x0 <= CX_INICIAL).map(({ r, i }) => regletaHtml(r, i)),
  `<g data-part="cuchilla" transform="${k.translateAlong(P, [CX_INICIAL, 0, Z_INICIAL])}">${cuchillaHtml()}</g>`,
  ...REGLETAS.map((r, i) => ({ r, i })).filter(({ r }) => r.x0 > CX_INICIAL).map(({ r, i }) => regletaHtml(r, i)),
].join("");

const svg = k.figureSvg({
  width: ANCHO,
  height: ALTO,
  label:
    `Registrador de papel con guillotina sobre la variación interanual del PBI mensual (${FECHAS[0]} a ${FECHAS[N_MESES - 1]}). Un carro con cuchilla recorre los meses sobre dos rieles, baja en los ${QUIEBRES.length} quiebres detectados y separa ${TRAMOS.length} regletas a la altura de la media de cada tramo; la balanza lateral muestra la penalidad BIC de ${BIC.toFixed(2)}.`,
  body: [
    base(),
    riel(RIEL_T_Y, false),
    `<g data-part="carro-trasero" transform="${k.translateAlong(P, [CX_INICIAL, 0, 0])}">${carroTrasero(Z_INICIAL)}</g>`,
    topeDerecho(RIEL_T_Y),
    mesaYPapel(),
    `<g data-layer="corte">${capaCorteInicial}</g>`,
    prensaPapel(71),
    riel(RIEL_F_Y, false),
    `<g data-part="carro-frente" transform="${k.translateAlong(P, [CX_INICIAL, 0, 0])}">${carroFrente(Z_INICIAL)}</g>`,
    topeDerecho(RIEL_F_Y),
    balanzaBic(),
    `<path data-part="aguja" class="iso-line" data-tone="hi" data-free="start" d="${agujaEn(BIC)}" style="stroke-width:1.05"/>`,
  ],
});

const sxIni = k.iso([xMes(0), 0, PAPEL_Z], P)[0] / ANCHO;
const sxFin = k.iso([xMes(N_MESES - 1), 0, PAPEL_Z], P)[0] / ANCHO;

const PARADAS = [
  Math.round((TRAMOS[0].i0 + TRAMOS[0].i1) / 2),
  QUIEBRES[0],
  Math.round((TRAMOS[1].i0 + TRAMOS[1].i1) / 2),
  QUIEBRES[1],
  Math.min(TRAMOS[2].i1, TRAMOS[2].i0 + 1),
  QUIEBRES[3],
  Math.round((TRAMOS[4].i0 + TRAMOS[4].i1) / 2),
  QUIEBRES[5],
  QUIEBRES[6],
  Math.round((TRAMOS[TRAMOS.length - 1].i0 + TRAMOS[TRAMOS.length - 1].i1) / 2),
].filter((m) => Number.isInteger(m) && m >= 0 && m < N_MESES);

const live = `
(() => {
  const DS_P = ${JSON.stringify(P)};
  const DS_FECHAS = ${JSON.stringify(FECHAS)};
  const DS_TRAMOS = ${JSON.stringify(TRAMOS.map(({ num, i0, i1, media }) => ({ num, i0, i1, media })))};
  const DS_QUIEBRES = ${JSON.stringify(QUIEBRES)};
  const DS_X_QUIEBRES = ${JSON.stringify(X_QUIEBRES)};
  const DS_REG_X0 = ${JSON.stringify(REGLETAS.map((r) => r.x0))};
  const DS_PARADAS = ${JSON.stringify(PARADAS)};
  const DS_X0 = ${PAPEL_X0}, DS_N = ${N_MESES}, DS_BIC = ${BIC}, DS_DIAL_MAX = ${DIAL_MAX};
  const DS_DIAL = ${JSON.stringify(DIAL)}, DS_DIAL_TOP = ${DIAL_TOP}, DS_DIAL_PISTA = ${DIAL_PISTA};
  const DS_RES_T_Y = ${RES_T_Y}, DS_RES_F_Y = ${RES_F_Y}, DS_Z_ASIENTO = ${Z_ASIENTO};
  const DS_CUCHILLA_H = ${CUCHILLA_H}, DS_PORTA_H = ${PORTA_H}, DS_Z_PUENTE = ${Z_PUENTE};
  const DS_Z_BAJA = ${Z_BAJA}, DS_Z_ALTA = ${Z_ALTA};
  const DS_FRAC_INI = ${Number(sxIni.toFixed(4))}, DS_FRAC_FIN = ${Number(sxFin.toFixed(4))};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const carroT = lienzo.querySelector('[data-part="carro-trasero"]');
  const carroF = lienzo.querySelector('[data-part="carro-frente"]');
  const nodoCuchilla = lienzo.querySelector('[data-part="cuchilla"]');
  const nodoPorta = lienzo.querySelector('[data-part="portacuchilla"]');
  const capaCorte = lienzo.querySelector('[data-layer="corte"]');
  const nodosReg = Array.from(capaCorte.querySelectorAll("[data-regleta]"));
  const resTb = lienzo.querySelector(".ds-res-tb");
  const resTf = lienzo.querySelector(".ds-res-tf");
  const resFb = lienzo.querySelector(".ds-res-fb");
  const resFf = lienzo.querySelector(".ds-res-ff");
  const barraTi = lienzo.querySelector('[data-part="barra-ti"]');
  const barraTs = lienzo.querySelector('[data-part="barra-ts"]');
  const barraFi = lienzo.querySelector('[data-part="barra-fi"]');
  const barraFs = lienzo.querySelector('[data-part="barra-fs"]');
  const nodoAguja = lienzo.querySelector('[data-part="aguja"]');
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");

  const dsLimitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const dsCuchillaZ = (cx) => {
    let dMin = Infinity;
    for (let i = 0; i < DS_X_QUIEBRES.length; i++) {
      const d = Math.abs(cx - DS_X_QUIEBRES[i]);
      if (d < dMin) dMin = d;
    }
    return DS_Z_BAJA + (DS_Z_ALTA - DS_Z_BAJA) * (1 - Math.exp(-(dMin * dMin) / 0.55));
  };

  function dsResorteV(cy, z0, z1) {
    const cam = cameraOf(DS_P);
    const a0 = Math.atan2(cam.sinA, cam.cosA) + Math.PI;
    const total = 80;
    const atras = [];
    const frente = [];
    let tramo = [];
    let cerca = null;
    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const ang = a0 + f * 5 * Math.PI * 2;
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      const z = z0 + (z1 - z0) * f;
      const p = iso([1.9 * nx, cy + 1.9 * ny, z], DS_P);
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

  function dsActualizarSolido(el, s) {
    const relleno = el.querySelector(".iso-fill");
    if (relleno) relleno.setAttribute("d", s.fill);
    const sombras = el.querySelectorAll(".iso-shade");
    for (let i = 0; i < sombras.length; i++) {
      sombras[i].setAttribute("d", s.shades[Number(sombras[i].dataset.shade)] || "");
    }
    const tapa = el.querySelector(".iso-top");
    if (tapa) tapa.setAttribute("d", s.top);
    const borde = el.querySelector(".iso-edge");
    if (borde) borde.setAttribute("d", s.outline);
  }

  function dsAguja(valor) {
    const ang = (valor / DS_DIAL_MAX) * Math.PI * 2;
    return lineOnTop(
      [DS_DIAL[0] - Math.sin(ang) * 3.0, DS_DIAL[1] + Math.cos(ang) * 3.0],
      [DS_DIAL[0] + Math.sin(ang) * DS_DIAL_PISTA, DS_DIAL[1] - Math.cos(ang) * DS_DIAL_PISTA],
      DS_DIAL_TOP + 0.2,
      DS_P
    );
  }

  function dsTramoDe(m) {
    for (let i = 0; i < DS_TRAMOS.length; i++) {
      if (m >= DS_TRAMOS[i].i0 && m <= DS_TRAMOS[i].i1) return DS_TRAMOS[i];
    }
    return DS_TRAMOS[0];
  }

  function dsTextoDe(m) {
    const t = dsTramoDe(m);
    const signo = t.media >= 0 ? "+" : "";
    const esCorte = DS_QUIEBRES.indexOf(m) >= 0;
    return DS_FECHAS[m] + " · tramo " + t.num + " de " + DS_TRAMOS.length + " · media " + signo + t.media.toFixed(1) + "%" + (esCorte ? " · corte" : "");
  }

  let mesActual = ${MES_INICIAL};
  let objetivo = mesActual;
  let agujaVal = DS_BIC;
  let agujaVel = 0;
  let ultimoQuiebre = DS_QUIEBRES.indexOf(mesActual);
  let ultimoOrden = -1;
  let ultimaZ = -1;
  let ultimoMesAria = -1;
  let cuadro = 0, previo = 0, reloj = 0, recorrido = !quieto.matches, visible = false, espera = 0;

  function dsDibujar(conAria) {
    const cx = DS_X0 + mesActual;
    const zCuchilla = dsCuchillaZ(cx);
    const tx = translateAlong(DS_P, [cx, 0, 0]);
    carroT.setAttribute("transform", tx);
    carroF.setAttribute("transform", tx);
    nodoCuchilla.setAttribute("transform", translateAlong(DS_P, [cx, 0, zCuchilla]));
    nodoPorta.setAttribute("transform", translateAlong(DS_P, [0, 0, zCuchilla]));

    let antes = 0;
    while (antes < DS_REG_X0.length && DS_REG_X0[antes] <= cx) antes++;
    if (antes !== ultimoOrden) {
      ultimoOrden = antes;
      if (antes < nodosReg.length) capaCorte.insertBefore(nodoCuchilla, nodosReg[antes]);
      else capaCorte.appendChild(nodoCuchilla);
    }

    if (Math.abs(zCuchilla - ultimaZ) > 0.005) {
      ultimaZ = zCuchilla;
      const zPorta = zCuchilla + DS_CUCHILLA_H;
      const zSup = zPorta + DS_PORTA_H;
      const rt = dsResorteV(DS_RES_T_Y, DS_Z_ASIENTO, zPorta);
      const rf = dsResorteV(DS_RES_F_Y, DS_Z_ASIENTO, zPorta);
      resTb.setAttribute("d", rt.back);
      resTf.setAttribute("d", rt.front);
      resFb.setAttribute("d", rf.back);
      resFf.setAttribute("d", rf.front);
      dsActualizarSolido(barraTi, cylinder(0, DS_RES_T_Y, 1.0, DS_Z_ASIENTO, zPorta - DS_Z_ASIENTO, DS_P, 16));
      dsActualizarSolido(barraFi, cylinder(0, DS_RES_F_Y, 1.0, DS_Z_ASIENTO, zPorta - DS_Z_ASIENTO, DS_P, 16));
      dsActualizarSolido(barraTs, cylinder(0, DS_RES_T_Y, 1.0, zSup, DS_Z_PUENTE - zSup, DS_P, 16));
      dsActualizarSolido(barraFs, cylinder(0, DS_RES_F_Y, 1.0, zSup, DS_Z_PUENTE - zSup, DS_P, 16));
    }

    nodoAguja.setAttribute("d", dsAguja(agujaVal));

    const mesRed = dsLimitar(Math.round(mesActual), 0, DS_N - 1);
    const texto = dsTextoDe(mesRed);
    if (lectura.textContent !== texto) lectura.textContent = texto;
    if (conAria && mesRed !== ultimoMesAria) {
      ultimoMesAria = mesRed;
      escenario.setAttribute("aria-valuenow", String(mesRed));
      escenario.setAttribute("aria-valuetext", texto);
    }
  }

  function dsPaso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    const calma = quieto.matches;
    if (recorrido) {
      reloj += dt;
      objetivo = DS_PARADAS[Math.floor(reloj / 2.6) % DS_PARADAS.length];
    }
    mesActual = calma ? objetivo : mesActual + (objetivo - mesActual) * (1 - Math.exp(-dt / 0.24));
    if (Math.abs(objetivo - mesActual) < 0.01) mesActual = objetivo;

    // Pulso breve de la balanza BIC al cruzar un corte real
    let quiebreCerca = -1;
    for (let i = 0; i < DS_QUIEBRES.length; i++) {
      if (Math.abs(mesActual - DS_QUIEBRES[i]) < 0.35) { quiebreCerca = i; break; }
    }
    if (quiebreCerca >= 0 && quiebreCerca !== ultimoQuiebre && !calma) {
      agujaVel += 30;
    }
    ultimoQuiebre = quiebreCerca;

    if (calma) {
      agujaVal = DS_BIC;
      agujaVel = 0;
    } else {
      for (let i = 0; i < 4; i++) {
        agujaVel += ((DS_BIC - agujaVal) * 180 - agujaVel * 14) * dt / 4;
        agujaVal += agujaVel * dt / 4;
      }
      if (Math.abs(DS_BIC - agujaVal) < 0.005 && Math.abs(agujaVel) < 0.005) {
        agujaVal = DS_BIC;
        agujaVel = 0;
      }
    }

    dsDibujar(!recorrido);
    const enReposo = !recorrido && mesActual === objetivo && agujaVel === 0 && agujaVal === DS_BIC;
    cuadro = visible && !enReposo ? requestAnimationFrame(dsPaso) : 0;
  }

  const arrancar = () => {
    if (!cuadro && visible) {
      previo = 0;
      cuadro = requestAnimationFrame(dsPaso);
    }
  };

  const moverA = (nuevoMes) => {
    recorrido = false;
    objetivo = dsLimitar(nuevoMes, 0, DS_N - 1);
    clearTimeout(espera);
    espera = setTimeout(() => {
      recorrido = !quieto.matches;
      reloj = 0;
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
    const frac = dsLimitar(((evento.clientX - caja.left) / caja.width - DS_FRAC_INI) / (DS_FRAC_FIN - DS_FRAC_INI), 0, 1);
    return frac * (DS_N - 1);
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
    else if (evento.key === "ArrowUp") {
      destino = DS_QUIEBRES.find((q) => q > baseMes);
      if (destino === undefined) destino = DS_QUIEBRES[DS_QUIEBRES.length - 1];
    } else if (evento.key === "ArrowDown") {
      for (let i = DS_QUIEBRES.length - 1; i >= 0; i--) {
        if (DS_QUIEBRES[i] < baseMes) { destino = DS_QUIEBRES[i]; break; }
      }
      if (destino === null) destino = DS_QUIEBRES[0];
    } else if (evento.key === "Home") destino = 0;
    else if (evento.key === "End") destino = DS_N - 1;
    if (destino === null) return;
    evento.preventDefault();
    moverA(destino);
  });

  dsDibujar(true);
})();
`;

const ultimoTramo = TRAMOS[TRAMOS.length - 1];
const mediaUltima = `${ultimoTramo.media >= 0 ? "+" : ""}${ultimoTramo.media.toFixed(1)}%`;
const ultimoQuiebre = String(metricas["Último quiebre"]).slice(0, 7);

const titulo = "DS-02 · Registrador de quiebres del PBI";
const cuerpo = k.plateHtml({
  fig: "Fig DS-02",
  title: "Registrador de quiebres",
  hint: "Mueve el cursor · flechas",
  readout: formatoLectura(MES_INICIAL),
  keys: [
    { mark: "lit", label: "Cuchilla: baja solo cuando separar ahorra más que el costo de cortar" },
    { mark: "raised", label: "Regletas: promedio de cada etapa estable entre dos cortes" },
    { mark: "edge", label: `Trazo en papel: variación interanual real del PBI (${FECHAS[0]} a ${FECHAS[N_MESES - 1]})` },
  ],
  caption: `Registrador de papel con guillotina sobre la variación interanual del PBI mensual (${FECHAS[0]} a ${FECHAS[N_MESES - 1]}, ${N_MESES} meses). Al recorrer los meses por los rieles, la cuchilla baja en cada cambio real de etapa y deja una regleta a la altura del promedio de ese tramo. La balanza lateral fija la penalidad BIC en ${BIC.toFixed(2)}, el ahorro mínimo exigido para justificar un corte. En esta corrida se hallaron ${QUIEBRES.length} quiebres y ${TRAMOS.length} tramos; el último corte fue en ${ultimoQuiebre} y desde entonces promedia ${mediaUltima}.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Registrador de quiebres del PBI: flechas izquierda y derecha recorren los meses, arriba y abajo saltan entre quiebres" aria-valuemin="0" aria-valuemax="${N_MESES - 1}" aria-valuenow="${MES_INICIAL}" aria-valuetext="${formatoLectura(MES_INICIAL)}">${svg}</div>`,
});

guardar("DS-02", { titulo, cuerpo, live });
