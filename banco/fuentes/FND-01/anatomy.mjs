import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Balanza de dos platos: la creencia inicial a la derecha, los meses observados a la izquierda.
// El fiel marca la probabilidad estimada y dos mordazas marcan el intervalo del 95%.
const { datos, metricas } = celda("FND-01", "ipc_lima");
const N = datos.fechas.length;
// La creencia inicial vale una subida y una baja: media = (1 + subidas) / (2 + meses). De ahí sale el conteo exacto.
const SUBIDAS = datos.media_posterior_pct.map((p, i) => Math.round((p / 100) * (i + 3) - 1));

const BASE = { x: -122, y: -42, w: 244, d: 92, r: 8 };
const M = {
  n: N, inicio: N - 1, meses: datos.fechas.map((f) => f.slice(0, 7)), subidas: SUBIDAS,
  media: SUBIDAS.map((s, i) => (100 * (1 + s)) / (i + 3)), inf: datos.ic95_inf_pct, sup: datos.ic95_sup_pct,
  brazo: 74, zAlto: 88, zBajo: 52, gradosPorPunto: 0.6, porMes: 0.18, fiel: 61,
};
const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [74, 4, 138], [-74, 4, 120]], 640, 420, { pad: 46, azimuth: 58 },
);

function en(p) { return k.iso(p, P); }
function S(s, o) { return k.solidSvg(s, o); }
function L(d, o) { return k.lineSvg(d, o); }
function D(pts, o) { return k.dotsSvg(pts.map(en), o); }
function losa(x, y, w, d, r, z, h, o, b = 0.4) { return S(k.slabOf({ x, y, w, d, r }, z, h, P, 3, b), o); }

// Prisma convexo dibujado en el plano x-z y extendido en y: brazos, ejes, fiel y mordazas
function prisma(poli, y0, y1) {
  let area = 0;
  poli.forEach(([x, z], i) => { const [a, b] = poli[(i + 1) % poli.length]; area += x * b - a * z; });
  const q = area > 0 ? poli : [...poli].reverse(), n = q.length, cam = k.cameraOf(P);
  const f = q.map(([x, z]) => en([x, y1, z])), t = q.map(([x, z]) => en([x, y0, z]));
  const lados = q.map(([x, z], i) => {
    const [a, b] = q[(i + 1) % n], l = Math.hypot(a - x, b - z) || 1, nx = (b - z) / l, nz = (x - a) / l;
    return { ve: nx * cam.cosA * cam.cosE + nz * cam.sinE > 1e-6, nx, nz };
  });
  const tonos = [[], [], [], []], arriba = [], borde = [], arista = [];
  tonos[2].push(k.pathOf(f, true));
  lados.forEach((s, i) => {
    const j = (i + 1) % n;
    if (s.ve) {
      const cara = k.pathOf([f[i], t[i], t[j], f[j]], true);
      if (s.nz > 0.8) arriba.push(cara); else tonos[Math.max(0, Math.min(3, Math.floor((1 - s.nx * cam.sinA + s.nz) * 2)))].push(cara);
      arista.push(k.pathOf([f[i], f[j]])); borde.push(k.pathOf([t[i], t[j]]));
    } else borde.push(k.pathOf([f[i], f[j]]));
    if (s.ve !== lados[(i + n - 1) % n].ve) borde.push(k.pathOf([f[i], t[i]]));
  });
  const caras = [k.pathOf(f, true), ...lados.map((s, i) => (s.ve ? k.pathOf([f[i], t[i], t[(i + 1) % n], f[(i + 1) % n]], true) : ""))];
  return { fill: caras.join(""), shades: tonos.map((c) => c.join("")), top: arriba.join(""), crease: arista.join(""), outline: borde.join("") };
}
function disco(x, z, r, y0, y1, o, pasos = 24) {
  return S(prisma(Array.from({ length: pasos }, (_, i) => [x + r * Math.cos((i / pasos) * Math.PI * 2), z + r * Math.sin((i / pasos) * Math.PI * 2)]), y0, y1), o);
}

