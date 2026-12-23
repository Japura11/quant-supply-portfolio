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

const { datos, metricas } = celda("QNT-09", "pbi_mensual");
const FECHAS = datos.fechas.map((f) => f.slice(0, 7));
const FACTOR = datos.factor_1;
const LAMBDA = datos.valores_propios_reales;
const AZAR = datos.umbral_horn_95;
const PREVIO = datos.cargas_previo;
const RECIENTE = datos.cargas_reciente;
const CORTE = datos.fechas.indexOf(datos.fecha_corte);
const N_REALES = datos.k_horn;
const SIGLAS = ["PBI", "MANUF", "CAMBIO", "IPC", "TASA", "COBRE", "IMPORT"];

// Tres escalones de la consola: atrás los medidores, al medio las perillas, al frente los deslizadores.
const X = LAMBDA.map((_, i) => -96 + i * 32);
const ATRAS = { y: -66, d: 34, z: 30 };
const MEDIO = { y: -32, d: 36, z: 18 };
const FRENTE = { y: 4, d: 74, z: 8 };
const ALTO_L = 34; // alto de un medidor por cada unidad de valor propio
const Y_SL = 36, PASO = 6.6; // centro de las ranuras y recorrido por unidad
const PER = { y: -14, r: 10.5 };
const CINTA = { x0: 18, x1: 104, y: -16 };

const P = k.fitProjection(
  [[-124, -70, 98], [-124, 82, -16], [124, 82, -16], [124, -70, 60], [124, 82, 8]],
  ANCHO, ALTO, { pad: 40, azimuth: 52, elevation: 36 },
);

function factorEn(t) {
  const i = Math.min(Math.floor(t), FACTOR.length - 2);
  return FACTOR[i] + (FACTOR[i + 1] - FACTOR[i]) * (t - i);
}
function carga(serie, t) { return (Math.round(t) < CORTE ? PREVIO : RECIENTE)[serie]; }
function perillaMaestra(x, giro, viva) {
  const { y, r } = PER, z = MEDIO.z + 2, s = Math.sin(giro), c = -Math.cos(giro);
  return cil(x, y, r, z, 7, { tone: viva ? "hi" : "mid", crease: "lo", n: 48, b: 0.6 }) +
    k.lineSvg(k.knurl(x, y, r, z, z + 7, 54, P, 0.6), { tone: "lo" }) +
    cil(x, y, r - 3.4, z + 7, 2, { tone: viva ? "hi" : "mid", crease: "lo", n: 40 }) +
    k.lineSvg(k.lineOnTop([x, y], [x + s * (r - 3.4), y + c * (r - 3.4)], z + 9, P), { tone: "hi" }) +
    puntos([[x, y, z + 9]], 0.7, "hi");
}
function escena(t) {
  const f = factorEn(t), partes = {};
  partes.maestra = perillaMaestra(X[0], f * 0.42, true);
  X.forEach((x, i) => {
    const y = Y_SL - carga(i, t) * f * PASO, z = FRENTE.z;
    partes["d" + i] =
      caja(x - 1.4, y - 3, 2.8, 6, z, 3, { r: 0.6, b: 0 }) +
      caja(x - 7, y - 4.2, 14, 8.4, z + 3, 5, { r: 1.6, b: 0.5, tone: "hi", crease: "lo", inner: k.lineSvg(k.lineOnTop([x - 7, y], [x + 7, y], z + 8, P), { tone: "hi" }) });
  });
  const xc = CINTA.x0 + ((CINTA.x1 - CINTA.x0) * t) / (FACTOR.length - 1);
  partes.mes = caja(xc - 3.4, CINTA.y - 3, 6.8, 9, MEDIO.z + 2.4, 3, { r: 1.2 }) + perilla(xc, CINTA.y + 1.5, 2.2, MEDIO.z + 5.4, 3.4, "hi");
  return partes;
}
function signo(v) { return (v < 0 ? "−" : "+") + Math.abs(v).toFixed(2); }
function lectura(i) {
  return FECHAS[i] + " · factor 1 " + signo(FACTOR[i]) + " · mueve PBI " + signo(carga(0, i) * FACTOR[i]);
}

