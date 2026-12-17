import { k, celda, guardar } from "../../kit/anatomy.mjs";

// DS-06 · Bastidor de resortes: cada día es un deslizador que dos resortes jalan hacia la barra de la media común.
const { datos, metricas } = celda("DS-06", "bvl_diario");
const NOMBRES = { Lun: "Lunes", Mar: "Martes", "Mié": "Miércoles", Jue: "Jueves", Vie: "Viernes" };
const DIAS = datos.grupos.map((g) => NOMBRES[g]);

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

function resorte(K, P, cx, cy, z0, z1, radio, vueltas) {
  const a = (P.azimuth * Math.PI) / 180;
  const total = vueltas * 16;
  const partes = { atras: [], frente: [] };
  let tramo = [], cerca = null;
  for (let i = 0; i <= total; i++) {
    const g = a + Math.PI + (i / total) * vueltas * Math.PI * 2;
    const nx = Math.cos(g), ny = Math.sin(g);
    const p = K.iso([cx + radio * nx, cy + radio * ny, z0 + ((z1 - z0) * i) / total], P);
    const ve = nx * Math.cos(a) + ny * Math.sin(a) > 0;
    tramo.push(p);
    if (cerca !== null && ve !== cerca) {
      partes[cerca ? "frente" : "atras"].push(K.pathOf(tramo));
      tramo = [p];
    }
    cerca = ve;
  }
  if (tramo.length > 1) partes[cerca ? "frente" : "atras"].push(K.pathOf(tramo));
  return { atras: partes.atras.join(""), frente: partes.frente.join("") };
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

const B = { x: -132, y: -42, w: 264, d: 92, r: 8 };
const P = k.fitProjection([...k.boxCorners(B, -17, 0), [-122, -18, 130], [122, -2, 126]], W, H, { pad: 36, azimuth: 58, elevation: 28 });
const ND = DIAS.length;
// Paradas: 0 = medias sueltas, 1 a 5 = se suelta cada día, 6 = resultado de los cinco
const C = {
  n: ND + 2, ini: ND + 1, salto: 2, pausa: 2.6, tau: 0.3, paradas: [0, 1, 2, 3, 4, 5, 6],
  dias: DIAS, suelta: datos.media_suelta_1ra, jer: datos.media_jerarquica, real: datos.media_real_2da, enc: datos.encogimiento_pct,
  media: datos.media_global, mejora: metricas["Mejora fuera de muestra (%)"],
  rmse: [metricas["RMSE grupos sueltos (%)"], metricas["RMSE grupos jerárquico (%)"]],
  x: [-76, -38, 0, 38, 76], zCero: 52, porPunto: 210, piso: 10, techo: 112,
  riel: [-88, 520],
};
C.fx = [-100, 100].map((x) => k.iso([x, 10, 0], P)[0] / W);

function signo(x) { return (x < 0 ? "−" : "+") + Math.abs(x).toFixed(3) + " %"; }
function texto(C, i) {
  if (i === 0) return "Sin encoger · error entre días " + C.rmse[0].toFixed(3) + " %";
  if (i === C.n - 1) return "5 días encogidos · error " + C.rmse[0].toFixed(3) + " → " + C.rmse[1].toFixed(3) + " %";
  return C.dias[i - 1] + " · " + signo(C.suelta[i - 1]) + " → " + signo(C.jer[i - 1]) + " · encoge " + Math.round(C.enc[i - 1]) + " %";
}
// Estado: 5 posiciones, 5 seguros (1 = trabado), error antes y error después
function meta(C, i) {
  const d = i - 1;
  const uno = d >= 0 && d < C.dias.length;
  return [
    ...C.suelta.map((s, j) => (j < i ? C.jer[j] : s)),
    ...C.suelta.map((s, j) => (j < i ? 0 : 1)),
    uno ? Math.abs(C.suelta[d] - C.real[d]) : C.rmse[0],
    uno ? Math.abs(C.jer[d] - C.real[d]) : C.rmse[i === 0 ? 0 : 1],
  ];
}

function escena(K, P, C, v) {
  const { S, L, D, losa, cil, perilla } = mano(K, P);
  const nd = C.dias.length;
  const capas = {};
  for (let j = 0; j < nd; j++) {
    const x = C.x[j], z = C.zCero + v[j] * C.porPunto;
    const abajo = resorte(K, P, x, -5, C.piso + 2, z - 4.5, 3.3, 6);
    const arriba = resorte(K, P, x, -5, z + 4.5, C.techo, 3.3, 6);
    capas["dia" + j] = [
      L(abajo.atras + arriba.atras),
      S(K.cylinder(x, -5, 1.2, C.piso + 2, C.techo - C.piso - 2, P, 16), "mid", { crease: "none" }),
      L(abajo.frente + arriba.frente, "mid"),
      losa(x - 7.5, -9, 15, 8, z - 4.5, 9, "hi", 1.4, { inner: L(K.sideSeam({ x: x - 7.5, y: -9, w: 15, d: 8, r: 1.4 }, z - 2.8, P, 4) + K.sideSeam({ x: x - 7.5, y: -9, w: 15, d: 8, r: 1.4 }, z + 2.8, P, 4), "faint") + D([[x - 5, -1, z], [x + 5, -1, z]]) + L(K.segment([x - 5, -1, z], [x + 5, -1, z], P), "hi") }),
    ].join("");
    const q = 123 + 5 * v[nd + j];
    capas["seguro" + j] = S(K.cylinder(x, -10, 1.6, 123, q - 123 + 0.2, P, 18), "mid", { crease: "none" }) + perilla(x, -10, 4, q, 4);
  }
  const [r0, esc] = C.riel;
  const xa = r0 + v[2 * nd] * esc, xd = r0 + v[2 * nd + 1] * esc;
  capas.antes = losa(xa - 2.5, 10, 5, 5, 3, 9, "mid", 1) + D([[xa, 12.5, 12]], 0.5);
  capas.despues = [
    S(K.slabOf({ x: xd - 4, y: 16.6, w: 8, d: 10.8, r: 1.2 }, 5, 5, P, 4, 0.4), "hi", { lit: true, crease: "lo" }),
    S(prismaY(K, P, [[xd - 2, 5], [xd + 2, 5], [xd, 1.2]], 27.4, 29.2), "hi", { lit: true }),
    perilla(xd, 22, 2.8, 10, 4, "hi"),
  ].join("");
  return capas;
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

const zDe = (x) => C.zCero + x * C.porPunto;
const poste = (x) => [
  losa(x - 8, -22, 16, 24, 0, 5, "lo", 2),
  D([[x - 5, -19, 5], [x + 5, -19, 5], [x - 5, -1, 5], [x + 5, -1, 5]], 0.5),
  losa(x - 5, -18, 10, 16, 5, 107, "mid", 1.4, { inner: L([24, 98].map((z) => k.sideSeam({ x: x - 5, y: -18, w: 10, d: 16, r: 1.4 }, z, P, 4)).join(""), "faint") }),
].join("");

// Viga inferior con el nombre de cada día, y tablillas con escala y pestaña del dato real
const viga = losa(-109, -18, 218, 16, 0, C.piso, "mid", 1) +
  C.x.map((x, j) => k.faceTextSvg(k.sideMatrix([x - 5.5, -2], 3, P, "left"), datos.grupos[j].toUpperCase(), { size: 5, tone: "hi" })).join("");
const tablilla = (x) => {
  const menor = [], mayor = [];
  for (let c = -15; c <= 25; c += 1) {
    if (c % 5 !== 0) menor.push(k.segment([x - 13, -13, zDe(c / 100)], [x - 10.4, -13, zDe(c / 100)], P));
    else mayor.push(k.segment([x - 13, -13, zDe(c / 100)], [x - 8.6, -13, zDe(c / 100)], P));
  }
  return S(k.slabOf({ x: x - 13, y: -16, w: 26, d: 3, r: 0 }, C.piso, C.techo - C.piso, P, 1), "lo", { crease: "none", inner: L(menor.join("")) + L(mayor.join(""), "mid") });
};
const huella = (x, j) => L(k.segment([x - 13, -13, zDe(C.suelta[j])], [x + 13, -13, zDe(C.suelta[j])], P), "mid", { dashed: true });
const pestana = (x, j) => losa(x + 8.5, -13, 7, 2.2, zDe(C.real[j]) - 1.3, 2.6, "hi", 0.4) + D([[x + 12, -10.8, zDe(C.real[j])]], 0.5, "hi");

const zm = zDe(C.media);
const barra = [
  S(k.slabOf({ x: -107, y: -13, w: 214, d: 3.4, r: 0.4 }, zm - 2, 4, P, 2, 0.3), "hi", { crease: "lo" }),
  ...C.x.slice(0, -1).map((x) => D([[x + 19, -9.6, zm]], 0.5, "hi")),
].join("");
const grapa = (x) => losa(x - 2, -16.5, 4, 10.5, zm - 5.5, 11, "mid", 0.8);

const cabezal = [
  losa(-122, -20, 244, 20, 122 - 10, 10, "mid", 2.5, { inner: L(k.sideSeam({ x: -122, y: -20, w: 244, d: 20, r: 2.5 }, 115, P, 4), "faint") }),
  D([[-117, -15, 122], [-117, -5, 122], [117, -15, 122], [117, -5, 122]], 0.5),
  ...C.x.map((x) => cil(x, -10, 5, 122, 1)),
].join("");

// Riel de error: pestaña de atrás = error sin encoger, cursor claro = error encogido
const [r0, esc] = C.riel;
const x0 = r0 - 4, largo = 0.27 * esc + 8;
const riel = [
  losa(x0 - 5, 8, 5, 20, 0, 9, "mid", 1.2), D([[x0 - 2.5, 12, 9], [x0 - 2.5, 24, 9]]),
  losa(x0, 10.5, largo, 4, 0, 3, "lo", 0.5),
  losa(x0, 18, largo, 8, 0, 5, "mid", 0.6, { inner: L(k.lineOnTop([x0, 22], [x0 + largo, 22], 5, P), "faint") }),
].join("");
const marcas = (grandes) => Array.from({ length: 28 }, (_, i) => i).filter((i) => (i % 5 === 0) === grandes)
  .map((i) => k.lineOnTop([r0 + (i / 100) * esc, 29], [r0 + (i / 100) * esc, grandes ? 33.4 : 31.4], 0.8, P)).join("");
const regla = losa(x0 - 5, 29, largo + 10, 8, 0, 0.8, "lo", 0.6, { crease: "none" }) + L(marcas(false)) + L(marcas(true), "mid");
const topeRiel = losa(x0 + largo, 8, 5, 20, 0, 9, "mid", 1.2) + D([[x0 + largo + 2.5, 12, 9], [x0 + largo + 2.5, 24, 9]]);

const cada = (nombre) => C.x.map((_, j) => capa(nombre + j)).join("");
const svg = k.figureSvg({
  width: W, height: H,
  label: `Bastidor con cinco deslizadores, uno por día de la semana, sobre la variación diaria de la bolsa de Lima. Dos resortes jalan cada deslizador hacia una barra central, la media común de ${signo(C.media)}. Un riel delantero muestra cómo baja el error.`,
  body: [base(B), poste(-114), viga, C.x.map((x, j) => tablilla(x) + huella(x, j)).join(""), grapa(-107), barra, C.x.map(pestana).join(""), grapa(107), cada("dia"), poste(114), cabezal, cada("seguro"), riel, regla, capa("antes"), capa("despues"), topeRiel, placa(86, 22, 32, 12)],
});

const m = metricas;
guardar("DS-06", {
  titulo: "DS-06 · Bastidor de resortes",
  cuerpo: k.plateHtml({
    fig: "Fig DS-06",
    title: "Bastidor de resortes",
    hint: "Cursor · flechas",
    readout: texto(C, C.ini),
    keys: [
      { mark: "lit", label: "Cursor del riel: error después de encoger" },
      { mark: "raised", label: `Barra central: media común, ${signo(C.media)} por día` },
      { mark: "dashed", label: "Raya punteada: media del día sin corregir" },
      { mark: "edge", label: "Pestaña lateral: lo que pasó en la segunda mitad" },
    ],
    caption: `Cada deslizador es el promedio de un día de la semana en la bolsa de Lima (BVL), medido en la primera mitad de los datos. Al soltar su seguro, los resortes lo jalan hacia la barra de la media común. Cuanto más ruidoso es el promedio, más fuerte es el tirón: aquí cada día cede cerca de ${m["Encogimiento medio (%)"]} % de su distancia. Al comparar con la segunda mitad, el error entre días baja de ${C.rmse[0]} a ${C.rmse[1]} puntos, un ${C.mejora} % menos. Los cinco días quedan más cerca de lo que pasó después.`,
    body: marco(svg, "Bastidor de resortes: las flechas sueltan un día de la semana a la vez"),
  }),
  live: vivo(poliedro, prismaY, resorte, mano, signo, meta, texto, escena),
});
