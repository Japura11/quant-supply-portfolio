import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;
const { datos, metricas } = celda("FND-05", "cobre_lme");
const KS = datos.k;
const ASIM = datos.asimetria;
const CURT = datos.curtosis_exceso;
const ERR = datos.error_ss95_normal_pct;
const CUMPLE = datos.cumple_normal;
const I_RES = KS.indexOf(datos.k_normal);

// La corrida no guarda el histograma, solo asimetría y curtosis. La forma de las columnas sale de
// corregir la campana con esos dos números (serie de Gram-Charlier). Nada se sortea ni se simula.
const N_CAS = 13;
const PASO_Z = 0.5;
const MASA = 285; // alto por unidad de frecuencia
const campana = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
function acumulada(z) {
  let s = 0;
  const n = 120;
  for (let i = 0; i < n; i++) s += campana(((i + 0.5) / n) * z);
  return 0.5 + (s * z) / n;
}
const ajuste = (z, a, c) => campana(z) * ((a / 6) * (z * z - 1) + (c / 24) * (z * z * z - 3 * z));
const masa = (z, a, c) => {
  const i = z - PASO_Z / 2;
  const f = z + PASO_Z / 2;
  return Math.max(0, acumulada(f) - acumulada(i) - ajuste(f, a, c) + ajuste(i, a, c));
};

const BASE = { x: -98, y: -34, w: 196, d: 80, r: 7 };
const Z_SOLERA = 10;
const Z_REJA = 77;
const Z_TOPE = 160;
const ANCHO_CAS = 10;
const xCas = (i) => (i - (N_CAS - 1) / 2) * ANCHO_CAS;
const TABLERO = { x: -70, y: -8, w: 140, d: 4.5, r: 0.5 };
const Y0 = -3.5; // cara del tablero
const Y1 = 3; // frente de las columnas
const POSTE_X = [-75, 70]; // postes del marco, 5 de ancho
const TECLA_X = (i) => -60 + i * 27;
const Z_ERR = 14;
const ESC_ERR = 6.6; // alto por punto de error

const P = k.fitProjection(
  [...k.boxCorners(BASE, -15, 0), [-75, 0, 170], [75, -8, 168]],
  ANCHO, ALTO, { pad: 36, azimuth: 60, elevation: 24 },
);
const en = (p) => k.iso(p, P);
const S = k.solidSvg;
const L = k.lineSvg;
const D = k.dotsSvg;