function consola() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: -120, y: -70, w: 240, d: 152, r: 6 }, -16, 20, P)}"/>`];
  for (const [x, y] of [[-106, -54], [-106, 68], [106, -54], [106, 68]]) out.push(cil(x, y, 8, -16, 2, { tone: "lo" }), cil(x, y, 6, -14, 5));
  const cuerpo = { x: -120, y: -70, w: 240, d: 152, r: 5 };
  out.push(caja(cuerpo.x, cuerpo.y, cuerpo.w, cuerpo.d, -10, 12, { r: 5, b: 1, n: 6, inner: k.lineSvg(k.sideSeam(cuerpo, -5, P, 6), { tone: "faint" }) }));
  const escalon = (e) => {
    const plan = { x: -116, y: e.y, w: 232, d: e.d, r: 1.5 };
    return caja(plan.x, plan.y, plan.w, plan.d, 2, e.z - 2, { r: 1.5, b: 0.8 }) +
      k.lineSvg(k.planOutline(k.insetPlan(plan, 3), e.z, P, 3), { tone: "faint" }) +
      puntos(k.corners(plan, 5.5).map(([a, b]) => [a, b, e.z]), 0.5);
  };
  out.push(escalon(ATRAS), medidores(), escalon(MEDIO), panelMedio(), escalon(FRENTE));
  return out.join("");
}
// Siete medidores con los valores propios reales y la varilla con el umbral de cada uno.
function medidores() {
  const z = ATRAS.z, out = [];
  X.forEach((x, i) => {
    out.push(caja(x - 10, -56, 20, 12, z, 2, { r: 1.5, tone: "lo" }));
    const alto = LAMBDA[i] * ALTO_L, real = i < N_REALES;
    let marcas = "";
    for (let v = 0.25; v < LAMBDA[i]; v += 0.25) marcas += k.segment([x - 6.9, -48, z + v * ALTO_L], [x - 6.9 + (v % 1 ? 3 : 5.5), -48, z + v * ALTO_L], P);
    out.push(caja(x - 7, -52, 14, 4, z + 2, alto - 2, { r: 0.1, b: 0.5, tone: real ? "hi" : "lo", crease: "lo", inner: k.lineSvg(marcas, { tone: "lo" }) }));
  });
  const y = -48, g = 2.4; // toca la cara de los medidores; su borde de arriba es el umbral
  const poste = (x, u) => caja(x - 4, y - 2.6, 8, 7.6, z, 3, { r: 1 }) + caja(x - 1.5, y, 3, g, z + 3, u * ALTO_L - g - 3, { r: 0.4, b: 0 });
  out.push(poste(X[0] - 16, AZAR[0]));
  const varilla = X.map((x, i) => {
    const zi = z + AZAR[i] * ALTO_L - g;
    const baja = i ? caja(x - 17.2, y, 2.4, g, zi, (AZAR[i - 1] - AZAR[i]) * ALTO_L + g, { r: 0.2, b: 0, lit: true, tone: "hi", crease: "none" }) : "";
    return baja + caja(x - 16 - (i ? 0 : 2), y, 32 + (i ? 0 : 2), g, zi, g, { r: 0.2, b: 0, lit: true, tone: "hi", crease: "none" });
  });
  out.push(...varilla, poste(X[6] + 14.5, AZAR[6]));
  return out.join("");
}
function panelMedio() {
  const z = MEDIO.z, out = [];
  for (let i = 0; i < 3; i++) {
    const { y, r } = PER;
    out.push(cil(X[i], y, r + 4.4, z, 2, { n: 52, b: 0.4, tone: "lo", crease: "lo" }));
    const m = k.radialTicks(X[i], y, r + 4.2, 12, 3, z + 2, [2, 3.2], P);
    out.push(k.lineSvg(m.minor, { tone: "lo" }), k.lineSvg(m.major, { tone: "mid" }));
  }
  // Cinta de meses: una marca por año, marca alta en la fecha que separa los dos periodos
  const { x0, x1, y } = CINTA;
  out.push(caja(x0 - 8, y - 5, x1 - x0 + 16, 20, z, 1, { r: 1.5, b: 0.3 }));
  out.push(caja(x0 - 5, y, x1 - x0 + 10, 3, z + 1, 1.4, { r: 0.6, b: 0.2 }));
  let anos = "";
  FECHAS.forEach((f, i) => { if (f.endsWith("-01")) anos += k.lineOnTop([x0 + ((x1 - x0) * i) / (FECHAS.length - 1), y + 15], [x0 + ((x1 - x0) * i) / (FECHAS.length - 1), y + 12], z + 1, P); });
  const xc = x0 + ((x1 - x0) * CORTE) / (FECHAS.length - 1);
  out.push(k.lineSvg(anos, { tone: "mid" }), k.lineSvg(k.lineOnTop([xc, y + 15], [xc, y + 3], z + 1, P), { tone: "hi" }));
  out.push(puntos([[x0 - 6.5, y + 5, z + 1], [x1 + 6.5, y + 5, z + 1]], 0.45));
  return out.join("");
}
function canales() {
  const z = FRENTE.z, y0 = 9, y1 = 64, out = [];
  X.forEach((x, i) => {
    out.push(caja(x - 11, y0 - 2, 22, y1 - y0 + 4, z, 0.8, { r: 1.5, b: 0, tone: "lo", crease: "none" }));
    out.push(k.lineSvg(k.planOutline({ x: x - 1.6, y: y0 + 1, w: 3.2, d: y1 - y0 - 2, r: 1.6 }, z + 0.8, P, 5), { tone: "mid" }));
    let menor = "";
    for (let v = -3; v <= 3; v++) if (v) menor += k.lineOnTop([x - 11, Y_SL - v * PASO], [x - 8.4, Y_SL - v * PASO], z + 0.8, P) + k.lineOnTop([x + 11, Y_SL - v * PASO], [x + 8.4, Y_SL - v * PASO], z + 0.8, P);
    out.push(k.lineSvg(menor, { tone: "lo" }));
    out.push(k.lineSvg(k.lineOnTop([x - 11, Y_SL], [x - 1.6, Y_SL], z + 0.8, P) + k.lineOnTop([x + 1.6, Y_SL], [x + 11, Y_SL], z + 0.8, P), { tone: "mid" }));
    const w = SIGLAS[i].length * 3.3 + 5;
    out.push(caja(x - w / 2, 68, w, 7, z, 0.8, { r: 1.2, b: 0, tone: "lo", crease: "none" }), k.faceTextSvg(k.topMatrix([x, 73.1], z + 0.8, P, "x"), SIGLAS[i], { size: 4.4, tone: "hi", anchor: "middle" }));
  });
  return out.join("");
}

