import { k, celda, guardar } from "../../kit/anatomy.mjs";

// DS-05 · Medidor de altura: un fuelle de discos (los árboles) sube o baja una aguja hasta la marca del dato real.
const { datos, metricas } = celda("DS-05", "pbi_mensual");
const FECHAS = datos.fechas_prueba.map((f) => f.slice(0, 7));
const N = FECHAS.length;
const acumular = (pred) => {
  let suma = 0;
  return datos.real.map((r, i) => (suma += Math.abs(r - pred[i])) / (i + 1));
};
const ERROR = acumular(datos.prediccion_gb);
const ERROR_INGENUO = acumular(datos.ingenuo_estacional)[N - 1];

const W = 640;
const H = 420;

// Geometría compartida por el dibujo inicial y la página viva (se pega tal cual en el script).
function poliedro(K, P, V, caras) {
  const rad = Math.PI / 180;
  const a = P.azimuth * rad, e = P.elevation * rad;
  const ojo = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
  const c = [0, 1, 2].map((i) => V.reduce((s, p) => s + p[i], 0) / V.length);
  const px = V.map((p) => K.iso(p, P));
  const tonos = ["", "", "", ""];
  const lados = new Map();
  let techo = "";
  for (const cara of caras) {
    const [A, B, C] = [V[cara[0]], V[cara[1]], V[cara[2]]];
    const u = [0, 1, 2].map((i) => B[i] - A[i]), w = [0, 1, 2].map((i) => C[i] - A[i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const largo = Math.hypot(...n) || 1;
    const fuera = n.reduce((s, v, i) => s + v * (A[i] - c[i]), 0) < 0 ? -1 : 1;
    n = n.map((v) => (v * fuera) / largo);
    const ve = n.reduce((s, v, i) => s + v * ojo[i], 0) > 1e-6;
    if (ve) {
      const d = K.pathOf(cara.map((i) => px[i]), true);
      if (n[2] > 0.5) techo += d;
      else {
        const luz = (-Math.sin(a) * n[0] + Math.cos(a) * n[1] + 1) / 2;
        tonos[Math.min(3, Math.max(0, Math.floor(luz * 4)))] += d;
      }
    }
    cara.forEach((i, j) => {
      const s = cara[(j + 1) % cara.length];
      const id = Math.min(i, s) + "-" + Math.max(i, s);
      lados.set(id, (lados.get(id) || 0) + (ve ? 1 : 0));
    });
  }
  let borde = "", pliegue = "";
  for (const [id, n] of lados) {
    const [i, j] = id.split("-").map(Number);
    if (n === 1) borde += K.pathOf([px[i], px[j]]);
    if (n === 2) pliegue += K.pathOf([px[i], px[j]]);
  }
  const orden = [...px].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const media = (lista) => {
    const r = [];
    for (const p of lista) {
      while (r.length > 1) {
        const [m, l] = [r[r.length - 2], r[r.length - 1]];
        if ((l[0] - m[0]) * (p[1] - m[1]) - (l[1] - m[1]) * (p[0] - m[0]) > 0) break;
        r.pop();
      }
      r.push(p);
    }
    return r.slice(0, -1);
  };
  const casco = [...media(orden), ...media([...orden].reverse())];
  return { fill: K.pathOf(casco, true), outline: borde, crease: pliegue, top: techo, shades: tonos };
}

// Prisma con perfil en el plano x-z y espesor en y.
function prismaY(K, P, perfil, y0, y1) {
  const n = perfil.length;
  const V = [...perfil.map(([x, z]) => [x, y0, z]), ...perfil.map(([x, z]) => [x, y1, z])];
  const idx = perfil.map((_, i) => i);
  return poliedro(K, P, V, [idx, idx.map((i) => i + n), ...idx.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n])]);
}

