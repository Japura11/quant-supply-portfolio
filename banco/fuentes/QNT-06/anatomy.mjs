import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;

const { datos, metricas } = celda("QNT-06", "ipc_lima");
const ESCALAS = datos.escalas;
const FLUCT = datos.fluctuaciones;
const H = datos.pendiente;
const [AZAR_0, AZAR_1] = datos.intervalo_barajado;
const FECHAS = datos.fechas.map((f) => f.slice(0, 7));
const N = ESCALAS.length;

// Una unidad de logaritmo mide lo mismo en x (ventana) y en z (fluctuación):
// así la inclinación de la regla es H, sin deformar.
const LN = 62;
const PIV = [0, 22]; // pivote (x, z)
const X_1 = 48;
const xDe = (n) => X_1 + LN * (Math.log(n) - Math.log(ESCALAS[0]));
const X_N = xDe(ESCALAS[N - 1]);
const zRegla = (x) => PIV[1] + H * (x - PIV[0]);

// La regla tiene la pendiente del ajuste y sube lo justo para apoyar en la varilla más salida.
// Lo que le falta a cada varilla para tocarla es su distancia real al ajuste, y lo llena un resorte.
const residuos = ESCALAS.map((n, i) => Math.log(FLUCT[i]) - (datos.intercepto + H * Math.log(n)));
const RES_MAX = Math.max(...residuos);
const VARILLAS = ESCALAS.map((n, i) => {
  const x = xDe(n);
  return { n, x, z: zRegla(x) - LN * (RES_MAX - residuos[i]) };
});

const ANG = Math.atan(H);
const [C, SN] = [Math.cos(ANG), Math.sin(ANG)];
const enRegla = (u, v) => [PIV[0] + u * C - v * SN, PIV[1] + u * SN + v * C];
const U_FIN = (X_N + 12 - PIV[0]) / C;
const GROSOR = 8;

const BASE = { x: -22, y: -28, w: X_N + 46, d: 78, r: 8 };
const BASE_H = 12;
const PATA_H = 5;
const BLOQUE_H = 12;
const R_VARILLA = 1.5;
const RIEL_Y = 22;
const RIEL_H = 4;
const POSTE_Y = 25;
const Z_TUBO = 22;
const RADIO = 40;
const PLACA_Y = [6, 9];
const GUIA_X = X_N - 4;
const GUIA_TOPE = zRegla(GUIA_X) + 18;

const P = k.fitProjection(
  [
    ...k.boxCorners(BASE, -BASE_H - PATA_H, 0),
    [...enRegla(U_FIN, GROSOR + 3)].toSpliced(1, 0, 0),
    [GUIA_X, -13, GUIA_TOPE + 4],
  ],
  ANCHO,
  ALTO,
  { pad: 27, azimuth: 62, elevation: 32 },
);

const en = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const porProf = (pts) => [...pts].sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));

function envolvente(pts) {
  const orden = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const media = (lista) => {
    const h = [];
    for (const p of lista) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...media(orden), ...media(orden.reverse())];
}

