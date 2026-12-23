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

const { datos } = celda("QNT-07", "bvl_diario");
const RETORNOS = datos.retornos_oos;
const VAR = datos.var_evt;
const ES = datos.es_evt;

// Histograma real: cuántos días cayó cada variación, en pasos de 0.5 %.
const ANCHO_BIN = 0.5;
const BIN0 = Math.floor(Math.min(...RETORNOS) / ANCHO_BIN);
const BIN1 = Math.floor(Math.max(...RETORNOS) / ANCHO_BIN);
const BARRAS = [];
for (let b = BIN0; b <= BIN1; b++) BARRAS.push({ desde: b * ANCHO_BIN, dias: RETORNOS.filter((r) => Math.floor(r / ANCHO_BIN) === b).length });

// Paradas de la sonda: cada 0.1 % de pérdida, más los dos topes exactos. De izquierda (peor) a derecha.
const PERDIDAS = [...Array.from({ length: 55 }, (_, i) => i / 10), VAR, ES].sort((a, b) => b - a);
const PEORES = PERDIDAS.map((p) => RETORNOS.filter((r) => r < -p).length);

const U = 20; // unidades por cada 1 %
const X0 = 14; // lugar de la variación cero
const H = 0.8; // alto por cada día
const Z0 = 7; // cara donde nacen las barras
const ZVIGA = 60;
const YB = -6, DB = 32; // fondo de las barras
const YS = YB + DB / 2; // línea de la sonda
const LARGO = 62;
const BASE = { x: -116, y: -52, w: 232, d: 108, r: 4 };

const P = k.fitProjection(
  [...k.boxCorners(BASE, -22, 0), [-100, -40, 92], [100, -40, 92], [0, 10, 112]],
  ANCHO, ALTO, { pad: 52, azimuth: 57, elevation: 30 },
);