// Herramientas de trazo: una losa, un cilindro, una perilla, líneas y puntos.
function mano(K, P) {
  const S = (paths, tone = "mid", extra = {}) => K.solidSvg(paths, { tone, ...extra });
  const L = (d, tone = "lo", extra = {}) => K.lineSvg(d, { tone, ...extra });
  const D = (pts, size = 0.45, tone = "mid") => K.dotsSvg(pts.map((p) => K.iso(p, P)), { size, tone });
  const losa = (x, y, w, d, z, h, tone = "mid", r = 1, extra = {}) => S(K.slabOf({ x, y, w, d, r }, z, h, P, 4, Math.min(0.4, h / 4)), tone, extra);
  const cil = (x, y, r, z, h, tone = "mid", extra = {}) => S(K.cylinder(x, y, r, z, h, P, r > 10 ? 64 : 28), tone, extra);
  const perilla = (x, y, r, z, h, tone = "mid") => cil(x, y, r, z, h, tone, { inner: L(K.knurl(x, y, r, z, z + h, Math.round(r * 6), P, 0.2)) }) + D([[x, y, z + h]], 0.45, "hi");
  return { S, L, D, losa, cil, perilla };
}

const B = { x: -112, y: -54, w: 224, d: 108, r: 8 };
const P = k.fitProjection([...k.boxCorners(B, -17, 0), [-66, -26, 133], [44, -4, 133]], W, H, { pad: 36, azimuth: 50, elevation: 30 });
const C = {
  n: N, ini: N - 1, salto: 12, pausa: 2.4, tau: 0.22,
  paradas: [2, 4, 5, 8, 16, 17, 21, 28, 29, N - 1],
  fechas: FECHAS, real: datos.real, pred: datos.prediccion_gb, error: ERROR,
  z0: 24, porPunto: 2.9, vMin: -20, vMax: 12,
  mes: [-84, 4], discos: 16, pila: [10, -10], piso: 9,
  dial: [86, -18, 19, 33], dialMax: 2.5,
};
C.fx = [0, N - 1].map((i) => k.iso([C.mes[0] + i * C.mes[1], 24, 4], P)[0] / W);

function signo(x) {
  const n = Math.abs(x).toFixed(1);
  return (n === "0.0" ? "" : x < 0 ? "−" : "+") + n + " %";
}
function texto(C, i) {
  return C.fechas[i] + " · real " + signo(C.real[i]) + " · aguja " + signo(C.pred[i]) + " · error " + C.error[i].toFixed(2);
}
function meta(C, i) { return [C.pred[i], C.real[i], C.error[i], i]; }
function anguloError(C, e) { return (-150 + (300 * e) / C.dialMax) * (Math.PI / 180); }