const minimo = FACTOR.indexOf(Math.min(...FACTOR));
const maximo = FACTOR.indexOf(Math.max(...FACTOR));
const INICIO = maximo;
const inicial = escena(INICIO);
const dinamica = (capa) => ({ capa, html: inicial[capa] });
const capas = [
  consola(),
  dinamica("maestra"),
  // Las otras dos perillas no giran: el resultado guarda su valor propio, no su serie ni sus cargas
  ...[1, 2].map((i) => perillaMaestra(X[i], 0, false)),
  dinamica("mes"),
  canales(),
  ...X.map((_, i) => dinamica("d" + i)),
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
  funciones: [caja, cil, puntos, perilla, factorEn, carga, perillaMaestra, escena, signo, lectura],
  valores: { P, FECHAS, FACTOR, PREVIO, RECIENTE, CORTE, X, MEDIO, FRENTE, Y_SL, PASO, PER, CINTA },
  n: FECHAS.length, inicio: INICIO, paradas: [maximo, minimo, minimo + 1, FECHAS.length - 1, 1, 60, CORTE], pausa: 2.8, suave: 0.3,
  desde: 0.12, hasta: 0.88,
});

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: "Consola de mezcla. Atrás, siete medidores de factores y una varilla escalonada que marca el umbral del azar; tres la superan. Una perilla maestra mueve siete deslizadores, uno por serie.",
  body: capasHtml(capas),
});
const lista = (v) => v.slice(0, -1).map((n) => n.toFixed(2)).join(", ") + " y " + v[v.length - 1].toFixed(2);
const cuerpo = k.plateHtml({
  fig: "Fig QNT-09",
  title: "Mezclador de factores",
  hint: "Mueve el cursor · flechas",
  readout: lectura(INICIO),
  keys: [
    { mark: "lit", label: "Varilla: lo que daría el puro azar. Un factor real debe pasarla" },
    { mark: "raised", label: "Medidores de atrás: fuerza de cada factor" },
    { mark: "edge", label: "Deslizadores: cuánto mueve el factor 1 a cada serie" },
  ],
  caption: `Siete series mensuales se resumen en pocas perillas. Solo ${N_REALES} de los 7 factores pasan la varilla del azar, con fuerzas ${lista(LAMBDA.slice(0, N_REALES))}, y juntos explican ${metricas["Varianza explicada K factores (%)"]} % del movimiento. La primera perilla gira con el factor 1 de cada mes (${FECHAS[0]} a ${FECHAS[FECHAS.length - 1]}) y cada deslizador se mueve ese valor por su carga real, la del periodo previo o la del reciente. Manda sobre Manufactura, PBI e Importaciones. Su receta cambió poco entre periodos (parecido ${datos.similitud_coseno.toFixed(2)} de 1). Las perillas 2 y 3 quedan quietas porque el resultado no guarda sus cargas.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Mes del factor 1: flechas izquierda y derecha" aria-valuemin="0" aria-valuemax="${FECHAS.length - 1}" aria-valuenow="${INICIO}" aria-valuetext="${lectura(INICIO)}">${svg}</div>`,
});

guardar("QNT-09", { titulo: "QNT-09 · Mezclador de factores", cuerpo, live });