function xDe(retorno) { return X0 + retorno * U; }
// La sonda apoya su punta en la barra más alta que tiene debajo.
function apoyo(x) {
  let z = 0;
  for (const b of BARRAS) {
    const a = xDe(b.desde), dist = Math.max(a - x, x - (a + 0.5 * U), 0);
    z = Math.max(z, b.dias * H * Math.min(1, Math.max(0, 2 - dist / 1.4)));
  }
  return Z0 + z;
}
function escena(t) {
  const i = Math.min(Math.floor(t), PERDIDAS.length - 2);
  const x = xDe(-(PERDIDAS[i] + (PERDIDAS[i + 1] - PERDIDAS[i]) * (t - i)));
  const z = apoyo(x), zb = ZVIGA - 3;
  const partes = {};
  // La sonda va detrás de las barras que quedan a su derecha.
  const ranura = BARRAS.filter((b) => xDe(b.desde) <= x).length;
  for (let j = 0; j <= BARRAS.length; j++) partes["s" + j] = "";
  let anillos = "";
  for (let a = 10; a < LARGO; a += 5) if (z + a < zb - 1) anillos += k.sideArc(x, YS, 2.2, z + a, P, 14);
  partes["s" + ranura] =
    cil(x, YS, 1.3, z, 3, { lit: true, crease: "none", n: 20 }) +
    cil(x, YS, 3, z + 3, 3, { lit: true, crease: "lo", n: 24 }) +
    cil(x, YS, 2.2, z + 6, zb - z - 6, { lit: true, crease: "none", n: 24, inner: k.lineSvg(anillos, { tone: "mid" }) });
  let altos = "";
  for (let a = 10; a < LARGO; a += 5) if (z + a > ZVIGA + 12) altos += k.sideArc(x, YS, 2.2, z + a, P, 14);
  partes.carro =
    caja(x - 9, -30, 18, 7, ZVIGA - 5, 16, { r: 1.4 }) +
    puntos([[x - 6, -26.5, ZVIGA + 11], [x + 6, -26.5, ZVIGA + 11]]) +
    caja(x - 5, -23, 10, YS + 29, zb, 8, { r: 2.5 }) +
    puntos([[x, -18, zb + 8], [x, -6, zb + 8]]) +
    perilla(x + 7.4, -13, 2.6, zb + 1, 6) +
    cil(x, YS, 4, zb + 8, 3, { n: 30, b: 0.3 }) +
    cil(x, YS, 2.2, zb + 11, z + LARGO - zb - 11, { lit: true, crease: "none", n: 24, inner: k.lineSvg(altos, { tone: "mid" }) }) +
    cil(x, YS, 3.2, z + LARGO, 2.5, { lit: true, crease: "lo", n: 26 });
  partes.indice = caja(x - 0.8, 41, 1.6, 4.5, 0.8, 1.6, { r: 0.3, b: 0, tone: "hi", crease: "none" });
  return partes;
}
function lectura(i) {
  const p = PERDIDAS[i], tope = p === VAR ? "VaR · " : p === ES ? "ES · " : "";
  return tope + "pérdida " + p.toFixed(2) + " % · " + PEORES[i] + " de " + RETORNOS_N + " días peores";
}
const RETORNOS_N = RETORNOS.length;

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -22, 22, P)}"/>`];
  for (const [x, y] of [[-100, -38], [-100, 42], [100, -38], [100, 42]]) out.push(cil(x, y, 8, -22, 2, { tone: "lo" }), cil(x, y, 5, -20, 4));
  // Bloque de granito con una cama más alta para el relieve
  out.push(caja(BASE.x, BASE.y, BASE.w, BASE.d, -16, 16, { r: 4, b: 1.4, n: 5, inner: k.lineSvg(k.sideSeam(BASE, -12, P, 5), { tone: "faint" }) }));
  out.push(k.lineSvg(k.planOutline(k.insetPlan(BASE, 4), 0, P, 4), { tone: "faint" }));
  const t = k.corners(BASE, 9);
  out.push(k.lineSvg(t.map(([x, y]) => k.ring(x, y, 2, 0, P, 16)).join(""), { tone: "lo" }), puntos(t.map(([x, y]) => [x, y, 0]), 0.5));
  return out.join("");
}
function poste(x) {
  return caja(x - 9, -47, 18, 20, 0, 4, { r: 2 }) + puntos([[x - 6, -44, 4], [x + 6, -44, 4], [x - 6, -30, 4], [x + 6, -30, 4]]) +
    caja(x - 5, -42, 10, 10, 4, ZVIGA - 4, { r: 1.4, inner: k.lineSvg(k.sideSeam({ x: x - 5, y: -42, w: 10, d: 10, r: 1.4 }, 10, P, 3) + k.sideSeam({ x: x - 5, y: -42, w: 10, d: 10, r: 1.4 }, ZVIGA - 6, P, 3), { tone: "faint" }) });
}
function tope(valor, alto) {
  const x = xDe(-valor), z = ZVIGA + 12;
  return caja(x - 4, -43, 8, 12, z, 4, { r: 1 }) + caja(x - 0.9, -43, 1.8, 12, z + 4, alto, { r: 0.3, b: 0, tone: "hi", crease: "lo" }) + perilla(x + 6.4, -37, 2.2, z, 5);
}
function viga() {
  const out = [];
  // Guías que dan la vuelta a las caras visibles de la viga
  const plan = { x: -108, y: -43, w: 216, d: 12, r: 1 };
  const guias = [ZVIGA + 3, ZVIGA + 9].map((z) => k.sideSeam(plan, z, P, 3)).join("");
  out.push(caja(-108, -43, 216, 12, ZVIGA, 12, { r: 1, b: 0.8, inner: k.lineSvg(guias, { tone: "faint" }) }));
  out.push(puntos([[-104, -37, ZVIGA + 12], [104, -37, ZVIGA + 12]], 0.5));
  out.push(tope(ES, 14), tope(VAR, 14));
  out.push(cil(92, -37, 5.4, ZVIGA + 12, 2, { tone: "lo" }), perilla(92, -37, 4.4, ZVIGA + 14, 5));
  return out.join("");
}
function barra(b) {
  const x = xDe(b.desde);
  if (!b.dias) return "";
  const enCola = b.desde + ANCHO_BIN <= -VAR;
  return caja(x, YB, ANCHO_BIN * U, DB, Z0, b.dias * H, { r: 0.2, b: b.dias > 4 ? 0.4 : 0, n: 2, tone: enCola ? "hi" : "mid" });
}
function cama() {
  const x0 = xDe(BARRAS[0].desde) - 6, x1 = xDe(BARRAS[BARRAS.length - 1].desde + ANCHO_BIN) + 6;
  const cero = xDe(0);
  return caja(x0, YB - 6, x1 - x0, DB + 12, 0, Z0, { r: 1.5, b: 0.6 }) +
    k.lineSvg(k.lineOnTop([cero, YB + DB], [cero, YB + DB + 6], Z0, P), { tone: "hi" }) +
    puntos([[x0 + 3, YB - 3, Z0], [x0 + 3, YB + DB + 3, Z0], [x1 - 3, YB - 3, Z0], [x1 - 3, YB + DB + 3, Z0]], 0.5);
}
function regla() {
  const a = xDe(-5.5), b = xDe(4), y = 40.5;
  let menor = "", mayor = "";
  for (let v = -55; v <= 40; v += 2.5) {
    const grande = v % 10 === 0;
    const d = k.lineOnTop([xDe(v / 10), y + 7], [xDe(v / 10), y + 7 - (grande ? 4 : 2)], 0.8, P);
    if (grande) mayor += d; else menor += d;
  }
  // Muescas de los dos topes, de borde a borde de la regla
  const muescas = [VAR, ES].map((v) => k.lineOnTop([xDe(-v), y], [xDe(-v), y + 7], 0.8, P)).join("");
  return caja(a - 4, y, b - a + 8, 7, 0, 0.8, { r: 0.6, b: 0, tone: "lo", crease: "lo" }) + k.lineSvg(menor, { tone: "lo" }) + k.lineSvg(mayor, { tone: "mid" }) + k.lineSvg(muescas, { tone: "hi" });
}