function escena(K, P, C, v) {
  const { S, L, D, losa, cil, perilla } = mano(K, P);
  const alto = (x) => C.z0 + (x - C.vMin) * C.porPunto;
  const [px, py] = C.pila;
  const zAguja = alto(v[0]), zReal = alto(v[1]);

  // Marca del dato real: mordaza que abraza el canto izquierdo de la columna
  const real = [
    losa(-69, -15, 18, 7, zReal - 4, 8, "hi", 1),
    S(prismaY(K, P, [[-51, zReal - 2.4], [-51, zReal + 2.4], [-48.6, zReal]], -12, -9), "hi"),
    D([[-54, -8, zReal], [-64, -8, zReal]], 0.5, "hi"),
    cil(-60, -6, 2.6, zReal - 2.5, 5, "mid", { inner: L(K.knurl(-60, -6, 2.6, zReal - 2.5, zReal + 2.5, 16, P, 0.2)) }),
  ].join("");

  // Fuelle: los discos se reparten por igual la altura que pide el modelo
  const tapa = zAguja - 5;
  const grosor = (tapa - C.piso) / C.discos;
  const fuelle = [];
  for (let i = 0; i < C.discos; i++) fuelle.push(S(K.cylinder(px, py, i % 2 ? 15.4 : 17, C.piso + i * grosor, grosor, P, 48), "mid", { crease: "lo" }));
  fuelle.push(cil(px, py, 18.2, tapa, 3, "mid"));

  const aguja = [
    S(prismaY(K, P, [[px, zAguja - 2], [px, zAguja + 2], [-34, zAguja + 1.6], [-47.6, zAguja], [-34, zAguja - 1.6]], py - 1.8, py + 1.8), "hi", { lit: true, crease: "lo" }),
    cil(px, py, 6.5, zAguja - 2, 5.4, "mid"),
    perilla(px, py, 4.4, zAguja + 3.4, 4, "hi"),
    S(K.cylinder(px, py, 1.6, zAguja + 7.4, 122 - zAguja - 7.4, P, 18), "mid", { crease: "none" }),
  ].join("");

  const [dx, dy, r, zt] = C.dial;
  const g = anguloError(C, v[2]);
  const punta = [dx + Math.sin(g) * (r - 5.4), dy - Math.cos(g) * (r - 5.4)];
  const dial = L(K.lineOnTop([dx - Math.sin(g) * 4, dy + Math.cos(g) * 4], punta, zt + 0.2, P), "hi", { free: true }) + cil(dx, dy, 1.7, zt, 1.6, "mid");

  const mx = C.mes[0] + v[3] * C.mes[1];
  const cursor = [
    losa(mx - 4, 19, 8, 11, 4, 4, "mid", 1.2),
    S(prismaY(K, P, [[mx - 1.6, 8], [mx + 1.6, 8], [mx, 3.2]].map(([x, z]) => [x, z - 1]), 30, 32), "hi"),
    perilla(mx, 24.5, 2.8, 8, 4.4),
  ].join("");
  return { real, fuelle: fuelle.join(""), aguja, dial, cursor };
}

const { S, L, D, losa, cil, perilla } = mano(k, P);


function base(B, alto = 12, pata = 5) {
  const pies = k.corners(B, 22).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  const tor = k.corners(B, 10);
  return [
    `<path class="iso-halo" d="${k.haloOf(B, -alto - pata, alto, P)}"/>`,
    ...pies.map(([x, y]) => cil(x, y, 7, -alto - pata, 1.6, "lo") + cil(x, y, 5.2, -alto - pata + 1.6, pata - 1.6)),
    S(k.slabOf(B, -alto, alto, P, 8, 1.4), "mid", { inner: L(k.sideSeam(B, -alto + 3, P), "faint") }),
    L(k.planOutline(k.insetPlan(B, 5), 0, P), "faint"),
    L(tor.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join("")),
    D(tor.map(([x, y]) => [x, y, 0]), 0.5),
  ].join("");
}

function placa(x, y, w, d) {
  const y1 = y + d / 2;
  return [
    losa(x, y, w, d, 0, 0.9, "lo", 1.5, { crease: "none" }),
    L(k.planOutline(k.insetPlan({ x, y, w, d, r: 1.5 }, 1.4), 0.9, P, 4), "faint"),
    L([[-2, 0.6], [0, 0.85], [2, 0.45]].map(([dy, f]) => k.lineOnTop([x + 5, y1 + dy], [x + 5 + (w - 10) * f, y1 + dy], 0.9, P)).join(""), "lo", { free: true }),
    D([[x + 2.6, y1, 0.9], [x + w - 2.6, y1, 0.9]]),
  ].join("");
}