function pintar(u) {
  const i = Math.min(M.n - 1, Math.floor(u)), j = Math.min(M.n - 1, i + 1), f = u - i;
  const va = (s) => s[i] + (s[j] - s[i]) * f;
  const ang = (p) => ((p - 50) * M.gradosPorPunto * Math.PI) / 180;
  const giro = ang(va(M.media)), c = Math.cos(giro), s = Math.sin(giro);
  // Punto del brazo: (a a lo largo, b hacia arriba), con el plato de datos (izquierda) bajando al crecer la probabilidad
  const brazo = (z0) => prisma([[-M.brazo - 4, -2], [0, -4.6], [M.brazo + 4, -2], [M.brazo + 4, 2], [0, 4.6], [-M.brazo - 4, 2]].map(([a, b]) => [a * c - b * s, z0 + a * s + b * c]), -3, 2);
  const nervio = (z0) => L(k.pathOf([[-M.brazo + 8, 0], [0, -2.2], [M.brazo - 8, 0], [0, 2.2]].map(([a, b]) => en([a * c - b * s, 2, z0 + a * s + b * c])), true), { tone: "faint" });
  const brazos = S(brazo(M.zBajo), { tone: "mid" }) + nervio(M.zBajo) + S(brazo(M.zAlto), { tone: "mid" }) + nervio(M.zAlto);

  const colgante = (lado) => {
    const x = lado * M.brazo * c, dz = lado * M.brazo * s, zp = M.zAlto + dz + 14;
    return losa(x - 3.4, 2, 6.8, 4, 0.8, M.zBajo + dz - 5, M.zAlto - M.zBajo + 16, { tone: "mid" }, 0)
      + disco(x, M.zBajo + dz, 1.9, 6, 7, { tone: "mid" }, 16) + disco(x, M.zAlto + dz, 1.9, 6, 7, { tone: "mid" }, 16)
      + S(k.cylinder(x, 4, 6, zp - 3, 3, P, 28), { tone: "mid" })
      + S(k.cylinder(x, 4, 23, zp, 2.4, P, 56, 0.6), { tone: "mid" }) + L(k.ring(x, 4, 20.5, zp + 2.4, P, 56), { tone: "faint" });
  };
  const pila = (x, y, alto, zp, paso) => {
    let marcas = "";
    for (let h = paso; h < alto - 0.5; h += paso) marcas += k.sideArc(x, y, 8, zp + h, P, 24);
    return S(k.cylinder(x, y, 8, zp, alto, P, 32), { tone: "hi", crease: "lo", inner: L(marcas, { tone: "lo" }) })
      + L(k.ring(x, y, 5.4, zp + alto, P, 28), { tone: "faint" });
  };
  // Datos: una pila por las subidas y otra por las bajas, con una marca cada 12 meses
  const sube = va(M.subidas), baja = u + 1 - sube;
  const xi = -M.brazo * c, zi = M.zAlto - M.brazo * s + 16.4, xd = M.brazo * c, zd = M.zAlto + M.brazo * s + 16.4;
  const izquierda = colgante(-1) + pila(xi - 9.4, 4, Math.max(0.3, sube * M.porMes), zi, 12 * M.porMes) + (baja > 0.02 ? pila(xi + 9.4, 4, Math.max(0.3, baja * M.porMes), zi, 12 * M.porMes) : "");
  const derecha = colgante(1) + pila(xd - 9.4, 4, 1.6, zd, 9) + pila(xd + 9.4, 4, 1.6, zd, 9);

  // Mordazas del intervalo y fiel, sobre el mismo arco
  const polar = (a, r) => [r * Math.sin(a), M.zAlto - r * Math.cos(a)];
  const mordaza = (p, lado) => {
    const a = ang(p), b = a + lado * 0.1;
    const [x, z] = polar((a + b) / 2, 52.5);
    return S(prisma([polar(a, 49), polar(a, 56), polar(b, 56), polar(b, 49)], 6.5, 10), { tone: "hi", crease: "lo" }) + D([[x, 10, z]], { size: 0.6 });
  };
  const fiel = S(prisma([[0.9, 4], [0.9, -M.fiel + 8], [0, -M.fiel], [-0.9, -M.fiel + 8], [-0.9, 4]].map(([a, b]) => [a * c - b * s, M.zAlto + a * s + b * c]), 7.6, 8.8), { tone: "hi", lit: true });
  return { brazos, izquierda, mordazaInf: mordaza(va(M.inf), -1), fiel: disco(0, M.zAlto, 2.6, 2, 7.6, { tone: "mid" }) + fiel + disco(0, M.zAlto, 2.6, 8.8, 10.4, { tone: "mid" }) + D([[0, 10.4, M.zAlto]], { tone: "hi" }), mordazaSup: mordaza(va(M.sup), 1), derecha };
}

