import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;

// Estas funciones se usan dos veces: aquí para el dibujo inicial y en la página para el movimiento.
function caja(x, y, w, d, z, h, o = {}) {
  const { r = 1, b = 0.4, n = 3, tone = "mid", ...estilo } = o;
  return k.solidSvg(k.slabOf({ x, y, w, d, r }, z, h, P, n, b), { tone, ...estilo });
}
function cil(x, y, r, z, h, o = {}) {
  const { b = 0, n = 28, tone = "mid", ...estilo } = o;
  return k.solidSvg(k.cylinder(x, y, r, z, h, P, n, b), { tone, ...estilo });
}
function puntos(lista, size = 0.45, tone = "mid") {
  return k.dotsSvg(k.pointsAt(lista, P), { size, tone });
}
function perilla(x, y, r, z, h, tone = "mid") {
  return cil(x, y, r, z, h, { tone }) + k.lineSvg(k.knurl(x, y, r, z, z + h, Math.round(r * 6), P, 0.2), { tone: "lo" }) + puntos([[x, y, z + h]], 0.5, "hi");
}

const { datos, metricas } = celda("PHY-05", "pbi_mensual");
const TIEMPOS = datos.t_difusion;
const CURVAS = datos.curvas;
const EQ = datos.equilibrio;

// Pozos: lugar sobre la bandeja, sigla y, si hace falta, sitio del rótulo. El calor sale de CURVAS; los que no están ahí quedan vacíos.
const LUGAR = {
  "PBI mensual": [-98, -4, "PBI"],
  Manufactura: [-34, -44, "MANUF", 15, 12],
  Importaciones: [-46, 24, "IMPORT"],
  "IPC Lima": [50, -20, "IPC"],
  "Tasa interb.": [108, -46, "TASA"],
  "Tipo cambio": [50, 34, "CAMBIO"],
  "Cobre LME": [105, 32, "COBRE"],
};
const POZOS = datos.nodos.map((nombre) => ({ nombre, x: LUGAR[nombre][0], y: LUGAR[nombre][1], sigla: LUGAR[nombre][2], dx: LUGAR[nombre][3] ?? 0, dy: LUGAR[nombre][4] ?? 14 }));
const PRIMERO = metricas["Primer receptor"];

const BASE = { x: -142, y: -78, w: 284, d: 156, r: 16 };
const BANDEJA = { x: -132, y: -68, w: 264, d: 122, r: 10 };
const Z0 = 4; // cara de la bandeja
const ZC = Z0 + 4; // borde de los pozos
const ALTURA = 46; // altura de una columna con todo el calor
const RIEL = { x0: -112, x1: 70, y: 62 };

const P = k.fitProjection(
  [...k.boxCorners(BASE, -18, 0), [-98, -14, 74], [-34, -54, 74], [104, -54, 74]],
  ANCHO, ALTO, { pad: 50, azimuth: 50, elevation: 34 },
);
POZOS.sort((a, b) => k.depthOf([a.x, a.y, 0], P) - k.depthOf([b.x, b.y, 0], P));

function calorEn(nombre, t) {
  const c = CURVAS[nombre];
  if (!c) return 0;
  const i = Math.min(Math.floor(t), c.length - 2);
  return c[i] + (c[i + 1] - c[i]) * (t - i);
}
function escena(t) {
  const partes = {};
  POZOS.forEach((p, i) => {
    const h = 0.5 + calorEn(p.nombre, t) * ALTURA;
    partes["hg" + i] = cil(p.x, p.y, 6, ZC, h, { tone: CURVAS[p.nombre] ? "hi" : "lo", crease: "lo", b: 0.5, n: 36, lit: p.nombre === PRIMERO });
  });
  const x = RIEL.x0 + ((RIEL.x1 - RIEL.x0) * t) / (TIEMPOS.length - 1);
  partes.cursor =
    caja(x - 5, RIEL.y - 2, 10, 8, 3, 4, { r: 1.5 }) +
    caja(x - 0.8, RIEL.y + 6, 1.6, 4, 3.4, 1.4, { r: 0.4, b: 0, tone: "hi" }) +
    perilla(x, RIEL.y + 2, 2.8, 7, 5);
  return partes;
}
function lectura(i) {
  return "t " + TIEMPOS[i].toFixed(1) + " · PBI " + CURVAS["PBI mensual"][i].toFixed(2) + " · " + PRIMERO + " " + CURVAS[PRIMERO][i].toFixed(2);
}

