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

const { datos, metricas } = celda("QNT-10", "importaciones_fob");
const REAL = datos.real_oos;
const ORIGENES = datos.fechas_origen.map((f) => f.slice(0, 7));
const ETS = datos.mase_ets_origen;
const INGENUO = datos.mase_base_origen;
const MESES = REAL.length / ORIGENES.length; // meses que se pronostican en cada tope
const GANA = ETS.map((e, i) => e < INGENUO[i]);

const PASO_MES = 3.3;
const X0 = -112; // primer mes
const XF = X0 + REAL.length * PASO_MES; // final de la cinta de meses
const ALTO_B = 36 / Math.max(...REAL);
const Z0 = 4; // cara donde nacen las barras
const Z_TAPA = 46; // techo de la compuerta
const CASA = { x: XF + 10, w: 34 };
const MASTIL = { z: 58, alto: 56, unidad: 30, w: 26 }; // 30 unidades de alto por cada punto de error

const P = k.fitProjection(
  [[-136, 40, -34], [CASA.x + CASA.w + 8, 40, -34], [CASA.x + CASA.w + 8, -30, 58], [-112, -10, 118], [40, -10, 118]],
  ANCHO, ALTO, { pad: 40, azimuth: 55, elevation: 30 },
);

function xTope(t) { return X0 + t * MESES * PASO_MES; }
function entre(serie, t) {
  const i = Math.min(Math.floor(t), serie.length - 2);
  return serie[i] + (serie[i + 1] - serie[i]) * (t - i);
}
// Aguja que sube y baja por el borde de la escala del mástil: lado -1 a la izquierda, 1 a la derecha.
function aguja(x, lado, error, lit) {
  const z = MASTIL.z + 5 + error * MASTIL.unidad, w = 11, xa = lado < 0 ? x - MASTIL.w / 2 - 4 : x + MASTIL.w / 2 + 4 - w;
  return caja(xa, -3, w, 3, z - 1.1, 2.2, { r: 0.3, b: 0, tone: "hi", lit, crease: "none" }) +
    caja(lado < 0 ? xa - 5 : xa + w, -4.5, 5, 6, z - 3, 6, { r: 1.2, b: 0.3, tone: "hi", lit, crease: lit ? "lo" : "faint" });
}
function escena(t) {
  const x = xTope(t), xc = x - 3, partes = {};
  // Compuerta: persiana que sale de la caja de la derecha y tapa todo lo que viene después del tope
  const largo = CASA.x - x;
  let tablas = "";
  for (let a = 5; a < largo; a += 5) tablas += k.pathOf([[x + a, 13, Z0], [x + a, 13, Z_TAPA], [x + a, -13, Z_TAPA]].map((p) => k.iso(p, P)));
  partes.tapa = caja(x, -13, largo, 26, Z0, Z_TAPA - Z0, { r: 0, b: 0, crease: "lo", inner: k.lineSvg(tablas, { tone: "lo" }) });
  partes.atras = caja(xc - 8, -25, 16, 10, 8, 5, { r: 1.4 }) + caja(xc - 3, -22, 6, 5, 13, Z_TAPA - 9, { r: 1 });
  partes.frente =
    caja(xc - 8, 16, 16, 10, 8, 5, { r: 1.4 }) + puntos([[xc - 5.5, 23.5, 13], [xc + 5.5, 23.5, 13]]) +
    caja(xc - 3, 18, 6, 5, 13, Z_TAPA - 9, { r: 1 }) +
    caja(xc - 4, -23, 8, 47, Z_TAPA + 4, 5, { r: 1.6, b: 0.6 }) +
    puntos([[xc, -19, Z_TAPA + 9], [xc, 20, Z_TAPA + 9]], 0.5) +
    perilla(xc, 14, 3.2, Z_TAPA + 9, 5) +
    caja(xc - 1, 26, 2, 8, 8.4, 1.8, { r: 0.4, b: 0, tone: "hi", crease: "none" });
  partes.mastil = mastil(xc) + aguja(xc, 1, entre(INGENUO, t), false) + aguja(xc, -1, entre(ETS, t), true);
  // Cada tope deja su clavija: alta si ganó ETS, baja si no
  ORIGENES.forEach((_, i) => {
    const sale = Math.min(1, Math.max(0, t - i + 1));
    partes["c" + i] = cil(xTope(i) - 3, 37, 1.9, 2, 1 + (GANA[i] ? 8 : 1.5) * sale, { n: 20, tone: GANA[i] && sale > 0.5 ? "hi" : "mid" });
  });
  return partes;
}
function mastil(x) {
  const { z, alto, unidad, w } = MASTIL, zb = Z_TAPA + 9, frente = -3, a = x - w / 2, b = x + w / 2;
  let menor = "", mayor = "";
  for (let i = 0; i <= 16; i++) {
    const h = z + 5 + (i / 10) * unidad, l = i % 5 ? 2.6 : 4.8;
    const d = k.segment([a, frente, h], [a + l, frente, h], P) + k.segment([b, frente, h], [b - l, frente, h], P);
    if (i % 5) menor += d; else mayor += d;
  }
  const eje = k.segment([x, frente, z], [x, frente, z + alto], P) + k.segment([b, frente, z], [b, frente, z + alto], P);
  return caja(x - 7, -10, 14, 12, zb, z - zb, { r: 1.4 }) +
    caja(a, -7, w, 4, z, alto, { r: 0.1, b: 0.4, inner: k.lineSvg(eje, { tone: "lo" }) + k.lineSvg(menor, { tone: "lo" }) + k.lineSvg(mayor, { tone: "mid" }) }) +
    caja(a - 2, -8, w + 4, 6, z + alto, 3, { r: 1.2 }) + puntos([[a + 1, -5, z + alto + 3], [b - 1, -5, z + alto + 3]], 0.5);
}
function lectura(i) {
  return ORIGENES[i] + " · error ETS " + ETS[i].toFixed(2) + " · ingenuo " + INGENUO[i].toFixed(2);
}