// Prisma convexo: perfil [u, z] extruido sobre el eje "y" (u = x) o "x" (u = y). Sirve tambien en la pagina viva.
function prismaDe(K, P, perfil, eje, a, b) {
  const pt = (u, z, v) => (eje === "y" ? [u, v, z] : [v, u, z]);
  const { sinA, cosA, sinE, cosE } = K.cameraOf(P);
  const V = [cosA * cosE, sinA * cosE, sinE];
  const n = perfil.length;
  const cu = perfil.reduce((s, p) => s + p[0], 0) / n;
  const cz = perfil.reduce((s, p) => s + p[1], 0) / n;
  const aPlano = (pts) => pts.map((p) => K.iso(p, P));
  const cerrar = (pts) => {
    let area = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
    return K.pathOf(area < 0 ? [...pts].reverse() : pts, true);
  };
  const sombras = [[], [], [], []];
  const tapas = [];
  const poner = (normal, pts) => {
    if (normal[2] > 0.75) tapas.push(cerrar(aPlano(pts)));
    else sombras[Math.min(3, Math.max(0, Math.floor(((-sinA * normal[0] + cosA * normal[1] + 1) / 2) * 4)))].push(cerrar(aPlano(pts)));
  };
  const visible = (m) => m[0] * V[0] + m[1] * V[1] + m[2] * V[2] > 1e-6;
  const lados = perfil.map((p, i) => {
    const q = perfil[(i + 1) % n];
    let nu = q[1] - p[1];
    let nz = p[0] - q[0];
    const largo = Math.hypot(nu, nz) || 1;
    nu /= largo; nz /= largo;
    if (nu * ((p[0] + q[0]) / 2 - cu) + nz * ((p[1] + q[1]) / 2 - cz) < 0) { nu = -nu; nz = -nz; }
    const normal = pt(nu, nz, 0);
    return { p, q, nu, nz, normal, ve: visible(normal) };
  });
  const filos = [];
  const cerca = Math.max(a, b);
  lados.forEach((l, i) => {
    if (!l.ve) return;
    poner(l.normal, [pt(l.p[0], l.p[1], a), pt(l.q[0], l.q[1], a), pt(l.q[0], l.q[1], b), pt(l.p[0], l.p[1], b)]);
    filos.push(K.segment(pt(l.p[0], l.p[1], cerca), pt(l.q[0], l.q[1], cerca), P));
    const otro = lados[(i + 1) % n];
    if (otro.ve && l.nu * otro.nu + l.nz * otro.nz < 0.8) filos.push(K.segment(pt(l.q[0], l.q[1], a), pt(l.q[0], l.q[1], b), P));
  });
  poner(eje === "y" ? [0, 1, 0] : [1, 0, 0], perfil.map((p) => pt(p[0], p[1], cerca)));
  const pts = aPlano([...perfil.map((p) => pt(p[0], p[1], a)), ...perfil.map((p) => pt(p[0], p[1], b))]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const media = (lista) => {
    const s = [];
    for (const p of lista) {
      while (s.length > 1 && (s[s.length - 1][0] - s[s.length - 2][0]) * (p[1] - s[s.length - 2][1]) - (s[s.length - 1][1] - s[s.length - 2][1]) * (p[0] - s[s.length - 2][0]) <= 0) s.pop();
      s.push(p);
    }
    return s.slice(0, -1);
  };
  const casco = K.pathOf([...media(pts), ...media([...pts].reverse())], true);
  return { fill: casco, outline: casco, crease: filos.join(""), top: tapas.join(""), shades: sombras.map((s) => s.join("")) };
}
const circulo = (u, z, r, n = 28) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((i / n) * Math.PI * 2), z + r * Math.sin((i / n) * Math.PI * 2)]);
const U = k.axisVector(P, [0, 0, 1])[1] / -Math.cos((P.elevation * Math.PI) / 180);

function bola([x, y, z], r) {
  const [cx, cy] = en([x, y, z]);
  const R = r * U;
  const c = (dx, dy, q) => `<circle cx="${(cx + dx * R).toFixed(1)}" cy="${(cy + dy * R).toFixed(1)}" r="${(q * R).toFixed(1)}"`;
  return `<g class="iso-solid">${c(0, 0, 1)} class="iso-shade" data-shade="0"/>${c(-0.1, -0.12, 0.84)} class="iso-shade" data-shade="3"/>${c(-0.24, -0.3, 0.42)} class="iso-top"/>${c(0, 0, 1)} class="iso-line iso-edge" data-tone="mid"/></g>`;
}

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -15, 11, P)}"/>`];
  const pies = k.corners(BASE, 16).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of pies) out.push(S(k.cylinder(x, y, 6.5, -15, 5, P, 28), { tone: "lo" }));
  out.push(S(k.slabOf(BASE, -10, 10, P, 8, 1.4), { tone: "mid", inner: L(k.sideSeam(BASE, -6.5, P), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 4), 0, P), { tone: "lo" }));
  const tor = k.corners(BASE, 8.5);
  out.push(L(tor.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), { tone: "lo" }), D(tor.map(([x, y]) => en([x, y, 0]))));
  return out.join("");
}

// Escuadra trasera que sostiene el marco
const escuadra = (x) => S(prismaDe(k, P, [[-9, 0], [-9, 78], [-12, 78], [-29, 5], [-29, 0]], "x", x - 2, x + 2), { tone: "mid" });

function tablero() {
  const out = [S(k.slabOf(TABLERO, Z_SOLERA, Z_TOPE - Z_SOLERA, P, 3), { tone: "mid" })];
  // Clavijas al tresbolillo: ocho filas
  for (let f = 0; f < 8; f++) {
    const z = 83.5 + f * 5.6;
    const n = f % 2 ? 12 : 13;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * ANCHO_CAS;
      out.push(S(prismaDe(k, P, circulo(x, z, 1.05, 12), "y", Y0, 0.5), { tone: "mid", crease: "none" }));
    }
  }
  return out.join("");
}