function leer(u) {
  const i = Math.round(u);
  return M.meses[i] + " · sube " + M.media[i].toFixed(1) + "% · entre " + M.inf[i].toFixed(1) + " y " + M.sup[i].toFixed(1);
}

const capa = (id, html) => `<g data-capa="${id}">${html}</g>`;
const tornillo = (x, y, z, r = 1.4) => L(k.ring(x, y, r, z, P, 14)) + D([[x, y, z]], { size: 0.45 });
const perilla = (x, y, r, z, h) => S(k.cylinder(x, y, r, z, h, P, 28), { tone: "mid" }) + L(k.knurl(x, y, r, z, z + h, 28, P, 0.2)) + D([[x, y, z + h]], { tone: "hi" });

function base() {
  const o = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of k.corners(BASE, 18).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P))) {
    o.push(S(k.cylinder(x, y, 8, -17, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 6, -15.4, 3.4, P, 28), { tone: "mid" }));
  }
  o.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.4), { tone: "mid" }), L(k.planOutline(k.insetPlan(BASE, 5), 0, P)));
  for (const [x, y] of k.corners(BASE, 11)) o.push(tornillo(x, y, 0, 2.2));
  // Nivel de burbuja
  o.push(losa(-112, -14, 12, 30, 3, 0, 3, { tone: "mid" }), L(k.planOutline({ x: -109, y: -8, w: 6, d: 18, r: 3 }, 3, P, 6), { tone: "mid" }));
  o.push(L(k.ring(-106, 1, 2, 3, P, 20), { tone: "hi" }), D([[-106, -11, 3], [-106, 13, 3]]));
  // Columna, escalonada
  o.push(losa(-24, -36, 48, 30, 3, 0, 5, { tone: "mid" }));
  k.corners({ x: -24, y: -36, w: 48, d: 30 }, 4).forEach(([x, y]) => o.push(tornillo(x, y, 5)));
  o.push(losa(-15, -30, 30, 19, 2.5, 5, 6, { tone: "mid" }));
  const fuste = { x: -8, y: -26, w: 16, d: 12, r: 2 };
  o.push(S(k.slabOf(fuste, 11, 88, P, 4, 0.5), { tone: "mid", inner: L([24, 70].map((z) => k.sideSeam(fuste, z, P, 4)).join(""), { tone: "faint" }) }));
  const ranura = [[-3.5, -14, 28], [3.5, -14, 28], [3.5, -14, 44], [-3.5, -14, 44]].map(en);
  o.push(L(k.pathOf(ranura, true)));
  o.push(losa(-10, -28, 20, 16, 2, 99, 5, { tone: "mid" }), D([[-6, -24, 104], [6, -24, 104], [-6, -16, 104], [6, -16, 104]]), S(k.cylinder(0, -20, 4, 104, 2, P, 24), { tone: "mid" }), perilla(0, -20, 3, 106, 4));
  for (const z of [M.zBajo, M.zAlto]) o.push(disco(0, z, 6, -14, -11, { tone: "mid" }), disco(0, z, 3, -11, -3, { tone: "mid" }));
  return o.join("");
}

