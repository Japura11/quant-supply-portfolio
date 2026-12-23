import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;
const { datos, metricas } = celda("FND-04", "pbi_trimestral");

// Modelo: recta sobre el logaritmo del PBI, como en la corrida. Gira sobre el punto promedio.
const DIA = 86400000;
const T = datos.fechas.map((f) => (Date.parse(f) - Date.parse(datos.fechas[0])) / DIA / 365.25);
const Y = datos.observado.map(Math.log);
const N = T.length;
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const T_MED = media(T);
const Y_MED = media(Y);
const STT = T.reduce((s, t) => s + (t - T_MED) ** 2, 0);
const STY = T.reduce((s, t, i) => s + (t - T_MED) * (Y[i] - Y_MED), 0);
const B_MIN = STY / STT;
const SCE = (b) => T.reduce((s, t, i) => s + (Y[i] - Y_MED - b * (t - T_MED)) ** 2, 0);
const SCE_MIN = SCE(B_MIN);
const CREC = metricas["Tendencia anual (%)"];
if (Math.abs(100 * (Math.exp(B_MIN) - 1) - CREC) > 0.01) throw new Error("La recta no coincide con la corrida");

// Mundo: x = tiempo, z = logaritmo del PBI
const X0 = -117;
const X_ANIO = 234 / T[N - 1];
const xDe = (t) => X0 + t * X_ANIO;
const MESA_Z = 7;
const Z_DATO = MESA_Z + 16;
const ESC = 92;
const Y_PISO = Math.min(...Y);
const zDe = (y) => Z_DATO + (y - Y_PISO) * ESC;
const XC = xDe(T_MED);
const ZC = zDe(Y_MED);
const zRegla = (x, b) => ZC + (b * ESC * (x - XC)) / X_ANIO;

const BASE = { x: -150, y: -34, w: 300, d: 72, r: 8 };
const MESA = { x: -128, y: -13, w: 256, d: 30, r: 3 };
const Y_VAR = -4; // varillas
const Y_RES = -1; // resortes
const R0 = 1; // cara trasera de la regla
const R1 = 4.4; // cara delantera
const GRUESO = 2.6;
const REGLA_X = [-125, 128];
const ESCALA = { x: 121, y: -3.4, w: 12, d: 3, r: 0.6 };
const CREC_MIN = 0.5;
const CREC_MAX = 5.5;
const X_LECT = 126;