// Página viva: el estado persigue a meta(sel) y las mismas funciones del dibujo lo vuelven a pintar.
const codigo = (...fns) => fns.map(String).join("\n");
const motor = `
  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const capas = {}, pintado = {};
  lienzo.querySelectorAll("[data-capa]").forEach((g) => { capas[g.dataset.capa] = g; });
  const topar = (i) => Math.min(C.n - 1, Math.max(0, Math.round(i)));
  let sel = C.ini, desde = 99, v = meta(C, sel, desde);
  let cuadro = 0, previo = 0, reloj = 0, espera = 0, visible = false, recorrido = !quieto.matches;

  function pintar() {
    const nuevas = escena(K, P, C, v, sel);
    for (const nombre in nuevas) {
      if (pintado[nombre] === nuevas[nombre]) continue;
      pintado[nombre] = nuevas[nombre];
      capas[nombre].innerHTML = nuevas[nombre];
    }
  }
  function elegir(i) {
    const nuevo = topar(i);
    if (nuevo === sel) return;
    sel = nuevo;
    desde = 0;
    const t = texto(C, sel);
    lectura.textContent = t;
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(sel));
      escenario.setAttribute("aria-valuetext", t);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 0.05) : 1 / 60;
    previo = ahora;
    if (recorrido) {
      reloj += dt;
      if (reloj > C.pausa) {
        reloj = 0;
        const sig = C.paradas.find((m) => m > sel);
        elegir(sig === undefined ? C.paradas[0] : sig);
      }
    }
    desde = quieto.matches ? 99 : desde + dt;
    const fin = meta(C, sel, desde);
    let lejos = desde < 1.6;
    v = v.map((x, i) => {
      const y = quieto.matches ? fin[i] : x + (fin[i] - x) * (1 - Math.exp(-dt / C.tau));
      if (Math.abs(fin[i] - y) < 1e-4) return fin[i];
      lejos = true;
      return y;
    });
    pintar();
    cuadro = visible && (lejos || recorrido) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => {
    if (cuadro || !visible) return;
    previo = 0;
    cuadro = requestAnimationFrame(paso);
  };
  const tomar = (i) => {
    recorrido = false;
    elegir(i);
    escenario.setAttribute("aria-valuenow", String(sel));
    escenario.setAttribute("aria-valuetext", texto(C, sel));
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 5000);
    arrancar();
  };
  new IntersectionObserver((e) => {
    visible = e[e.length - 1].isIntersecting;
    if (visible) arrancar();
    else { cancelAnimationFrame(cuadro); cuadro = 0; }
  }, { rootMargin: "80px 0px" }).observe(escenario);
  const alPuntero = (e) => {
    const r = lienzo.getBoundingClientRect();
    tomar((((e.clientX - r.left) / r.width - C.fx[0]) / (C.fx[1] - C.fx[0])) * (C.n - 1));
  };
  escenario.addEventListener("pointermove", alPuntero);
  escenario.addEventListener("pointerdown", alPuntero);
  escenario.addEventListener("keydown", (e) => {
    const salto = e.shiftKey ? C.salto : 1;
    const destino = { ArrowRight: sel + salto, ArrowUp: sel + salto, ArrowLeft: sel - salto, ArrowDown: sel - salto, Home: 0, End: C.n - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    tomar(destino);
  });
`;
const vivo = (...fns) => `
(() => {
  const K = { iso, pathOf, slabOf, cylinder, solidSvg, lineSvg, dotsSvg, knurl, segment, lineOnTop, ring, rise, sideArc, sideSeam, planOutline, insetPlan };
  const P = ${JSON.stringify(P)};
  const C = ${JSON.stringify(C)};
${codigo(...fns)}
${motor}
})();
`;
const inicial = escena(k, P, C, meta(C, C.ini, 99), C.ini);
const capa = (nombre) => `<g data-capa="${nombre}">${inicial[nombre]}</g>`;
const marco = (svg, rotulo) => `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="${rotulo}" aria-valuemin="0" aria-valuemax="${C.n - 1}" aria-valuenow="${C.ini}" aria-valuetext="${texto(C, C.ini)}">${svg}</div>`;

const alto = (x) => C.z0 + (x - C.vMin) * C.porPunto;
const CARA = -12;