function escala() {
  const o = [disco(0, M.zBajo, 3, 2, 3.2, { tone: "mid" })];
  o.push(losa(-50, -4, 100, 15, 2, 0, 4, { tone: "mid" }), D([[-45, 7.5, 4], [45, 7.5, 4], [-20, 8.4, 4], [20, 8.4, 4]]));
  o.push(losa(-46, 2, 92, 4.5, 1, 4, 43, { tone: "mid" }));
  const polar = (p, r) => { const a = ((p - 50) * M.gradosPorPunto * Math.PI) / 180; return en([r * Math.sin(a), 6.5, M.zAlto - r * Math.cos(a)]); };
  const arco = (r) => k.pathOf(Array.from({ length: 51 }, (_, q) => polar(q * 2, r)));
  // Corredera de las mordazas (ranura cerrada) y escala de 0 a 100%
  o.push(L(k.pathOf([...Array.from({ length: 51 }, (_, q) => polar(q * 2, 51.6)), ...Array.from({ length: 51 }, (_, q) => polar(100 - q * 2, 53.4))], true), { tone: "faint" }));
  o.push(L(arco(62)));
  let menor = "", mayor = "", centro = "";
  for (let p = 0; p <= 100; p += 2) {
    const d = k.pathOf([polar(p, 62), polar(p, p % 10 ? 64.2 : 66.2)]);
    if (p === 50) centro += d; else if (p % 10) menor += d; else mayor += d;
  }
  o.push(L(menor), L(mayor, { tone: "mid" }), L(centro, { tone: "hi" }));
  o.push(D([[-42, 6.5, 9], [42, 6.5, 9], [-42, 6.5, 43], [42, 6.5, 43]]));
  return o.join("");
}

function frente() {
  const o = [];
  // Caja de pesas de repuesto
  const c = { x: 62, y: 18, w: 46, d: 20, r: 2 };
  o.push(S(k.slabOf(c, 0, 8, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(c, 5.4, P, 4), { tone: "faint" }) }));
  [[71, 5.6, 9], [85, 4.6, 7], [97, 3.6, 5]].forEach(([x, r, h]) => {
    o.push(L(k.ring(x, 28, r + 1.2, 8, P, 28)), S(k.cylinder(x, 28, r, 8, h, P, 28), { tone: "mid" }), S(k.cylinder(x, 28, r * 0.35, 8 + h, 1.6, P, 16), { tone: "mid", crease: "none" }), S(k.cylinder(x, 28, r * 0.6, 9.6 + h, 1.8, P, 20), { tone: "mid" }));
  });
  // Perilla de freno
  o.push(S(k.cylinder(-84, 30, 10, 0, 2, P, 36), { tone: "lo" }), perilla(-84, 30, 7, 2, 6), L(k.lineOnTop([-84, 30], [-84, 37], 8, P), { tone: "hi" }));
  // Regla y placa de rótulo
  o.push(losa(-62, 35, 74, 7.5, 1, 0, 0.7, { tone: "lo", crease: "none" }, 0));
  const t = k.topTicks(-58, 8, 3, 4, 35, 0.7, [2, 3.8], P);
  o.push(L(t.minor), L(t.major, { tone: "mid" }));
  o.push(losa(20, 28, 34, 12, 1.5, 0, 0.9, { tone: "lo", crease: "none" }, 0), L(k.planOutline({ x: 21.4, y: 29.4, w: 31.2, d: 9.2, r: 1 }, 0.9, P, 3), { tone: "faint" }));
  [[31.6, 20], [34, 24], [36.4, 14]].forEach(([y, w]) => o.push(L(k.lineOnTop([25, y], [25 + w, y], 0.9, P), { free: true })));
  return o.join("");
}

const v = pintar(M.inicio);
const svg = k.figureSvg({
  width: 640, height: 420,
  label: "Balanza de dos platos. El plato izquierdo carga una pila por los meses en que subieron los precios y otra por los meses en que bajaron; el derecho carga la creencia inicial. El fiel marca la probabilidad de subida y dos mordazas se cierran a su alrededor.",
  body: [base(), capa("brazos", v.brazos), capa("izquierda", v.izquierda), escala(), capa("mordazaInf", v.mordazaInf), capa("fiel", v.fiel), capa("mordazaSup", v.mordazaSup), capa("derecha", v.derecha), frente()],
});