const P = k.fitProjection(
  [...k.boxCorners(BASE, -16, 0), [-128, 0, 80], [133, 0, 126]],
  ANCHO, ALTO, { pad: 42, azimuth: 122, elevation: 28 },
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

const perfilRegla = (b) => {
  const [a, c] = REGLA_X;
  const za = zRegla(a, b);
  const zc = zRegla(c - 7, b);
  return [[a, za - GRUESO / 2], [c - 7, zc - GRUESO / 2], [c, zRegla(c, b)], [c - 7, zc + GRUESO / 2], [a, za + GRUESO / 2]];
};

// Todos los resortes en un solo trazo: de la punta de cada varilla a la regla
const resortes = (b) => Y.map((y, i) => {
  const x = xDe(T[i]);
  const z0 = zDe(y);
  const z1 = zRegla(x, b);
  const amp = Math.min(0.85, Math.abs(z1 - z0) * 0.12);
  const pts = [[x, Y_RES, z0]];
  for (let j = 1; j < 14; j++) pts.push([x + (j % 2 ? amp : -amp), Y_RES, z0 + ((z1 - z0) * j) / 14]);
  pts.push([x, Y_RES, z1]);
  return k.pathOf(pts.map(en));
}).join("");

function perilla(x, y, z, r, h, n = 24) {
  return S(k.cylinder(x, y, r, z, h, P, 28), { tone: "mid" }) + L(k.knurl(x, y, r, z, z + h, n, P, 0.2), { tone: "lo" }) + D([en([x, y, z + h])], { size: 0.5, tone: "hi" });
}

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -16, 11, P)}"/>`];
  const orden = (pts) => [...pts].sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of orden(k.corners(BASE, 18))) {
    out.push(S(k.cylinder(x, y, 7, -16, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5, -14.4, 4.4, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, -10, 10, P, 8, 1.4), { tone: "mid", inner: L(k.sideSeam(BASE, -6.5, P), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 4.5), 0, P), { tone: "lo" }));
  const tor = k.corners(BASE, 9);
  out.push(L(tor.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }), D(tor.map(([x, y]) => en([x, y, 0]))));
  // Larguero trasero con tornillos
  out.push(S(k.slabOf({ x: -118, y: -25, w: 236, d: 7, r: 1.5 }, 0, 4, P, 3, 0.5), { tone: "mid" }));
  out.push(D([-108, -54, 0, 54, 108].map((x) => en([x, -21.5, 4]))));
  // Mesa con ranura donde se clavan las varillas
  out.push(S(k.slabOf(MESA, 0, MESA_Z, P, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(MESA, 2.2, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf({ x: -121, y: -7.5, w: 241, d: 7, r: 1 }, MESA_Z, 1.4, P, 3, 0.3), { tone: "lo" }));
  out.push(D(k.corners(MESA, 3.5).map(([x, y]) => en([x, y, MESA_Z]))));
  return out.join("");
}

function frente() {
  const out = [];
  // Regla de años: marca corta cada año, larga cada cinco
  const tira = { x: -121, y: 22, w: 242, d: 7, r: 1 };
  out.push(S(k.slabOf(tira, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  const marca = (largas) => datos.fechas.map((f, i) => [f, i]).filter(([f]) => f.slice(5, 7) === "01" && (Number(f.slice(0, 4)) % 5 === 0) === largas)
    .map(([, i]) => k.lineOnTop([xDe(T[i]), tira.y], [xDe(T[i]), tira.y + (largas ? 4.6 : 2.6)], 0.8, P)).join("");
  out.push(L(marca(false), { tone: "lo" }), L(marca(true), { tone: "mid" }));
  out.push(D([en([tira.x + 2, 27, 0.8]), en([tira.x + tira.w - 2, 27, 0.8])], { size: 0.45 }));
  return out.join("");
}

function varillas() {
  const out = [];
  // La camara mira desde la izquierda: lo mas reciente queda mas lejos y se pinta primero
  [...Y.keys()].reverse().forEach((i) => {
    const y = Y[i];
    const x = xDe(T[i]);
    const z = zDe(y);
    out.push(S(k.cylinder(x, Y_VAR, 0.6, MESA_Z + 1.4, z - 1 - MESA_Z - 1.4, P, 8), { tone: "lo", crease: "none" }));
    out.push(S(k.cylinder(x, Y_VAR, 1.15, z - 1, 2, P, 12), { tone: "mid" }));
    out.push(L(k.segment([x, Y_VAR + 1.1, z], [x, Y_RES, z], P), { tone: "mid" }));
  });
  out.push(D(Y.map((y, i) => en([xDe(T[i]), Y_RES, zDe(y)])), { size: 0.7, tone: "hi" }));
  return out.join("");
}

function poste(x, y, z1) {
  return S(k.slabOf({ x: x - 3.6, y: y - 3, w: 7.2, d: 6, r: 1 }, MESA_Z, 2.4, P, 3, 0.3), { tone: "mid" }) +
    S(k.slabOf({ x: x - 1.7, y: y - 1.4, w: 3.4, d: 2.8, r: 0.6 }, MESA_Z + 2.4, z1 - MESA_Z - 2.4, P, 3), { tone: "mid" });
}

function escala() {
  const z1 = 121;
  const cara = ESCALA.y + ESCALA.d;
  const out = [];
  out.push(S(k.slabOf({ x: 119.5, y: -9, w: 15.5, d: 14, r: 1.5 }, 0, 6, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf(ESCALA, 6, z1 - 6, P, 3, 0.3), { tone: "mid" }));
  const x1 = ESCALA.x + ESCALA.w;
  const trazos = [[], []];
  for (let c = CREC_MIN; c <= CREC_MAX + 1e-9; c += 0.25) {
    const z = zRegla(X_LECT, Math.log(1 + c / 100));
    const entera = Math.abs(c - Math.round(c)) < 1e-9;
    trazos[entera ? 1 : 0].push(k.segment([x1 - 0.6, cara, z], [x1 - (entera ? 4.3 : 2.6), cara, z], P));
  }
  out.push(L(k.segment([x1 - 0.6, cara, 6], [x1 - 0.6, cara, z1], P), { tone: "faint" }));
  out.push(L(trazos[0].join(""), { tone: "lo" }), L(trazos[1].join(""), { tone: "mid" }));
  out.push(S(k.slabOf({ x: ESCALA.x - 1.2, y: ESCALA.y - 1, w: ESCALA.w + 2.4, d: ESCALA.d + 2, r: 1 }, z1, 2.4, P, 3, 0.3), { tone: "mid" }));
  return out.join("");
}

function pivote() {
  const out = [];
  out.push(S(k.slabOf({ x: XC - 8, y: 5.4, w: 16, d: 10, r: 1.6 }, MESA_Z, 3, P, 4, 0.4), { tone: "mid" }));
  out.push(D([en([XC - 5.5, 12.6, MESA_Z + 3]), en([XC + 5.5, 12.6, MESA_Z + 3])]));
  out.push(S(k.slabOf({ x: XC - 2.4, y: 7, w: 4.8, d: 5, r: 0.8 }, MESA_Z + 3, ZC - MESA_Z - 6, P, 3), { tone: "mid" }));
  out.push(S(prismaDe(k, P, circulo(XC, ZC, 5.4), "y", R1, 11.5), { tone: "hi", crease: "lo" }));
  out.push(S(prismaDe(k, P, circulo(XC, ZC, 3), "y", 11.5, 14.5), { tone: "mid" }));
  out.push(L(k.sideRing([XC, 14.5, ZC], 1.4, "y", P), { tone: "mid" }), D([en([XC, 14.5, ZC])], { size: 0.6, tone: "hi" }));
  return out.join("");
}

const texto = (b) => {
  const c = 100 * (Math.exp(b) - 1);
  const razon = SCE(b) / SCE_MIN;
  return `inclinación +${c.toFixed(2)}% anual · tensión ×${razon.toFixed(2)}${razon < 1.005 ? " · equilibrio" : ""}`;
};

const GUIA_X = -123;
const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: `Mesa con ${N} varillas, una por trimestre del PBI, unidas por resortes a una regla que gira sobre el punto promedio. La regla se asienta en +${CREC}% anual, donde los resortes se equilibran.`,
  body: [
    base(),
    escala(),
    varillas(),
    poste(GUIA_X, -7, 72),
    `<path data-part="resortes" class="iso-line" data-tone="mid" d="${resortes(B_MIN)}"/>`,
    `<g data-part="regla">${S(prismaDe(k, P, perfilRegla(B_MIN), "y", R0, R1), { tone: "hi", crease: "hi", lit: true })}</g>`,
    pivote(),
    poste(GUIA_X, 10, 72),
    S(k.slabOf({ x: GUIA_X - 3, y: -10, w: 6, d: 23, r: 1 }, 72, 3, P, 3, 0.4), { tone: "mid" }),
    perilla(GUIA_X, 1.5, 75, 3, 4, 18),
    frente(),
    perilla(130, 18, 0, 6, 5, 32),
    perilla(-133, 18, 0, 6, 5, 32),
  ],
});

const live = `
(() => {
  const gaP = ${JSON.stringify(P)};
  const gaT = ${JSON.stringify(T.map((t) => Number(t.toFixed(5))))};
  const gaY = ${JSON.stringify(Y.map((y) => Number(y.toFixed(6))))};
  const N = gaT.length, T_MED = ${T_MED}, Y_MED = ${Y_MED}, B_MIN = ${B_MIN}, SCE_MIN = ${SCE_MIN};
  const X0 = ${X0}, X_ANIO = ${X_ANIO}, ESC = ${ESC}, Z_DATO = ${Z_DATO}, Y_PISO = ${Y_PISO}, XC = ${XC}, ZC = ${ZC};
  const Y_RES = ${Y_RES}, GRUESO = ${GRUESO}, REGLA_X = ${JSON.stringify(REGLA_X)};
  const B_LIM = [${Math.log(1 + CREC_MIN / 100)}, ${Math.log(1 + CREC_MAX / 100)}];
  const k = { iso, pathOf, cameraOf, segment };
  const P = gaP, T = gaT, Y = gaY;
  const en = (p) => iso(p, P);
  const xDe = (t) => X0 + t * X_ANIO;
  const zDe = (y) => Z_DATO + (y - Y_PISO) * ESC;
  const zRegla = ${zRegla.toString()};
  const SCE = ${SCE.toString()};
  const perfilRegla = ${perfilRegla.toString()};
  const resortes = ${resortes.toString()};
  const texto = ${texto.toString()};
  ${prismaDe.toString()}

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const nodoRes = lienzo.querySelector('[data-part="resortes"]');
  const nodoRegla = lienzo.querySelector('[data-part="regla"]');
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

  let b = B_MIN, vel = 0, mano = null, recorrido = !quieto.matches, reloj = 0, cuadro = 0, previo = 0, visible = false, espera = 0;
  const EMPUJES = [0.015, 0.047, 0.022, 0.042];

  function dibujar() {
    nodoRes.setAttribute("d", resortes(b));
    nodoRegla.innerHTML = solidSvg(prismaDe(k, P, perfilRegla(b), "y", ${R0}, ${R1}), { tone: "hi", crease: "hi", lit: true });
    const t = texto(b);
    if (lectura.textContent !== t) lectura.textContent = t;
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", (100 * (Math.exp(b) - 1)).toFixed(2));
      escenario.setAttribute("aria-valuetext", t);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    let empuje = mano;
    if (recorrido) {
      reloj += dt;
      const fase = reloj % 7;
      empuje = fase > 3.4 && fase < 5 ? EMPUJES[Math.floor(reloj / 7) % EMPUJES.length] : null;
    }
    if (quieto.matches) { b = empuje ?? B_MIN; vel = 0; }
    else if (empuje !== null) { b += (empuje - b) * (1 - Math.exp(-dt / 0.28)); vel = 0; if (Math.abs(empuje - b) < 1e-6) b = empuje; }
    else {
      // Suelta: los resortes tiran hacia la inclinación de menor tensión
      for (let i = 0; i < 4; i++) { vel += ((B_MIN - b) * 42 - vel * 4.2) * dt / 4; b += vel * dt / 4; }
      if (Math.abs(b - B_MIN) < 1e-6 && Math.abs(vel) < 1e-6) { b = B_MIN; vel = 0; }
    }
    dibujar();
    const reposo = !recorrido && (mano === null ? b === B_MIN : b === mano);
    cuadro = visible && !reposo ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const soltar = () => {
    mano = null;
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 4200);
    arrancar();
  };
  const empujar = (nuevo) => {
    recorrido = false;
    mano = limitar(nuevo, B_LIM[0], B_LIM[1]);
    clearTimeout(espera);
    espera = setTimeout(soltar, 2600);
    arrancar();
  };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "120px 0px" }).observe(escenario);
  const conPuntero = (e) => {
    const caja = lienzo.getBoundingClientRect();
    const f = limitar(((e.clientX - caja.left) / caja.width - 0.15) / 0.7, 0, 1);
    empujar(B_LIM[0] + f * (B_LIM[1] - B_LIM[0]));
  };
  escenario.addEventListener("pointermove", conPuntero);
  escenario.addEventListener("pointerdown", conPuntero);
  escenario.addEventListener("pointerleave", () => { recorrido = false; soltar(); });
  escenario.addEventListener("keydown", (e) => {
    const desde = mano ?? b;
    let a = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") a = desde + 0.0025;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") a = desde - 0.0025;
    else if (e.key === "Home") a = B_LIM[0];
    else if (e.key === "End") a = B_LIM[1];
    if (a === null) return;
    e.preventDefault();
    empujar(a);
  });
  dibujar();
})();
`;

const mes = (f) => f.slice(0, 7);
const cuerpo = k.plateHtml({
  fig: "Fig FND-04",
  title: "Mesa de resortes",
  hint: "Mueve el cursor · flechas",
  readout: texto(B_MIN),
  keys: [
    { mark: "lit", label: "Regla: la tendencia. Descansa donde los resortes se equilibran" },
    { mark: "raised", label: "Varillas: un trimestre del PBI cada una" },
    { mark: "edge", label: "Resortes: la distancia de cada dato a la regla" },
  ],
  caption: `Cada varilla mide el PBI de un trimestre (${N} trimestres, ${mes(datos.fechas[0])} a ${mes(datos.fechas[N - 1])}, altura en escala logarítmica). Empuja la regla y los resortes se estiran. Suéltala y vuelve sola a la inclinación con menos tensión: eso es mínimos cuadrados. Aquí se asienta en +${CREC.toFixed(2)}% anual y explica el ${(metricas["R²"] * 100).toFixed(1)}% de la variación. La varilla hundida es ${mes(datos.fechas[datos.residuos.indexOf(Math.min(...datos.residuos))])}. La tensión es la suma de los estirones al cuadrado, contada en veces la mínima.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Inclinación de la regla: las flechas la empujan y al soltarla vuelve al equilibrio" aria-valuemin="${CREC_MIN}" aria-valuemax="${CREC_MAX}" aria-valuenow="${CREC}" aria-valuetext="${texto(B_MIN)}">${svg}</div>`,
});

guardar("FND-04", { titulo: "FND-04 · Mesa de resortes", cuerpo, live });