function columna() {
  const menor = [], mayor = [];
  for (let x = C.vMin; x <= C.vMax; x++) {
    const grande = x % 5 === 0;
    (grande ? mayor : menor).push(k.segment([-36, CARA, alto(x)], [-36 - (grande ? 5 : 3), CARA, alto(x)], P));
  }
  const eje = k.segment([-49, CARA, 8], [-49, CARA, 122], P);
  const cero = k.segment([-62, CARA, alto(0)], [-36, CARA, alto(0)], P);
  return [
    losa(-72, -32, 46, 32, 0, 5, "lo", 2.5),
    losa(-68, -28, 38, 22, 5, 3, "mid", 2),
    D([[-69, -29, 5], [-29, -29, 5], [-69, -3, 5], [-29, -3, 5]], 0.5),
    S(k.slabOf({ x: -62, y: -24, w: 26, d: 12, r: 0 }, 8, 114, P, 1), "mid", { crease: "none", inner: L(eje, "faint") + L(k.segment([-36, CARA, 8], [-36, CARA, 122], P)) + L(menor.join("")) + L(mayor.join(""), "mid") + L(cero, "hi") }),
    cil(10, -10, 23, 0, 4, "lo"),
    cil(10, -10, 20, 4, 3, "mid"),
    cil(10, -10, 18.2, 7, 2, "mid"),
    D([0, 1, 2, 3, 4, 5].map((i) => [10 + 21.5 * Math.cos(i * 1.047 + 0.3), -10 + 21.5 * Math.sin(i * 1.047 + 0.3), 4]), 0.45),
  ].join("");
}

// Poste derecho y cabezal que guían el husillo de la aguja
const portico = [
  cil(40, -10, 6, 0, 3, "lo"),
  cil(40, -10, 4.4, 3, 4),
  cil(40, -10, 2.8, 7, 111, "mid", { crease: "none", inner: L([30, 60, 90].map((z) => k.sideArc(40, -10, 2.8, z, P, 18)).join(""), "faint") }),
  cil(40, -10, 4.2, 118, 4),
  losa(-64, -19, 110, 18, 122, 7, "mid", 3, { inner: L(k.sideSeam({ x: -64, y: -19, w: 110, d: 18, r: 3 }, 124, P, 4), "faint") }),
  D([[-58, -14, 129], [-58, -6, 129], [-40, -14, 129], [-40, -6, 129], [40, -10, 129]], 0.5),
  cil(10, -10, 5, 129, 2),
  perilla(10, -10, 3.6, 131, 4, "hi"),
].join("");

// Reloj de error: la aguja da el error medio acumulado y el tope fijo es el error del ingenuo
const [dx, dy, dr, dz] = C.dial;
const radial = (e, r) => [dx + Math.sin(anguloError(C, e)) * r, dy - Math.cos(anguloError(C, e)) * r];
const marcas = (cada, largo, sinGrandes) =>
  Array.from({ length: 26 }, (_, i) => i).filter((i) => (i % 5 === 0) !== sinGrandes && i % cada === 0)
    .map((i) => k.lineOnTop(radial(i / 10, dr - 2), radial(i / 10, dr - 2 - largo), dz, P)).join("");
const [tx, ty] = radial(ERROR_INGENUO, dr - 3.4);
const reloj = [
  losa(dx - 20, dy - 20, 40, 40, 0, 6, "mid", 3),
  losa(dx - 17, dy - 17, 34, 34, 6, 5, "mid", 3),
  D([[-14, -14], [14, -14], [-14, 14], [14, 14]].map(([a, b]) => [dx + a, dy + b, 11]), 0.5),
  cil(dx, dy, 8, 11, 3, "lo"),
  cil(dx, dy, 5, 14, 11, "mid", { inner: L([17, 22].map((z) => k.sideArc(dx, dy, 5, z, P)).join(""), "faint") }),
  S(k.cylinder(dx, dy, dr, 25, dz - 25, P, 72, 0.7), "mid", { inner: L(k.sideArc(dx, dy, dr, dz - 4, P, 40), "faint") + L(k.knurl(dx, dy, dr, dz - 4, dz, 72, P, 0)) }),
  L(k.ring(dx, dy, dr - 2, dz, P, 64)),
  L(marcas(1, 2, true)), L(marcas(5, 3.4, false), "mid"),
  k.faceTextSvg(k.topMatrix([dx, dy + 8], dz, P, "x"), "ERROR", { size: 2.6, tone: "lo", anchor: "middle" }),
].join("");
const tope = cil(tx, ty, 1.5, dz, 5, "hi");