function base() {
  const pies = k.corners(BASE, 15).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -18, 18, P)}"/>`];
  for (const [x, y] of pies) out.push(cil(x, y, 9, -18, 2, { tone: "lo" }), cil(x, y, 7, -16, 6));
  out.push(caja(BASE.x, BASE.y, BASE.w, BASE.d, -10, 10, { r: BASE.r, b: 1.4, n: 10, inner: k.lineSvg(k.sideSeam(BASE, -5, P, 10), { tone: "faint" }) }));
  out.push(k.lineSvg(k.planOutline(k.insetPlan(BASE, 4), 0, P, 10), { tone: "faint" }));
  out.push(caja(BANDEJA.x, BANDEJA.y, BANDEJA.w, BANDEJA.d, 0, Z0, { r: BANDEJA.r, b: 1, n: 8 }));
  out.push(k.lineSvg(k.planOutline(k.insetPlan(BANDEJA, 4), Z0, P, 8), { tone: "lo" }));
  const t = k.corners(BANDEJA, 10);
  out.push(k.lineSvg(t.map(([x, y]) => k.ring(x, y, 2, Z0, P, 16)).join(""), { tone: "lo" }), puntos(t.map(([x, y]) => [x, y, Z0]), 0.5));
  return out.join("");
}

// Canal recto entre dos pozos: el ancho del mercurio es proporcional a |r|.
function canal({ origen, destino, r }) {
  const a = POZOS.find((p) => p.nombre === origen), b = POZOS.find((p) => p.nombre === destino);
  const largo = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / largo, uy = (b.y - a.y) / largo;
  const franja = (ancho) => [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, f]) => [a.x + ux * largo * f - (uy * s * ancho) / 2, a.y + uy * largo * f + (ux * s * ancho) / 2]);
  const ancho = Math.abs(r) * 15;
  return (
    k.solidSvg(k.extrude(franja(ancho + 4), Z0, 1.8, P, { bevel: 0.3 }), { tone: "mid" }) +
    k.solidSvg(k.extrude(franja(ancho), Z0 + 1.8, 0.5, P), { tone: "hi", crease: "none" })
  );
}

function soporte(p) {
  const x = p.x - 10, y = p.y - 15, frente = y + 4, alto = 58;
  const marcas = (paso, largo) => {
    let d = "";
    for (let v = 0; v <= 1.0001; v += paso) {
      const z = ZC + v * ALTURA;
      d += k.segment([x, frente, z], [x + largo, frente, z], P) + k.segment([x + 20, frente, z], [x + 20 - largo, frente, z], P);
    }
    return d;
  };
  const zEq = ZC + EQ * ALTURA;
  return (
    caja(x - 2, y - 1, 24, 6, Z0, 3, { r: 1.2 }) +
    caja(x, y, 20, 4, Z0 + 3, alto - 3, { r: 0.1, inner: k.lineSvg(k.segment([x + 20, frente, Z0 + 3], [x + 20, frente, Z0 + alto], P), { tone: "lo" }) + k.lineSvg(marcas(0.1, 2), { tone: "lo" }) + k.lineSvg(marcas(0.5, 3.6), { tone: "mid" }) }) +
    (CURVAS[p.nombre] ? k.lineSvg(k.segment([x, frente, zEq], [x + 20, frente, zEq], P), { tone: "hi" }) : "")
  );
}
function collar(p) {
  return cil(p.x, p.y, 12, Z0, 1.6, { tone: "lo", n: 40 }) + cil(p.x, p.y, 10, Z0 + 1.6, 2.4, { n: 40, b: 0.4 }) + k.lineSvg(k.ring(p.x, p.y, 7.2, ZC, P, 36), { tone: "lo" }) +
    puntos([0, 1, 2, 3].map((i) => [p.x + 8.6 * Math.cos(i * 1.571 + 0.78), p.y + 8.6 * Math.sin(i * 1.571 + 0.78), ZC]), 0.4);
}
function tapa(p) {
  const z = Z0 + 58;
  return caja(p.x - 10, p.y - 15, 20, 4, z, 2.4, { r: 0.8 }) + caja(p.x - 4, p.y - 15, 8, 19, z + 2.4, 3, { r: 2 }) + perilla(p.x, p.y, 3.2, z + 5.4, 4);
}
function rotulo(p) {
  const w = p.sigla.length * 3.4 + 7, x = p.x + p.dx - w / 2, y = p.y + p.dy;
  return caja(x, y, w, 7, Z0, 0.8, { r: 1.2, b: 0, tone: "lo", crease: "none" }) + k.faceTextSvg(k.topMatrix([p.x + p.dx, y + 5.2], Z0 + 0.8, P, "x"), p.sigla, { size: 4.6, tone: "hi", anchor: "middle" });
}