function banco() {
  const x0 = -136, x1 = CASA.x + CASA.w + 6, cama = { x: x0, y: -30, w: x1 - x0, d: 74, r: 3 };
  const out = [`<path class="iso-halo" d="${k.haloOf({ ...cama, d: 70 }, -34, 24, P)}"/>`];
  // Dos pedestales, un tirante y la cama larga
  for (const x of [x0 + 14, x1 - 50]) {
    out.push(caja(x - 4, -28, 44, 70, -34, 4, { r: 2.5, b: 0.5, tone: "lo" }));
    out.push(caja(x, -24, 36, 62, -30, 20, { r: 2, b: 0.6, inner: k.lineSvg(k.sideSeam({ x, y: -24, w: 36, d: 62, r: 2 }, -26, P, 3), { tone: "faint" }) }));
    if (x < 0) out.push(caja(x + 36, 2, x1 - 50 - x - 36, 8, -26, 7, { r: 0.6 }));
  }
  out.push(caja(cama.x, cama.y, cama.w, cama.d, -10, 10, { r: 3, b: 1, n: 5, inner: k.lineSvg(k.sideSeam(cama, -4, P, 5), { tone: "faint" }) }));
  out.push(k.lineSvg(k.planOutline(k.insetPlan(cama, 2.5), 0, P, 4), { tone: "faint" }));
  out.push(puntos(k.corners(cama, 5.5).map(([x, y]) => [x, y, 0]), 0.5));
  return out.join("");
}
function riel(y) {
  return caja(-129, y, CASA.x + 127, 5, 0, 8, { r: 0.8, b: 0.4 }) + caja(-133, y - 1.5, 5, 8, 0, 12, { r: 1.2 }) + puntos([[-130.5, y + 2.5, 12]], 0.5);
}
function barras() {
  const out = [caja(X0 - 4, -12, CASA.x - X0 + 4, 24, 0, Z0, { r: 0.6, b: 0.4 })];
  REAL.forEach((v, i) => out.push(caja(X0 + i * PASO_MES + 0.3, -9, PASO_MES - 0.6, 18, Z0, v * ALTO_B, { r: 0.1, b: 0, n: 2, crease: "lo" })));
  return out.join("");
}
// Caja donde se enrolla la persiana
function casa() {
  const { x, w } = CASA, plan = { x, y: -22, w, d: 46, r: 2.5 };
  const rejas = [0, 1, 2, 3].map((i) => k.planOutline({ x: x + 7, y: -13 + i * 7, w: 12, d: 2.4, r: 1.2 }, 54, P, 4)).join("");
  // Tapas atornilladas en las dos caras visibles
  const tapa = (pts) => k.lineSvg(k.pathOf(pts.map((p) => k.iso(p, P)), true), { tone: "lo" });
  const marco = (c, m) => [[m, 15], [c - m, 15], [c - m, 43], [m, 43]];
  const alFrente = marco(w, 6).map(([u, z]) => [x + u, 24, z]), alLado = marco(46, 7).map(([u, z]) => [x + w, -22 + u, z]);
  const tornillos = [[9, 18], [w - 9, 18], [w - 9, 40], [9, 40]].map(([u, z]) => [x + u, 24, z]).concat([[10, 18], [36, 18], [36, 40], [10, 40]].map(([u, z]) => [x + w, -22 + u, z]));
  return caja(x - 3, -25, w + 6, 52, 0, 4, { r: 2, b: 0.4 }) +
    caja(plan.x, plan.y, plan.w, plan.d, 4, 50, { r: 2.5, b: 0.8, n: 5, inner: k.lineSvg(k.sideSeam(plan, 10, P, 5) + k.sideSeam(plan, 48, P, 5), { tone: "faint" }) }) +
    tapa(alFrente) + tapa(alLado) + puntos(tornillos, 0.45) +
    k.lineSvg(rejas, { tone: "lo" }) + puntos(k.corners(plan, 4).map(([a, b]) => [a, b, 54]), 0.5) +
    cil(x + 26, 12, 5.4, 54, 1.6, { tone: "lo" }) + perilla(x + 26, 12, 4.4, 55.6, 5);
}
function topes() {
  const x1 = XF + 2, y = 28.5;
  let menor = "", mayor = "";
  for (let i = 0; i <= REAL.length; i++) {
    const x = X0 + i * PASO_MES - 3, d = k.lineOnTop([x, y], [x, y + (i % MESES ? 2 : 4.2)], 2, P);
    if (i % MESES) menor += d; else mayor += d;
  }
  const rot = (dy, l) => k.lineSvg(k.lineOnTop([XF + 13, y + dy], [XF + 13 + l, y + dy], 1, P), { tone: "lo", free: true });
  return caja(X0 - 7, y, x1 - X0 + 7, 12, 0, 2, { r: 1, b: 0, tone: "lo", crease: "lo" }) + k.lineSvg(menor, { tone: "lo" }) + k.lineSvg(mayor, { tone: "mid" }) +
    caja(XF + 8, y + 0.5, 36, 11, 0, 1, { r: 1.5, b: 0.3 }) + rot(3, 24) + rot(5.5, 17) + rot(8, 21) + puntos([[XF + 10.5, y + 6, 1], [XF + 41.5, y + 6, 1]]);
}