// Embudo con bolas en reposo y compuerta. Las alas van a 60 grados, tangentes a la pila
function embudo() {
  const zb = 130;
  const r = 3;
  const z0 = zb + 2.4 + r;
  const sube = Math.sqrt(3);
  const pila = [];
  for (let f = 0; f < 4; f++) for (let i = 0; i <= f; i++) pila.push([(2 * i - f) * r, -0.4, z0 + f * r * sube]);
  const bolas = pila.sort((p, q) => k.depthOf(p, P) - k.depthOf(q, P)).map((p) => bola(p, r)).join("");
  const xa = (r * sube) / 2;
  const za = z0 - r / 2;
  const ala = (s) => S(prismaDe(k, P, [[xa * s, za], [(xa + 12.5) * s, za + 12.5 * sube], [(xa + 15.5) * s, za + 12.5 * sube], [(xa + 2.2) * s, za - 1.4]], "y", Y0, Y1), { tone: "mid" });
  return ala(-1) + bolas + S(k.slabOf({ x: -5, y: Y0, w: 10, d: 6.5, r: 0.5 }, zb, 2.4, P, 2), { tone: "hi", crease: "lo" }) + ala(1);
}

const poste = (x) => S(k.slabOf({ x, y: -9, w: 5, d: 15.5, r: 1 }, 0, Z_TOPE, P, 3, 0.4), { tone: "mid" });

// Casilleros y columnas, de izquierda a derecha (la derecha queda más cerca)
const columnas = (a, c) => {
  let html = "";
  for (let i = 0; i <= N_CAS; i++) {
    html += k.solidSvg(k.slabOf({ x: xCas(i) - ANCHO_CAS / 2 - 0.5, y: Y0, w: 1, d: Y1 - Y0 + 0.6, r: 0.2 }, Z_SOLERA, Z_REJA - Z_SOLERA, P, 2), { tone: "lo", crease: "none" });
    if (i === N_CAS) break;
    const alto = MASA * masa((i - (N_CAS - 1) / 2) * PASO_Z, a, c);
    if (alto > 0.15) html += k.solidSvg(k.slabOf({ x: xCas(i) - 4.1, y: Y0, w: 8.2, d: Y1 - Y0, r: 0.3 }, Z_SOLERA, alto, P, 2), { tone: "hi", crease: "lo" });
  }
  return html;
};

// Plantilla de campana: una pletina curva delante de los casilleros
function plantilla() {
  const n = 64;
  const g = 1.8;
  const ya = 4;
  const yb = 6;
  const pt = (i) => {
    const z = -3.25 + (6.5 * i) / n;
    return [z * (ANCHO_CAS / PASO_Z), Z_SOLERA + g + MASA * masa(z, 0, 0)];
  };
  const { sinA, cosA, sinE, cosE } = k.cameraOf(P);
  let html = "";
  const atras = [];
  let tramo = [];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pt(i);
    const [x1, z1] = pt(i + 1);
    const s = prismaDe(k, P, [[x0, z0 - g], [x1, z1 - g], [x1, z1], [x0, z0]], "y", ya, yb);
    html += `<path class="iso-fill" d="${s.fill}"/>` + s.shades.map((d, t) => (d ? `<path class="iso-shade" data-shade="${t}" d="${d}"/>` : "")).join("") + (s.top ? `<path class="iso-top" d="${s.top}"/>` : "");
    if (-(z1 - z0) * cosA * cosE + (x1 - x0) * sinE > 0) {
      if (!tramo.length) tramo.push(en([x0, ya, z0]));
      tramo.push(en([x1, ya, z1]));
    } else if (tramo.length) { atras.push(tramo); tramo = []; }
  }
  if (tramo.length) atras.push(tramo);
  const frente = (d) => k.pathOf(Array.from({ length: n + 1 }, (_, i) => { const [x, z] = pt(i); return en([x, yb, z - d]); }));
  const puntas = [0, n].map((i) => { const [x, z] = pt(i); return k.segment([x, yb, z - g], [x, yb, z], P) + k.segment([x, ya, z], [x, yb, z], P); }).join("");
  return `<g class="iso-solid" data-lit="">${html}${L(atras.map((t) => k.pathOf(t)).join(""), { tone: "lit", free: true })}${L(frente(0), { tone: "lit" })}${L(frente(g), { tone: "lit" })}${L(puntas, { tone: "lit" })}</g>`;
}