function riel() {
  const { x0, x1, y } = RIEL;
  const out = [caja(x0 - 12, y - 2, 6, 8, 0, 7, { r: 1.2 }), caja(x0 - 6, y, x1 - x0 + 12, 4, 0, 3, { r: 0.8 })];
  const regla = { x: x0 - 3, y: y + 7, w: x1 - x0 + 6, d: 6.5 };
  out.push(caja(regla.x, regla.y, regla.w, regla.d, 0, 0.7, { tone: "lo", crease: "none", b: 0 }));
  let menor = "", mayor = "";
  const tMax = TIEMPOS[TIEMPOS.length - 1];
  for (let v = 0; v <= tMax; v++) {
    const x = x0 + ((x1 - x0) * v) / tMax;
    const d = k.lineOnTop([x, regla.y], [x, regla.y + (v % 5 ? 2.2 : 4.2)], 0.7, P);
    if (v % 5) menor += d; else mayor += d;
  }
  out.push(k.lineSvg(menor, { tone: "lo" }), k.lineSvg(mayor, { tone: "mid" }));
  out.push(puntos([[x0 - 9, y + 2, 7]], 0.5));
  return out.join("");
}
function placa() {
  const x = 88, y = 60, z = 1;
  const linea = (dy, l) => k.lineSvg(k.lineOnTop([x + 6, y + dy], [x + 6 + l, y + dy], z, P), { tone: "lo", free: true });
  return caja(RIEL.x1 + 6, RIEL.y - 2, 6, 8, 0, 7, { r: 1.2 }) + puntos([[RIEL.x1 + 9, RIEL.y + 2, 7]], 0.5) +
    caja(x, y, 40, 12, 0, z, { r: 1.5, b: 0.3 }) + linea(3.4, 28) + linea(6, 20) + linea(8.6, 24) + puntos([[x + 3, y + 6, z], [x + 37, y + 6, z]], 0.45);
}

const INICIO = 6;
const inicial = escena(INICIO);
const capas = [
  base(),
  ...datos.aristas.map(canal),
  ...POZOS.flatMap((p, i) => [soporte(p) + collar(p), { capa: "hg" + i, html: inicial["hg" + i] }, tapa(p) + rotulo(p)]),
  riel(),
  { capa: "cursor", html: inicial.cursor },
  placa(),
];

// ---------- Página ----------
const capasHtml = (capas) => capas.map((c) => (typeof c === "string" ? c : `<g data-capa="${c.capa}">${c.html}</g>`)).join("");
const fraccion = (punto) => Number((k.iso(punto, P)[0] / ANCHO).toFixed(4));