/** Prisma convexo con perfil (x, z) antihorario, extruido en y: placas verticales, la regla y los ejes. */
function prismaY(perfil, y0, y1) {
  const { sinA, cosA, sinE, cosE } = k.cameraOf(P);
  const n = perfil.length;
  const frente = perfil.map(([x, z]) => en([x, y1, z]));
  const fondo = perfil.map(([x, z]) => en([x, y0, z]));
  const shades = [[], [], [], []];
  const top = [];
  const cubeta = (nx, ny) => Math.min(3, Math.max(0, Math.floor(((-nx * sinA + ny * cosA + 1) / 2) * 4)));
  shades[cubeta(0, 1)].push(k.pathOf(frente, true));
  const ve = perfil.map(([x, z], i) => {
    const [x2, z2] = perfil[(i + 1) % n];
    const largo = Math.hypot(x2 - x, z2 - z);
    const [nx, nz] = [(z2 - z) / largo, -(x2 - x) / largo];
    const visible = nx * cosA * cosE + nz * sinE > 1e-6;
    if (visible) {
      const j = (i + 1) % n;
      const cara = k.pathOf([frente[i], frente[j], fondo[j], fondo[i]], true);
      if (nz > 0.35) top.push(cara);
      else shades[cubeta(nx, 0)].push(cara);
    }
    return visible;
  });
  let crease = "";
  for (let i = 0; i < n; i++) {
    if (!ve[i] || ve[(i + n - 1) % n]) continue;
    const tramo = [frente[i]];
    for (let j = i; ve[j % n] && tramo.length <= n; j++) tramo.push(frente[(j + 1) % n]);
    crease += k.pathOf(tramo);
  }
  const contorno = k.pathOf(envolvente([...frente, ...fondo]), true);
  return { fill: contorno, outline: contorno, crease, top: top.join(""), shades: shades.map((s) => s.join("")) };
}
const circulo = (cx, cz, r, pasos = 28) =>
  Array.from({ length: pasos }, (_, i) => {
    const a = (i / pasos) * Math.PI * 2;
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
  });

function resorteVertical(cx, cy, z0, z1, radio, vueltas) {
  const { sinA, cosA } = k.cameraOf(P);
  const a0 = Math.atan2(sinA, cosA) + Math.PI;
  const total = Math.round(vueltas * 14);
  const partes = { atras: [], frente: [] };
  let tramo = [];
  let cerca = null;
  for (let i = 0; i <= total; i++) {
    const f = i / total;
    const ang = a0 + f * vueltas * Math.PI * 2;
    const p = en([cx + radio * Math.cos(ang), cy + radio * Math.sin(ang), z0 + (z1 - z0) * f]);
    const visible = Math.cos(ang) * cosA + Math.sin(ang) * sinA > 0;
    if (cerca === null) cerca = visible;
    tramo.push(p);
    if (visible !== cerca) {
      partes[cerca ? "frente" : "atras"].push(k.pathOf(tramo));
      tramo = [p];
      cerca = visible;
    }
  }
  if (tramo.length > 1) partes[cerca ? "frente" : "atras"].push(k.pathOf(tramo));
  return { back: partes.atras.join(""), front: partes.frente.join("") };
}

const REGLA_PISO = { x: X_1 - 6, y: 37, w: X_N - X_1 + 12, d: 7.5, r: 1 };

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -BASE_H - PATA_H, BASE_H, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -BASE_H - PATA_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.2, -BASE_H - PATA_H + 1.6, PATA_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, -BASE_H, BASE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 3), 0, P), { tone: "lo" }));
  const tornillos = k.corners(BASE, 8.5);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(tornillos.map(([x, y]) => en([x, y, 0])), { size: 0.5 }));

  // Regla del piso: una marca por ventana, en escala logarítmica
  const r = REGLA_PISO;
  out.push(S(k.slabOf(r, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  const marca = (v, largo) => k.lineOnTop([v.x, r.y], [v.x, r.y + largo], 0.7, P);
  const mayor = (v) => v.n === 12 || v.n === 24 || v.n === ESCALAS[0] || v.n === ESCALAS[N - 1];
  out.push(L(VARILLAS.filter((v) => !mayor(v)).map((v) => marca(v, 2.6)).join(""), { tone: "lo" }));
  out.push(L(VARILLAS.filter(mayor).map((v) => marca(v, 4.8)).join(""), { tone: "mid" }));
  out.push(D([en([r.x + 2, r.y + 3.8, 0.7]), en([r.x + r.w - 2, r.y + 3.8, 0.7])], { size: 0.45 }));

  // Placa de rótulo
  const placa = { x: -11, y: 25, w: 38, d: 12, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.9, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(placa, 1.5), 0.9, P, 4), { tone: "faint" }));
  for (const [dy, w] of [[3.8, 24], [6, 28], [8.2, 18]]) {
    out.push(L(k.lineOnTop([placa.x + 5, placa.y + dy], [placa.x + 5 + w, placa.y + dy], 0.9, P), { tone: "lo", free: true }));
  }
  out.push(D([en([placa.x + 2.8, placa.y + 6, 0.9]), en([placa.x + placa.w - 2.8, placa.y + 6, 0.9])], { size: 0.45 }));
  return out.join("");
}