// Grapa que sujeta cada punta de la plantilla a la solera
const grapa = (x) => S(k.slabOf({ x: x - 2.6, y: 3, w: 5.2, d: 3.4, r: 0.6 }, Z_SOLERA, 3.6, P, 3, 0.3), { tone: "mid" }) + D([en([x, 4.7, Z_SOLERA + 3.6])]);

function marcoBajo() {
  const solera = { x: -70, y: -8, w: 140, d: 14.5, r: 0.6 };
  return S(k.slabOf(solera, 0, Z_SOLERA, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(solera, 3, P, 3), { tone: "faint" }) });
}

// Escala de error en el poste derecho: marca corta cada punto, larga cada cinco
function escalaError() {
  const x1 = POSTE_X[1] + 5;
  const cara = 6.5;
  const t = [[], []];
  for (let e = 0; e <= 16; e++) t[e % 5 === 0 ? 1 : 0].push(k.segment([x1 - 1, cara, Z_ERR + e * ESC_ERR], [x1 - (e % 5 === 0 ? 4 : 2.6), cara, Z_ERR + e * ESC_ERR], P));
  return L(t[0].join(""), { tone: "lo" }) + L(t[1].join(""), { tone: "hi" }) + L(k.segment([x1 - 1, cara, 0], [x1 - 1, cara, Z_TOPE], P), { tone: "faint" });
}
const corredera = () => S(k.slabOf({ x: POSTE_X[1] - 1, y: 6.5, w: 7, d: 2.6, r: 0.5 }, -1.3, 2.6, P, 3, 0.3), { tone: "hi", crease: "lo" }) +
  S(prismaDe(k, P, circulo(POSTE_X[1] + 2.5, 0, 1, 14), "y", 9.1, 10.6), { tone: "mid", crease: "none" });

function travesano() {
  const t = { x: -77, y: -10, w: 154, d: 17.5, r: 1.2 };
  return S(k.slabOf(t, Z_TOPE, 5, P, 4, 0.5), { tone: "mid" }) +
    D([[-72, -2], [72, -2]].map(([x, y]) => en([x, y, Z_TOPE + 5]))) +
    [-30, 30].map((x) => S(k.cylinder(x, -1.5, 3, Z_TOPE + 5, 3.6, P, 24), { tone: "mid" }) + L(k.knurl(x, -1.5, 3, Z_TOPE + 5, Z_TOPE + 8.6, 18, P, 0.2), { tone: "lo" }) + D([en([x, -1.5, Z_TOPE + 8.6])], { tone: "hi" })).join("");
}

const TECLA_H = 6;
const TECLA_BAJA = -3.6;
const tecla = (i) => S(k.slabOf({ x: TECLA_X(i) - 8, y: 26, w: 16, d: 11, r: 1.6 }, 1.2, TECLA_H, P, 4, 0.5), { tone: "hi", crease: "lo" }) +
  k.faceTextSvg(k.topMatrix([TECLA_X(i), 33.2], 1.2 + TECLA_H, P), String(KS[i]), { size: 5, tone: "hi", anchor: "middle" });