function paginaViva({ funciones, valores, n, inicio, paradas, pausa, suave, desde, hasta }) {
  return `
(() => {
  const k = { iso, depthOf, cameraOf, pathOf, slabOf, cylinder, extrude, solidSvg, lineSvg, dotsSvg, pointsAt, knurl, sideArc, sideSeam, ring, segment, lineOnTop, onTop, planOutline, translateAlong, faceTextSvg, topMatrix };
  ${Object.entries(valores).map(([nombre, v]) => `const ${nombre} = ${JSON.stringify(v)};`).join("\n  ")}
  ${funciones.map(String).join("\n  ")}
  const N = ${n}, PARADAS = ${JSON.stringify(paradas)}, DESDE = ${desde}, HASTA = ${hasta};
  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const salida = document.querySelector("[data-readout]");
  const nodos = {};
  lienzo.querySelectorAll("[data-capa]").forEach((g) => { nodos[g.dataset.capa] = g; });
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const limitar = (v) => Math.min(N - 1, Math.max(0, v));
  let actual = ${inicio}, meta = actual, dibujado = null, cuadro = 0, previo = 0, reloj = 0, parada = -1, visible = false, espera = 0;
  let recorrido = !quieto.matches;

  function dibujar() {
    if (actual !== dibujado) {
      dibujado = actual;
      const partes = escena(actual);
      for (const nombre in partes) nodos[nombre].innerHTML = partes[nombre];
    }
    const i = Math.round(actual), texto = lectura(i);
    if (salida.textContent !== texto) salida.textContent = texto;
    if (!recorrido && escenario.getAttribute("aria-valuenow") !== String(i)) {
      escenario.setAttribute("aria-valuenow", String(i));
      escenario.setAttribute("aria-valuetext", texto);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 20) : 1 / 60;
    previo = ahora;
    if (quieto.matches) recorrido = false;
    if (recorrido) {
      reloj += dt;
      if (parada < 0 || reloj > ${pausa}) { parada = (parada + 1) % PARADAS.length; reloj = 0; meta = PARADAS[parada]; }
    }
    actual = quieto.matches ? meta : actual + (meta - actual) * (1 - Math.exp(-dt / ${suave}));
    if (Math.abs(meta - actual) < 0.004) actual = meta;
    dibujar();
    cuadro = visible && (recorrido || actual !== meta) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const moverA = (i) => {
    recorrido = false;
    meta = limitar(i);
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 4000);
    arrancar();
  };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; arrancar(); }, { rootMargin: "80px 0px" }).observe(escenario);
  const dePuntero = (e) => {
    const c = lienzo.getBoundingClientRect();
    moverA(Math.round((((e.clientX - c.left) / c.width - DESDE) / (HASTA - DESDE)) * (N - 1)));
  };
  escenario.addEventListener("pointermove", dePuntero);
  escenario.addEventListener("pointerdown", dePuntero);
  escenario.addEventListener("keydown", (e) => {
    const i = Math.round(recorrido ? actual : meta), orden = [...PARADAS].sort((a, b) => a - b);
    const destino = {
      ArrowRight: i + (e.shiftKey ? 5 : 1), ArrowLeft: i - (e.shiftKey ? 5 : 1),
      ArrowUp: orden.find((p) => p > i) ?? N - 1, ArrowDown: orden.filter((p) => p < i).pop() ?? 0,
      Home: 0, End: N - 1,
    }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    moverA(destino);
  });
  dibujar();
})();
`;
}

const live = paginaViva({
  funciones: [caja, cil, puntos, perilla, calorEn, escena, lectura],
  valores: { P, TIEMPOS, CURVAS, PRIMERO, POZOS, ZC, ALTURA, RIEL },
  n: TIEMPOS.length, inicio: INICIO, paradas: [0, 1, 3, 6, 12, 22, 40, 59], pausa: 2.4, suave: 0.45,
  desde: fraccion([RIEL.x0, RIEL.y, 3]), hasta: fraccion([RIEL.x1, RIEL.y, 3]),
});

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: "Bandeja con siete pozos de mercurio unidos por canales. La columna del PBI mensual baja y las de las series conectadas suben, primero la de Manufactura.",
  body: capasHtml(capas),
});
const fuera = datos.nodos.filter((n) => !CURVAS[n]);
const cuerpo = k.plateHtml({
  fig: "Fig PHY-05",
  title: "Pozos de mercurio",
  hint: "Mueve el cursor · flechas",
  readout: lectura(INICIO),
  keys: [
    { mark: "lit", label: `${PRIMERO}: la primera serie que recibe el shock` },
    { mark: "raised", label: "Altura de la columna: parte del shock que tiene cada serie" },
    { mark: "flat", label: "Ancho del canal: fuerza de la correlación entre dos series" },
  ],
  caption: `Se vierte todo el shock en el pozo del PBI mensual y el mercurio se reparte por los canales. Al mover el reloj del frente, la columna del PBI baja y las otras suben. En el primer paso (t ${TIEMPOS[1].toFixed(2)}) ${PRIMERO} ya tiene ${CURVAS[PRIMERO][1].toFixed(2)} e Importaciones ${CURVAS.Importaciones[1].toFixed(2)}. Al final las ${Object.keys(CURVAS).length} series conectadas se acercan a ${EQ.toFixed(2)} cada una, la raya clara de cada escala. ${fuera.join(" y ")} no tienen enlace con el grupo y quedan vacíos. El tiempo no está en meses: solo ordena la difusión. Los canales son correlaciones de variaciones mensuales, no causas.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Tiempo de difusión: flechas izquierda y derecha" aria-valuemin="0" aria-valuemax="${TIEMPOS.length - 1}" aria-valuenow="${INICIO}" aria-valuetext="${lectura(INICIO)}">${svg}</div>`,
});

guardar("PHY-05", { titulo: "PHY-05 · Pozos de mercurio", cuerpo, live });