const live = `
const k = { ${Object.keys(k).join(", ")} };
const M = ${JSON.stringify(M)}, P = ${JSON.stringify(P)};
${[en, S, L, D, losa, prisma, disco, pintar, leer].join("\n")}
(() => {
  const escenario = document.querySelector(".iso-stage"), lienzo = escenario.querySelector("svg");
  const lectura = document.querySelector("[data-readout]"), quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const capas = {}, previa = {};
  lienzo.querySelectorAll("[data-capa]").forEach((n) => { capas[n.dataset.capa] = n; });
  let u = M.inicio, meta = u, cuadro = 0, antes = 0, gira = !quieto.matches, visible = false, espera = 0, pausa = 3;
  const limitar = (x) => Math.min(M.n - 1, Math.max(0, x));
  function dibujar() {
    const r = pintar(u);
    for (const c in r) if (previa[c] !== r[c]) capas[c].innerHTML = previa[c] = r[c];
    const texto = leer(u);
    if (lectura.textContent !== texto) lectura.textContent = texto;
    if (!gira) { escenario.setAttribute("aria-valuenow", String(Math.round(u))); escenario.setAttribute("aria-valuetext", texto); }
  }
  function paso(ahora) {
    const dt = antes ? Math.min((ahora - antes) / 1000, 1 / 30) : 1 / 60;
    antes = ahora;
    if (gira) {
      // Al llegar al último mes descansa y vuelve a empezar; los primeros meses pasan más lento
      if (pausa > 0) { pausa -= dt; meta = u; if (pausa <= 0 && u >= M.n - 1) meta = 0; }
      else if (meta === 0 && u > 0.3) u += (0 - u) * (1 - Math.exp(-dt / 0.5));
      else { meta = u = limitar(u + dt * (1.5 + u * 0.12)); if (u >= M.n - 1) pausa = 3; }
    } else u = quieto.matches || Math.abs(meta - u) < 0.002 ? meta : u + (meta - u) * (1 - Math.exp(-dt / 0.3));
    dibujar();
    cuadro = visible && (gira || u !== meta) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { antes = 0; cuadro = requestAnimationFrame(paso); } };
  const ir = (x) => {
    gira = false; meta = Math.round(limitar(x)); clearTimeout(espera);
    espera = setTimeout(() => { gira = !quieto.matches; pausa = 0.5; arrancar(); }, 5000);
    arrancar();
  };
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "80px 0px" }).observe(escenario);
  const puntero = (ev) => { const c = lienzo.getBoundingClientRect(); ir(((ev.clientX - c.left) / c.width - 0.12) / 0.76 * (M.n - 1)); };
  escenario.addEventListener("pointermove", puntero);
  escenario.addEventListener("pointerdown", puntero);
  escenario.addEventListener("keydown", (ev) => {
    const b = Math.round(gira ? u : meta);
    const a = { ArrowRight: b + 1, ArrowLeft: b - 1, ArrowUp: b + 12, ArrowDown: b - 12, Home: 0, End: M.n - 1 }[ev.key];
    if (a === undefined) return;
    ev.preventDefault(); ir(a);
  });
  dibujar();
})();
`;

const total = SUBIDAS[N - 1];
guardar("FND-01", {
  titulo: "FND-01 · Balanza de la creencia", live,
  cuerpo: k.plateHtml({
    fig: "Fig FND-01", title: "Balanza de la creencia", hint: "Mueve el cursor · flechas", readout: leer(M.inicio),
    keys: [
      { mark: "lit", label: "Fiel: probabilidad estimada de que los precios suban el mes siguiente" },
      { mark: "raised", label: "Pilas de la izquierda: meses con subida y meses sin subida" },
      { mark: "edge", label: "Mordazas: rango donde cae la probabilidad con 95% de confianza" },
    ],
    caption: `El plato derecho lleva la creencia inicial: una subida y una baja imaginarias, es decir, 50 y 50. En el izquierdo se apila cada mes real del índice de precios de Lima. El fiel no mide peso, marca la probabilidad de subida de 0 a 100%. Con más meses, las mordazas se cierran. De ${M.meses[0]} a ${M.meses[N - 1]} hubo ${total} subidas en ${N} meses: la estimación queda en ${metricas["Prob. de subida final (%)"].toFixed(1)}%, entre ${metricas["IC 95% inferior (%)"].toFixed(1)}% y ${metricas["IC 95% superior (%)"].toFixed(1)}%. Con la primera mitad se esperaba ${metricas["Predicho 1ra mitad (%)"].toFixed(1)}% y en la segunda subió ${metricas["Observado 2da mitad (%)"].toFixed(1)}% de los meses.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Balanza de la creencia: izquierda y derecha cambian de mes, arriba y abajo saltan un año" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${M.inicio}" aria-valuetext="${leer(M.inicio)}">${svg}</div>`,
  }),
});