const riel = [
  losa(C.mes[0] - 12, 19, 6, 11, 0, 9, "mid", 1.2),
  losa(C.mes[0] - 6, 21, 160, 7, 0, 4, "mid", 0.6, { inner: L(k.lineOnTop([C.mes[0] - 6, 24.5], [C.mes[0] + 154, 24.5], 4, P), "faint") }),
].join("");
const regla = [
  losa(C.mes[0] - 12, 32, 172, 8.5, 0, 0.8, "lo", 0.6, { crease: "none" }),
  L(FECHAS.map((f, i) => (f.endsWith("-01") ? "" : k.lineOnTop([C.mes[0] + i * 4, 32], [C.mes[0] + i * 4, 34.6], 0.8, P))).join("")),
  L(FECHAS.map((f, i) => (f.endsWith("-01") ? k.lineOnTop([C.mes[0] + i * 4, 32], [C.mes[0] + i * 4, 37.4], 0.8, P) : "")).join(""), "hi"),
].join("");
const topeRiel = losa(C.mes[0] + 154, 19, 6, 11, 0, 9, "mid", 1.2);

const svg = k.figureSvg({
  width: W, height: H,
  label: `Medidor de altura sobre la variación mensual del PBI. Un fuelle de discos sube una aguja hasta el valor que predice el modelo; una mordaza marca el valor real y un reloj compara el error medio con un tope fijo en ${ERROR_INGENUO.toFixed(2)}, el error del ingenuo.`,
  body: [base(B), columna(), capa("real"), capa("fuelle"), capa("aguja"), portico, reloj, capa("dial"), tope, riel, regla, capa("cursor"), topeRiel, placa(80, 30, 26, 11)],
});

const m = metricas;
guardar("DS-05", {
  titulo: "DS-05 · Medidor de ajuste fino",
  cuerpo: k.plateHtml({
    fig: "Fig DS-05",
    title: "Medidor de ajuste fino",
    hint: "Cursor · flechas",
    readout: texto(C, C.ini),
    keys: [
      { mark: "lit", label: "Aguja: lo que el modelo predijo para ese mes" },
      { mark: "raised", label: "Mordaza en la columna: lo que pasó de verdad" },
      { mark: "edge", label: `Pin del reloj: error del ingenuo, ${ERROR_INGENUO.toFixed(2)} puntos` },
    ],
    caption: `La pila de discos representa los árboles del modelo: cada uno corrige un poco y juntos dejan la aguja a la altura de la predicción. El dibujo reparte esa altura en partes iguales; la corrida solo guarda el total. El reloj lleva el error medio desde ${FECHAS[0]} y su pin fijo es el error de repetir el mismo mes del año anterior (el ingenuo). Resultado con la variación mensual del PBI, ${FECHAS[0]} a ${FECHAS[N - 1]} (${N} meses): error medio de ${m["MAE prueba (%)"].toFixed(2)} puntos contra ${ERROR_INGENUO.toFixed(2)}, una mejora de ${m["Mejora vs ingenuo est. (%)"]} %. Es una ventaja pequeña, y la variable que más pesa es el mes.`,
    body: marco(svg, "Medidor de ajuste fino: las flechas recorren los meses de prueba"),
  }),
  live: vivo(poliedro, prismaY, mano, anguloError, signo, meta, texto, escena),
});