function teclado() {
  const placa = { x: -73, y: 15, w: 136, d: 25, r: 2.5 };
  const out = [S(k.slabOf(placa, 0, 1.2, P, 4, 0.3), { tone: "mid" })];
  KS.forEach((_, i) => {
    out.push(L(k.planOutline({ x: TECLA_X(i) - 8.8, y: 25.2, w: 17.6, d: 12.6, r: 2 }, 1.2, P, 4), { tone: "mid" }));
    // Testigo: alto si la fórmula normal cumple con ese promedio, hundido si no
    const alto = CUMPLE[i] ? 7 : 1.2;
    out.push(L(k.ring(TECLA_X(i), 20.5, 3.2, 1.2, P, 22), { tone: "lo" }));
    out.push(S(k.cylinder(TECLA_X(i), 20.5, 2, 1.2, alto, P, 20), { tone: CUMPLE[i] ? "hi" : "lo" }));
    out.push(`<clipPath id="tecla${i}"><path d="${k.slabOf({ x: TECLA_X(i) - 8.4, y: 25.6, w: 16.8, d: 11.8, r: 1.8 }, 1.2, 14, P, 4).fill}"/></clipPath>`);
    out.push(`<g clip-path="url(#tecla${i})"><g data-tecla="${i}" transform="${k.translateAlong(P, [0, 0, i === I_RES ? TECLA_BAJA : 0])}">${tecla(i)}</g></g>`);
  });
  return out.join("");
}

const meses = (n) => (n === 1 ? "1 mes" : `${n} meses`);
const texto = (i) => `promedio de ${meses(KS[i])} · error ${ERR[i].toFixed(2)}% · ${CUMPLE[i] ? "cumple" : "no cumple"}`;

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: `Tablero de Galton con ${N_CAS} casilleros y una plantilla de campana. Cinco teclas eligen cuántos meses se promedian. La fórmula normal del stock de seguridad sirve de forma sostenida desde ${datos.k_normal} meses.`,
  body: [
    base(),
    escuadra(-60), escuadra(60),
    poste(POSTE_X[0]),
    marcoBajo(),
    tablero(),
    embudo(),
    `<g data-part="columnas">${columnas(ASIM[I_RES], CURT[I_RES])}</g>`,
    plantilla(),
    ...[-63, 63].map(grapa),
    poste(POSTE_X[1]),
    escalaError(),
    `<g data-part="corredera" transform="${k.translateAlong(P, [0, 0, Z_ERR + ERR[I_RES] * ESC_ERR])}">${corredera()}</g>`,
    travesano(),
    teclado(),
  ],
});

const fracTeclas = KS.map((_, i) => Number((en([TECLA_X(i), 31, 5])[0] / ANCHO).toFixed(4)));