function placa() {
  const x = 30, y = -49, linea = (dy, l) => k.lineSvg(k.lineOnTop([x + 6, y + dy], [x + 6 + l, y + dy], 1, P), { tone: "lo", free: true });
  return caja(x, y, 44, 11, 0, 1, { r: 1.5, b: 0.3 }) + linea(3, 30) + linea(5.5, 22) + linea(8, 26) + puntos([[x + 3, y + 5.5, 1], [x + 41, y + 5.5, 1]]);
}

const INICIO = PERDIDAS.indexOf(VAR);
const inicial = escena(INICIO);
const dinamica = (capa) => ({ capa, html: inicial[capa] });
const capas = [
  base(), placa(), poste(-96), poste(96), viga(), cama(), regla(), dinamica("indice"),
  dinamica("s0"),
  ...BARRAS.flatMap((b, j) => [barra(b), dinamica("s" + (j + 1))]),
  dinamica("carro"),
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

const irA = (p) => PERDIDAS.indexOf(p);
const live = paginaViva({
  funciones: [caja, cil, puntos, perilla, xDe, apoyo, escena, lectura],
  valores: { P, PERDIDAS, PEORES, BARRAS, VAR, ES, U, X0, H, Z0, ZVIGA, YS, LARGO, RETORNOS_N },
  n: PERDIDAS.length, inicio: INICIO, paradas: [VAR, ES, 2, 0.2, 1].map(irA), pausa: 3, suave: 0.5,
  desde: fraccion([xDe(-PERDIDAS[0]), YS, Z0]), hasta: fraccion([xDe(0), YS, Z0]),
});

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: "Medidor de profundidad sobre un histograma en relieve de las variaciones diarias de la bolsa de Lima. Una sonda baja en el extremo de las pérdidas, con topes en el VaR y en el ES.",
  body: capasHtml(capas),
});
const mil = (f) => f.slice(0, 7);
const cuerpo = k.plateHtml({
  fig: "Fig QNT-07",
  title: "Medidor de profundidad",
  hint: "Mueve el cursor · flechas",
  readout: lectura(INICIO),
  keys: [
    { mark: "lit", label: "Sonda: baja hasta tocar cuántos días hubo con esa pérdida" },
    { mark: "edge", label: `Topes de la viga: VaR en ${VAR.toFixed(2)} % y ES en ${ES.toFixed(2)} %` },
    { mark: "raised", label: "Relieve: más alto, más días con esa variación" },
  ],
  caption: `La sonda recorre las variaciones diarias de la Bolsa de Lima, de los días normales hacia las peores caídas. El relieve usa ${RETORNOS_N} de los ${datos.n_oos} días de prueba (${mil(datos.fechas_oos[0])} a ${mil(datos.fechas_oos[RETORNOS_N - 1])}). El primer tope es el VaR al 99 %: solo 1 de cada 100 días debería perder más de ${VAR.toFixed(2)} %. El segundo es el ES, la pérdida promedio de esos días malos: ${ES.toFixed(2)} %. En los ${datos.n_oos} días de prueba el VaR se superó ${datos.quiebres_evt} veces, cerca de lo esperado. La campana normal habría puesto el tope en ${datos.var_normal.toFixed(2)} %, demasiado cerca.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Pérdida diaria que mide la sonda: flechas izquierda y derecha" aria-valuemin="0" aria-valuemax="${PERDIDAS.length - 1}" aria-valuenow="${INICIO}" aria-valuetext="${lectura(INICIO)}">${svg}</div>`,
});

guardar("QNT-07", { titulo: "QNT-07 · Medidor de profundidad", cuerpo, live });