// Poste trasero: guía lateral que evita que la regla se ladee
function guia() {
  const z = zRegla(GUIA_X);
  const out = [];
  out.push(S(k.cylinder(GUIA_X, -15, 6.5, 0, 2, P, 32), { tone: "lo" }));
  out.push(S(k.cylinder(GUIA_X, -15, 4.6, 2, 5, P, 28), { tone: "mid" }));
  const aros = [40, 75, 110].map((h) => k.sideArc(GUIA_X, -15, 2.8, h, P, 16)).join("");
  out.push(S(k.cylinder(GUIA_X, -15, 2.8, 7, z - 7, P, 24), { tone: "mid", crease: "none", inner: L(aros, { tone: "faint" }) }));
  out.push(S(k.slabOf({ x: GUIA_X - 5, y: -20, w: 10, d: 16.5, r: 1.6 }, z, 8, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(GUIA_X, -15, 2.8, z + 8, 7, P, 24), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(GUIA_X, -15, 4, z + 15, 4, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(GUIA_X, -15, 4, z + 15, z + 19, 26, P, 0.2), { tone: "lo" }));
  out.push(D([en([GUIA_X, -15, z + 19])], { size: 0.5, tone: "hi" }));
  return out.join("");
}

function varillas() {
  const out = [];
  const pie = { x: X_1 - 7, y: -10, w: X_N - X_1 + 15, d: 20, r: 1.6 };
  const bloque = { x: X_1 - 5, y: -7, w: X_N - X_1 + 11, d: 14, r: 1.4 };
  out.push(S(k.slabOf(pie, 0, 3, P, 4, 0.4), { tone: "mid" }));
  const costura = k.sideSeam(bloque, 8.5, P, 4);
  out.push(S(k.slabOf(bloque, 3, BLOQUE_H - 3, P, 4, 0.5), { tone: "mid", inner: L(costura, { tone: "faint" }) }));
  out.push(D([0.02, 0.35, 0.67, 0.98].map((f) => en([pie.x + 2 + f * (pie.w - 4), 8.6, 3])), { size: 0.45 }));
  out.push(L(VARILLAS.map((v) => k.ring(v.x, 0, 2.2, BLOQUE_H, P, 18)).join(""), { tone: "lo" }));
  for (const v of VARILLAS) {
    out.push(S(k.cylinder(v.x, 0, R_VARILLA, BLOQUE_H, v.z - BLOQUE_H, P, 18), { tone: "hi", crease: "lo" }));
    const hueco = zRegla(v.x) - v.z;
    if (hueco < 0.9) continue;
    const res = resorteVertical(v.x, 0, v.z, zRegla(v.x), 1.2, Math.max(1, Math.round(hueco / 1.5)));
    out.push(L(res.back, { tone: "lo" }));
    out.push(S(k.cylinder(v.x, 0, 0.5, v.z, hueco, P, 12), { tone: "mid", crease: "none" }));
    out.push(L(res.front, { tone: "mid" }));
  }
  return out.join("");
}

function regla() {
  const perfil = [enRegla(-7, 0), enRegla(U_FIN, 0), enRegla(U_FIN, GROSOR), enRegla(-7, GROSOR)];
  const marcas = { menor: "", mayor: "" };
  const tramo = (u, largo) => {
    const [a, b] = [enRegla(u, GROSOR), enRegla(u, GROSOR - largo)];
    return k.segment([a[0], 3.5, a[1]], [b[0], 3.5, b[1]], P);
  };
  for (let i = 0, u = 46; u < U_FIN - 13; i++, u += 4) {
    if (i % 5 === 0) marcas.mayor += tramo(u, 3.2);
    else marcas.menor += tramo(u, 1.9);
  }
  const out = [S(prismaY(perfil, -3.5, 3.5), { tone: "hi", lit: true, inner: L(marcas.menor, { tone: "mid" }) + L(marcas.mayor, { tone: "hi" }) })];
  // Mordaza del extremo, atornillada a la cara frontal y con tapa encima
  const [u0, u1] = [U_FIN - 10, U_FIN - 3];
  out.push(S(prismaY([enRegla(u0, GROSOR), enRegla(u1, GROSOR), enRegla(u1, GROSOR + 2), enRegla(u0, GROSOR + 2)], -3.5, 5.5), { tone: "mid" }));
  out.push(S(prismaY([enRegla(u0, 0), enRegla(u1, 0), enRegla(u1, GROSOR), enRegla(u0, GROSOR)], 3.5, 5.5), { tone: "mid" }));
  out.push(D([2, GROSOR - 2].map((v) => { const [x, z] = enRegla((u0 + u1) / 2, v); return en([x, 5.5, z]); }), { size: 0.5 }));
  return out.join("");
}

const polar = (r, ang) => [PIV[0] + r * Math.cos(ang), PIV[1] + r * Math.sin(ang)];
const arco = (r, a0, a1, pasos = 24) => Array.from({ length: pasos + 1 }, (_, i) => polar(r, a0 + ((a1 - a0) * i) / pasos));

function transportador() {
  const [y0, y1] = PLACA_Y;
  const cara = (pts, cerrado = false) => k.pathOf(pts.map(([x, z]) => en([x, y1, z])), cerrado);
  const ultimo = arco(RADIO, 0, (58 * Math.PI) / 180, 30);
  const perfil = [[-11, 0], [RADIO, 0], ...ultimo, [-11, ultimo[ultimo.length - 1][1]]];
  const out = [S(prismaY(perfil, y0, y1), { tone: "mid" })];

  // Ventana del azar: del 2.5% al 97.5% de las series barajadas
  const [a0, a1] = [Math.atan(AZAR_0), Math.atan(AZAR_1)];
  const ventana = cara([...arco(16, a0, a1, 12), ...arco(33, a0, a1, 12).reverse()], true);
  out.push(`<path d="${ventana}" style="fill:var(--anatomy-shade-0)"/>`, L(ventana, { tone: "mid" }));
  const medio = polar(25.5, (a0 + a1) / 2);
  out.push(k.faceTextSvg(k.sideMatrix([medio[0], y1], medio[1] - 1.5, P, "left"), "azar", { size: 3.9, tone: "hi", anchor: "middle" }));

  // Escala de H: la marca h está en el ángulo cuya pendiente es h
  const rE = RADIO - 2;
  let [menor, mayor] = ["", ""];
  for (let i = 0; i <= 24; i++) {
    const a = Math.atan(i / 20);
    const trazo = cara([polar(rE, a), polar(rE - (i % 10 === 0 ? 3.6 : i % 2 === 0 ? 2.6 : 1.6), a)]);
    if (i % 10 === 0) mayor += trazo;
    else menor += trazo;
  }
  out.push(L(cara(arco(rE, 0, Math.atan(1.2))), { tone: "lo" }), L(menor, { tone: "lo" }), L(mayor, { tone: "hi" }));
  out.push(`<path class="iso-line" data-tone="hi" data-free="start" d="${cara([PIV, polar(rE, ANG)])}" style="stroke-width:1.1"/>`);

  // Zapata, eje y perilla
  out.push(S(k.slabOf({ x: -13, y: y1, w: RADIO + 15, d: 4, r: 1 }, 0, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(D([-9, 11, 31].map((x) => en([x, y1 + 2, 4])), { size: 0.45 }));
  out.push(S(prismaY(circulo(...PIV, 4.6), y1, y1 + 2), { tone: "mid" }));
  out.push(S(prismaY(circulo(...PIV, 3), y1 + 2, y1 + 6), { tone: "hi", crease: "lo" }));
  out.push(D([en([PIV[0], y1 + 6, PIV[1]])], { size: 0.6, tone: "hi" }));
  return out.join("");
}

function riel() {
  const out = [];
  const x0 = X_1 - 12;
  const x1 = X_N + 12;
  out.push(S(k.slabOf({ x: x0 - 5, y: RIEL_Y - 1, w: 5, d: 8, r: 1.2 }, 0, 8, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf({ x: x0, y: RIEL_Y, w: x1 - x0, d: 6, r: 0.6 }, 0, RIEL_H, P, 3, 0.4), { tone: "mid" }));
  out.push(D([x0 + 4, (x0 + x1) / 2, x1 - 4].map((x) => en([x, RIEL_Y + 3, RIEL_H])), { size: 0.45 }));
  out.push(D([en([x0 - 2.5, RIEL_Y + 3, 8])], { size: 0.45 }));
  return out.join("");
}
function topeRiel() {
  const x1 = X_N + 12;
  return S(k.slabOf({ x: x1, y: RIEL_Y - 1, w: 5, d: 8, r: 1.2 }, 0, 8, P, 3, 0.4), { tone: "mid" }) + D([en([x1 + 2.5, RIEL_Y + 3, 8])], { size: 0.45 });
}

// Palpador: carro, poste telescópico y dedo que toca la punta de la varilla. Dibujado en x = 0.
const DEDO_Y0 = R_VARILLA + 0.2;
function palpador(z) {
  const dedo =
    S(k.slabOf({ x: -0.9, y: DEDO_Y0, w: 1.8, d: RIEL_Y - DEDO_Y0, r: 0.5 }, -3, 1.8, P, 3), { tone: "hi", crease: "lo" });
  const cabeza =
    S(k.slabOf({ x: -3, y: RIEL_Y - 0.2, w: 6, d: 6.2, r: 1.2 }, -5, 6, P, 4, 0.4), { tone: "mid" }) +
    S(k.cylinder(0, POSTE_Y, 2, 1, 3, P, 20), { tone: "mid" }) +
    L(k.knurl(0, POSTE_Y, 2, 1, 4, 16, P, 0.15), { tone: "lo" }) +
    D([en([0, POSTE_Y, 4])], { size: 0.45, tone: "hi" });
  const sube = k.translateAlong(P, [0, 0, z]);
  return [
    `<g data-part="dedo" transform="${sube}">${dedo}</g>`,
    S(k.slabOf({ x: -6, y: RIEL_Y - 1.5, w: 12, d: 9, r: 1.6 }, RIEL_H, 5, P, 4, 0.5), { tone: "mid" }),
    D([-4, 4].map((x) => en([x, RIEL_Y + 5.5, RIEL_H + 5])), { size: 0.4 }),
    S(k.cylinder(0, POSTE_Y, 2.5, RIEL_H + 5, Z_TUBO - RIEL_H - 5, P, 22), { tone: "mid" }),
    `<g data-part="vastago">${S(k.cylinder(0, POSTE_Y, 1.4, Z_TUBO, z - 5 - Z_TUBO, P, 16), { tone: "mid", crease: "none" })}</g>`,
    `<g data-part="cabeza" transform="${sube}">${cabeza}</g>`,
    // Índice que señala la marca de la regla del piso
    S(k.slabOf({ x: -0.8, y: RIEL_Y + 7.5, w: 1.6, d: REGLA_PISO.y - RIEL_Y - 7, r: 0.4 }, RIEL_H, 1.4, P, 2), { tone: "hi", crease: "lo" }),
  ].join("");
}

const INICIAL = ESCALAS.indexOf(24);
const texto = (i) => `ventana de ${ESCALAS[i]} meses · fluctuación ${FLUCT[i].toFixed(2)} · H ${H.toFixed(2)}`;
const v0 = VARILLAS[INICIAL];

const svg = k.figureSvg({
  width: ANCHO,
  height: ALTO,
  label: `Banco con ${N} varillas cada vez más altas, una por ventana de ${ESCALAS[0]} a ${ESCALAS[N - 1]} meses. Una regla inclinada descansa sobre ellas y un transportador mide su inclinación: H ${H.toFixed(2)}, por encima de la zona del azar, de ${AZAR_0.toFixed(2)} a ${AZAR_1.toFixed(2)}.`,
  body: [
    base(),
    guia(),
    S(prismaY([[-9, 0], [9, 0], [5, PIV[1] + 6], [-5, PIV[1] + 6]], -9, -5), { tone: "mid" }),
    varillas(),
    regla(),
    transportador(),
    riel(),
    `<g data-part="palpador" transform="${k.translateAlong(P, [v0.x, 0, 0])}">${palpador(v0.z)}</g>`,
    topeRiel(),
  ],
});

const live = `
(() => {
  const QN_P = ${JSON.stringify(P)};
  const QN_X = ${JSON.stringify(VARILLAS.map((v) => +v.x.toFixed(3)))};
  const QN_Z = ${JSON.stringify(VARILLAS.map((v) => +v.z.toFixed(3)))};
  const QN_TEXTOS = ${JSON.stringify(ESCALAS.map((_, i) => texto(i)))};
  const QN_Z_TUBO = ${Z_TUBO}, QN_POSTE_Y = ${POSTE_Y}, QN_N = ${N};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const parte = (nombre) => lienzo.querySelector('[data-part="' + nombre + '"]');
  const carro = parte("palpador"), dedo = parte("dedo"), cabeza = parte("cabeza"), vastago = parte("vastago");
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const qnLimitar = (v, a, b) => Math.min(b, Math.max(a, v));

  let pos = ${INICIAL}, objetivo = pos, ultimo = -1;
  let cuadro = 0, previo = 0, reloj = 0, espera = 0, visible = false, recorrido = !quieto.matches;

  const qnEntre = (lista, s) => {
    const i = Math.min(QN_N - 2, Math.floor(s));
    return lista[i] + (lista[i + 1] - lista[i]) * (s - i);
  };

  function qnDibujar() {
    const z = qnEntre(QN_Z, pos);
    carro.setAttribute("transform", translateAlong(QN_P, [qnEntre(QN_X, pos), 0, 0]));
    const sube = translateAlong(QN_P, [0, 0, z]);
    dedo.setAttribute("transform", sube);
    cabeza.setAttribute("transform", sube);
    const s = cylinder(0, QN_POSTE_Y, 1.4, QN_Z_TUBO, z - 5 - QN_Z_TUBO, QN_P, 16);
    vastago.querySelector(".iso-fill").setAttribute("d", s.fill);
    vastago.querySelectorAll(".iso-shade").forEach((el) => el.setAttribute("d", s.shades[Number(el.dataset.shade)]));
    vastago.querySelector(".iso-top").setAttribute("d", s.top);
    vastago.querySelector(".iso-edge").setAttribute("d", s.outline);

    const i = Math.round(pos);
    if (i === ultimo) return;
    ultimo = i;
    lectura.textContent = QN_TEXTOS[i];
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(i));
      escenario.setAttribute("aria-valuetext", QN_TEXTOS[i]);
    }
  }

  function qnPaso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    if (recorrido) {
      // Ida y vuelta, una varilla cada 1.5 s
      reloj += dt;
      const ciclo = 2 * (QN_N - 1);
      const t = (${INICIAL} + Math.floor(reloj / 1.5)) % ciclo;
      objetivo = t < QN_N ? t : ciclo - t;
    }
    pos = quieto.matches ? objetivo : pos + (objetivo - pos) * (1 - Math.exp(-dt / 0.22));
    if (Math.abs(objetivo - pos) < 0.004) pos = objetivo;
    qnDibujar();
    cuadro = visible && (recorrido || pos !== objetivo) ? requestAnimationFrame(qnPaso) : 0;
  }
  const arrancar = () => {
    if (cuadro || !visible) return;
    previo = 0;
    cuadro = requestAnimationFrame(qnPaso);
  };
  const moverA = (i) => {
    recorrido = false;
    ultimo = -1;
    objetivo = qnLimitar(i, 0, QN_N - 1);
    clearTimeout(espera);
    espera = setTimeout(() => {
      recorrido = !quieto.matches;
      // El recorrido sigue desde donde quedó
      reloj = 1.5 * ((objetivo - ${INICIAL} + 2 * (QN_N - 1)) % (2 * (QN_N - 1)));
      arrancar();
    }, 3600);
    arrancar();
  };

  new IntersectionObserver((entradas) => {
    visible = entradas[entradas.length - 1].isIntersecting;
    if (visible) arrancar();
  }, { rootMargin: "120px 0px" }).observe(escenario);

  // El cursor elige la varilla más cercana en horizontal
  const QN_SX = QN_X.map((x) => iso([x, 0, 0], QN_P)[0] / ${ANCHO});
  const dePuntero = (evento) => {
    const caja = lienzo.getBoundingClientRect();
    const f = (evento.clientX - caja.left) / caja.width;
    let mejor = 0;
    QN_SX.forEach((sx, i) => { if (Math.abs(sx - f) < Math.abs(QN_SX[mejor] - f)) mejor = i; });
    return mejor;
  };
  escenario.addEventListener("pointermove", (evento) => moverA(dePuntero(evento)));
  escenario.addEventListener("pointerdown", (evento) => moverA(dePuntero(evento)));
  escenario.addEventListener("keydown", (evento) => {
    const i = Math.round(recorrido ? pos : objetivo);
    const destino = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: QN_N - 1 }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    moverA(destino);
  });
  qnDibujar();
})();
`;

const azar = `${AZAR_0.toFixed(2)} a ${AZAR_1.toFixed(2)}`;
guardar("QNT-06", {
  titulo: "QNT-06 · Banco de memoria de los precios",
  cuerpo: k.plateHtml({
    fig: "Fig QNT-06",
    title: "Banco de memoria",
    hint: "Mueve el cursor · flechas",
    readout: texto(INICIAL),
    keys: [
      { mark: "lit", label: `Regla inclinada: su inclinación es H, ${H.toFixed(2)}` },
      { mark: "raised", label: "Varillas: cuánto se desvían los precios en ventanas cada vez más largas" },
      { mark: "dim", label: `Ventana del transportador: zona del azar, ${azar}` },
    ],
    caption: `Cada varilla mide cuánto se desvían los precios de Lima en una ventana de tiempo, de ${ESCALAS[0]} a ${ESCALAS[N - 1]} meses. La regla descansa sobre ellas y los resortes llenan lo que le falta a cada una para tocarla. Si la regla se inclina más que la zona del azar, la serie tiene memoria: un alza hoy suele venir seguida de otra. Con el IPC de Lima (${FECHAS[0]} a ${FECHAS[FECHAS.length - 1]}, ${metricas.Observaciones} meses) marca H ${H.toFixed(2)}. Al barajar los mismos meses sale de ${azar}.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Banco de memoria del IPC de Lima: las flechas recorren las ventanas" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${INICIAL}" aria-valuetext="${texto(INICIAL)}">${svg}</div>`,
  }),
  live,
});