const INICIO = 4;
const inicial = escena(INICIO);
const dinamica = (capa) => ({ capa, html: inicial[capa] });
const capas = [
  banco(), riel(-22), dinamica("atras"), barras(), dinamica("tapa"), casa(), riel(18), topes(),
  dinamica("frente"), dinamica("mastil"),
  ...ORIGENES.map((_, i) => dinamica("c" + i)),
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
  funciones: [caja, cil, puntos, perilla, xTope, entre, aguja, mastil, escena, lectura],
  valores: { P, ORIGENES, ETS, INGENUO, GANA, MESES, PASO_MES, X0, Z0, Z_TAPA, CASA, MASTIL },
  n: ORIGENES.length, inicio: INICIO, paradas: [4, 5, 6, 7, 8, 9, 0, 1, 2, 3], pausa: 2.2, suave: 0.35,
  desde: fraccion([xTope(0), 0, 0]), hasta: fraccion([xTope(9), 0, 0]),
});

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: "Banco con un carro que avanza por diez topes. Una persiana tapa los meses futuros y dos agujas en un mástil marcan el error del modelo ETS y el del ingenuo.",
  body: capasHtml(capas),
});
const ganados = GANA.filter(Boolean).length;
const cuerpo = k.plateHtml({
  fig: "Fig QNT-10",
  title: "Carro de diez topes",
  hint: "Mueve el cursor · flechas",
  readout: lectura(INICIO),
  keys: [
    { mark: "lit", label: "Aguja izquierda: error del modelo ETS. Más abajo es mejor" },
    { mark: "raised", label: "Aguja derecha: error del ingenuo, que repite el último mes" },
    { mark: "flat", label: "Persiana: tapa el futuro. Clavija alta: ese tope lo ganó ETS" },
  ],
  caption: `En cada tope el carro se detiene y la persiana tapa los meses que siguen. Con lo ya visto se pronostican los ${MESES} meses siguientes y luego se mide el error. Las barras son las importaciones FOB reales (${datos.fechas_oos[0].slice(0, 7)} a ${datos.fechas_oos[REAL.length - 1].slice(0, 7)}). Un error de 1.00 equivale al fallo típico de repetir el mes de un año antes. El modelo ETS ganó en ${ganados} de ${ORIGENES.length} topes y bajó el error promedio de ${metricas["MASE ingenuo simple"].toFixed(2)} a ${metricas[`MASE ${datos.modelo}`].toFixed(2)}, un ${metricas["Mejora vs ingenuo (%)"]} % menos. La ventaja es poco probable por azar (p ${datos.p_dm.toFixed(3)}).`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Tope del carro: flechas izquierda y derecha" aria-valuemin="0" aria-valuemax="${ORIGENES.length - 1}" aria-valuenow="${INICIO}" aria-valuetext="${lectura(INICIO)}">${svg}</div>`,
});

guardar("QNT-10", { titulo: "QNT-10 · Carro de diez topes", cuerpo, live });