const live = `
(() => {
  const P = ${JSON.stringify(P)};
  const KS = ${JSON.stringify(KS)}, ASIM = ${JSON.stringify(ASIM)}, CURT = ${JSON.stringify(CURT)}, ERR = ${JSON.stringify(ERR)}, CUMPLE = ${JSON.stringify(CUMPLE)};
  const N_CAS = ${N_CAS}, PASO_Z = ${PASO_Z}, MASA = ${MASA}, Z_SOLERA = ${Z_SOLERA}, Z_REJA = ${Z_REJA}, ANCHO_CAS = ${ANCHO_CAS}, Y0 = ${Y0}, Y1 = ${Y1};
  const FRAC = ${JSON.stringify(fracTeclas)};
  const k = { slabOf, solidSvg };
  const campana = ${campana.toString()};
  ${acumulada.toString()}
  const ajuste = ${ajuste.toString()};
  const masa = ${masa.toString()};
  const xCas = ${xCas.toString()};
  const columnas = ${columnas.toString()};
  const meses = ${meses.toString()};
  const texto = ${texto.toString()};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const nodoCol = lienzo.querySelector('[data-part="columnas"]');
  const nodoErr = lienzo.querySelector('[data-part="corredera"]');
  const teclas = [...lienzo.querySelectorAll("[data-tecla]")];
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");

  let meta = ${I_RES};
  const ahoraEs = { a: ASIM[meta], c: CURT[meta], e: ERR[meta], t: KS.map((_, i) => (i === meta ? ${TECLA_BAJA} : 0)) };
  let recorrido = !quieto.matches, reloj = 0, cuadro = 0, previo = 0, visible = false, espera = 0;

  function dibujar() {
    nodoCol.innerHTML = columnas(ahoraEs.a, ahoraEs.c);
    nodoErr.setAttribute("transform", translateAlong(P, [0, 0, ${Z_ERR} + ahoraEs.e * ${ESC_ERR}]));
    teclas.forEach((t, i) => t.setAttribute("transform", translateAlong(P, [0, 0, ahoraEs.t[i]])));
    const t = texto(meta);
    if (lectura.textContent !== t) lectura.textContent = t;
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(meta));
      escenario.setAttribute("aria-valuetext", t);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    if (recorrido) { reloj += dt; meta = (${I_RES} + Math.floor(reloj / 3)) % KS.length; }
    let falta = 0;
    const ir = (v, m, s) => {
      const n = quieto.matches || Math.abs(m - v) < 1e-4 ? m : v + (m - v) * (1 - Math.exp(-dt / s));
      falta += Math.abs(m - n);
      return n;
    };
    ahoraEs.a = ir(ahoraEs.a, ASIM[meta], 0.3);
    ahoraEs.c = ir(ahoraEs.c, CURT[meta], 0.3);
    ahoraEs.e = ir(ahoraEs.e, ERR[meta], 0.3);
    ahoraEs.t = ahoraEs.t.map((v, i) => ir(v, i === meta ? ${TECLA_BAJA} : 0, 0.09));
    dibujar();
    cuadro = visible && (recorrido || falta > 0) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const elegir = (i) => {
    recorrido = false;
    meta = Math.min(KS.length - 1, Math.max(0, i));
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = ((meta - ${I_RES} + KS.length) % KS.length) * 3; arrancar(); }, 4200);
    arrancar();
  };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "120px 0px" }).observe(escenario);
  const conPuntero = (e) => {
    const caja = lienzo.getBoundingClientRect();
    const f = (e.clientX - caja.left) / caja.width;
    elegir(FRAC.reduce((m, x, i) => (Math.abs(x - f) < Math.abs(FRAC[m] - f) ? i : m), 0));
  };
  escenario.addEventListener("pointermove", conPuntero);
  escenario.addEventListener("pointerdown", conPuntero);
  escenario.addEventListener("pointerleave", () => elegir(meta));
  escenario.addEventListener("keydown", (e) => {
    let a = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") a = meta + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") a = meta - 1;
    else if (e.key === "Home") a = 0;
    else if (e.key === "End") a = KS.length - 1;
    if (a === null) return;
    e.preventDefault();
    elegir(a);
  });
  dibujar();
})();
`;

const falla = KS.map((n, i) => ({ n, e: ERR[i], ok: CUMPLE[i] })).filter((f) => !f.ok);
const cuerpo = k.plateHtml({
  fig: "Fig FND-05",
  title: "Tablero de Galton",
  hint: "Mueve el cursor · flechas",
  readout: texto(I_RES),
  keys: [
    { mark: "lit", label: "Plantilla: la campana que supone la fórmula del stock de seguridad" },
    { mark: "raised", label: "Columnas: forma de los promedios del cobre" },
    { mark: "edge", label: "Corredera: error de la fórmula, de 0 a 16%" },
  ],
  caption: `Cada tecla elige cuántos meses de variación del precio del cobre se promedian (${KS.slice(0, -1).join(", ")} o ${KS[KS.length - 1]}). Las columnas se acomodan y se comparan con la campana. El testigo detrás de cada tecla sube si la fórmula normal cumple. Resultado: sirve de forma sostenida desde ${datos.k_normal} meses, con error de ${ERR[I_RES].toFixed(2)}%. ${falla.map((f) => `Con ${f.n} meses no cumple: el error es ${f.e.toFixed(2)}%.`).join(" ")} La corrida no guarda el histograma: la forma de las columnas se calcula con la asimetría y la curtosis medidas.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Meses promediados: las flechas cambian de tecla" aria-valuemin="0" aria-valuemax="${KS.length - 1}" aria-valuenow="${I_RES}" aria-valuetext="${texto(I_RES)}">${svg}</div>`,
});

guardar("FND-05", { titulo: "FND-05 · Tablero de Galton", cuerpo, live });
