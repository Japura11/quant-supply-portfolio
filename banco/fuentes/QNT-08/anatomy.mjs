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

const { datos, metricas } = celda("QNT-08", "pbi_trimestral");
const PBI = datos.serie_observada;
const EQUI = datos.equilibrio;
const Z = datos.spread_z;
const TRIMESTRES = datos.fechas.map((f) => `${f.slice(0, 4)}-T${(Number(f.slice(5, 7)) + 2) / 3}`);
const N_T = PBI.length;

// La posición en la vía es el nivel de cada serie, con la misma escala para los dos carros.
const NIVEL0 = 85000, NIVEL1 = 163000;
const VIA = { x0: -138, x1: 92 };
const Y_EQ = -30, Y_PBI = 16; // centro de cada vía
const Z_RIEL = 10, Z_CARRO = 13, Z_RESORTE = 30;
const DIAL = { x: 130, y: -14, r: 20, z: 46, alto: 8 };
const Z_MAX = 6, GIRO = 2.35; // el dial va de -6 a 6 desviaciones

const P = k.fitProjection(
  [[-156, 44, -22], [-156, -50, 0], [158, -44, 0], [158, 44, -22], [130, -14, 58], [-100, -30, 46]],
  ANCHO, ALTO, { pad: 44, azimuth: 60, elevation: 32 },
);

function xDe(nivel) { return VIA.x0 + 16 + ((nivel - NIVEL0) / (NIVEL1 - NIVEL0)) * (VIA.x1 - VIA.x0 - 32); }
function entre(serie, t) {
  const i = Math.min(Math.floor(t), serie.length - 2);
  return serie[i] + (serie[i + 1] - serie[i]) * (t - i);
}
// Resorte horizontal entre dos ganchos: mitad de atrás y mitad de adelante, según lo que ve el lector.
function resorte(a, b) {
  const { sinA, cosA } = k.cameraOf(P), e = (P.elevation * Math.PI) / 180;
  const vista = [Math.cos(e) * cosA, Math.cos(e) * sinA, Math.sin(e)];
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / largo, (b[1] - a[1]) / largo];
  const lado = [-u[1], u[0]], vueltas = 11, pasos = vueltas * 18;
  let atras = "", frente = "", tramo = [], cerca = null;
  const cerrar = () => { if (tramo.length > 1) { if (cerca) frente += k.pathOf(tramo); else atras += k.pathOf(tramo); } };
  for (let i = 0; i <= pasos; i++) {
    const f = i / pasos, ang = f * vueltas * Math.PI * 2, r = 4.2 * Math.min(1, f * 14, (1 - f) * 14);
    const n = [lado[0] * Math.cos(ang), lado[1] * Math.cos(ang), Math.sin(ang)];
    const p = k.iso([a[0] + (b[0] - a[0]) * f + r * n[0], a[1] + (b[1] - a[1]) * f + r * n[1], a[2] + r * n[2]], P);
    const ve = n[0] * vista[0] + n[1] * vista[1] + n[2] * vista[2] > 0;
    tramo.push(p);
    if (cerca !== null && ve !== cerca) { cerrar(); tramo = [p]; }
    cerca = ve;
  }
  cerrar();
  return k.lineSvg(atras, { tone: "mid" }) + k.lineSvg(frente, { tone: "lit", className: "muelle" });
}
function carro(x, y, tono) {
  let s = "";
  for (const dy of [-10, 10]) for (const dx of [-11, 11]) s += caja(x + dx - 4, y + dy - 3.5, 8, 7, Z_RIEL - 2.4, Z_CARRO - Z_RIEL + 2.4, { r: 1, b: 0.3 });
  s += caja(x - 16, y - 13, 32, 26, Z_CARRO, 5, { r: 2.5, b: 0.6, tone: tono, inner: k.lineSvg(k.sideSeam({ x: x - 16, y: y - 13, w: 32, d: 26, r: 2.5 }, Z_CARRO + 2, P, 3), { tone: "faint" }) });
  s += puntos([[x - 13, y - 10, Z_CARRO + 5], [x + 13, y - 10, Z_CARRO + 5], [x - 13, y + 10, Z_CARRO + 5], [x + 13, y + 10, Z_CARRO + 5]], 0.5);
  s += caja(x - 9, y - 8, 18, 16, Z_CARRO + 5, 4, { r: 1.5, b: 0.4 });
  return s + cil(x, y, 3.6, Z_CARRO + 9, 2) + cil(x, y, 1.8, Z_CARRO + 11, Z_RESORTE - Z_CARRO - 11, { crease: "none", n: 20 });
}
function gancho(x, y, tono) {
  return cil(x, y, 2.8, Z_RESORTE - 1.5, 3, { n: 24, tone: tono }) + cil(x, y, 1.4, Z_RESORTE + 1.5, 2.4, { n: 16, tone: tono, crease: "lo" });
}
function aguja(z) {
  const a = (z / Z_MAX) * GIRO, s = Math.sin(a), c = -Math.cos(a), top = DIAL.z + DIAL.alto + 0.2;
  return `<g style="stroke-width:1.1">${k.lineSvg(k.lineOnTop([DIAL.x - s * 4, DIAL.y - c * 4], [DIAL.x + s * (DIAL.r - 2.4), DIAL.y + c * (DIAL.r - 2.4)], top, P), { tone: "hi", free: "start" })}</g>` + cil(DIAL.x, DIAL.y, 1.6, top - 0.2, 1, { n: 18, tone: "hi" });
}
function escena(t) {
  const xe = xDe(entre(EQUI, t)), xp = xDe(entre(PBI, t));
  return {
    lejos: carro(xe, Y_EQ, "mid") + gancho(xe, Y_EQ, "mid"),
    cerca: carro(xp, Y_PBI, "hi"),
    muelle: resorte([xe, Y_EQ + 2, Z_RESORTE], [xp, Y_PBI - 2, Z_RESORTE]) + gancho(xp, Y_PBI, "hi"),
    indice: caja(xp - 0.9, Y_PBI + 13, 1.8, 10, Z_RIEL + 0.4, 1.6, { r: 0.4, b: 0, tone: "hi", crease: "none" }),
    aguja: aguja(entre(Z, t)),
  };
}
function lectura(i) {
  const pct = (PBI[i] / EQUI[i] - 1) * 100;
  return TRIMESTRES[i] + " · PBI " + (pct < 0 ? "−" : "+") + Math.abs(pct).toFixed(1) + " % frente al equilibrio · z " + (Z[i] < 0 ? "−" : "+") + Math.abs(Z[i]).toFixed(2);
}

// Vía férrea sobre caballetes: largueros, durmientes, rieles y topes
function via() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: -152, y: -50, w: 306, d: 96, r: 6 }, -22, 20, P)}"/>`];
  const largueros = [-40, 26];
  for (const y of largueros) {
    for (const x of [-136, -62, 12, 86, 144]) {
      out.push(caja(x - 8, y - 5, 16, 18, -22, 3, { r: 2, tone: "lo" }), caja(x - 4, y - 1, 8, 10, -19, 13, { r: 1 }));
    }
    out.push(caja(-150, y, 302, 8, -6, 6, { r: 1, b: 0.6 }));
  }
  for (let x = -142; x <= 96; x += 14) {
    out.push(caja(x, -48, 7, 92, 0, 4, { r: 1, b: 0.4 }));
    out.push(puntos([[x + 3.5, -45.5, 4], [x + 3.5, 41.5, 4], [x + 3.5, -7, 4]], 0.45));
  }
  return out.join("");
}
function rieles(y) {
  const out = [], largo = VIA.x1 - VIA.x0;
  for (const dy of [-10, 10]) {
    out.push(caja(VIA.x0, y + dy - 3, largo, 6, 4, 1.4, { r: 0.6, b: 0, tone: "lo" }));
    out.push(caja(VIA.x0, y + dy - 1.6, largo, 3.2, 5.4, Z_RIEL - 5.4, { r: 0.6, b: 0.3 }));
  }
  return out.join("");
}
function parachoques(x, y) {
  return caja(x - 4, y - 14, 8, 28, 4, 13, { r: 1.4, b: 0.5 }) + puntos([[x, y - 10, 17], [x, y, 17], [x, y + 10, 17]], 0.5);
}
function regla() {
  const y = Y_PBI + 16, x0 = xDe(NIVEL0) - 2, x1 = xDe(NIVEL1) + 2;
  let menor = "", mayor = "";
  for (let v = 85000; v <= 160000; v += 2500) {
    const d = k.lineOnTop([xDe(v), y + 7], [xDe(v), y + 7 - (v % 10000 ? 2.2 : 4.4)], Z_RIEL, P);
    if (v % 10000) menor += d; else mayor += d;
  }
  return caja(x0, y + 1, x1 - x0, 5, 4, 4, { r: 0.6, b: 0, tone: "lo" }) + caja(x0, y, x1 - x0, 7, 8, 2, { r: 0.4, b: 0, crease: "lo" }) + k.lineSvg(menor, { tone: "lo" }) + k.lineSvg(mayor, { tone: "mid" });
}
function dial() {
  const { x, y, r, z, alto } = DIAL, top = z + alto;
  const marcas = k.radialTicks(x, y, r - 2.4, 12, 2, top, [2, 3.4], P, -GIRO, GIRO * 2);
  const arco = Array.from({ length: 41 }, (_, i) => { const a = -GIRO + (GIRO * 2 * i) / 40; return [x + Math.sin(a) * (r - 2.4), y - Math.cos(a) * (r - 2.4)]; });
  const placa = { x: 106, y: -44, w: 44, d: 84, r: 4 };
  const rot = (dy, l) => k.lineSvg(k.lineOnTop([115, 24 + dy], [115 + l, 24 + dy], 5, P), { tone: "lo", free: true });
  return caja(placa.x, placa.y, placa.w, placa.d, 0, 4, { r: 4, b: 0.8, n: 6 }) +
    k.lineSvg(k.planOutline(k.insetPlan(placa, 3), 4, P, 6), { tone: "faint" }) +
    puntos(k.corners(placa, 6).map(([a, b]) => [a, b, 4]), 0.5) +
    caja(x - 14, y - 14, 28, 28, 4, 5, { r: 3, b: 0.6 }) +
    cil(x, y, 8, 9, 3) +
    cil(x, y, 5, 12, z - 18, { crease: "none", inner: k.lineSvg([18, 30, 36].map((h) => k.sideArc(x, y, 5, h, P, 20)).join(""), { tone: "faint" }) }) +
    cil(x, y, 9, z - 6, 6, { b: 0.4 }) +
    cil(x, y, r, z, alto, { n: 64, b: 0.7, tone: "hi", crease: "lo", inner: k.lineSvg(k.sideArc(x, y, r, top - 3, P, 44), { tone: "faint" }) }) +
    k.lineSvg(k.knurl(x, y, r, top - 3, top, 84, P, 0.2), { tone: "lo" }) +
    k.lineSvg(k.onTop(arco, top, P), { tone: "lo" }) + k.lineSvg(marcas.minor, { tone: "lo" }) + k.lineSvg(marcas.major, { tone: "mid" }) +
    puntos([[x - Math.sin(GIRO) * (r - 2.4), y - Math.cos(GIRO) * (r - 2.4), top], [x + Math.sin(GIRO) * (r - 2.4), y - Math.cos(GIRO) * (r - 2.4), top]], 0.6, "mid") +
    caja(112, 21, 32, 13, 4, 1, { r: 1.5, b: 0.3 }) + rot(0.8, 22) + rot(3.4, 16) + rot(6, 19);
}

const peor = Z.indexOf(Math.min(...Z));
const INICIO = peor;
const inicial = escena(INICIO);
const dinamica = (capa) => ({ capa, html: inicial[capa] });
const capas = [
  via(),
  parachoques(VIA.x0 - 4, Y_EQ), rieles(Y_EQ), dinamica("lejos"), parachoques(VIA.x1 + 4, Y_EQ),
  parachoques(VIA.x0 - 4, Y_PBI), rieles(Y_PBI), regla(), dinamica("cerca"), dinamica("indice"), parachoques(VIA.x1 + 4, Y_PBI),
  dinamica("muelle"),
  dial(), dinamica("aguja"),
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
  funciones: [caja, cil, puntos, perilla, xDe, entre, resorte, carro, gancho, aguja, escena, lectura],
  valores: { P, PBI, EQUI, Z, TRIMESTRES, VIA, NIVEL0, NIVEL1, Y_EQ, Y_PBI, Z_RIEL, Z_CARRO, Z_RESORTE, DIAL, Z_MAX, GIRO },
  n: N_T, inicio: INICIO, paradas: [peor, peor + 1, peor + 2, 0, 12, 35, peor - 1], pausa: 2.6, suave: 0.4,
  desde: 0.1, hasta: 0.9,
});

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: "Dos carros en vías paralelas unidos por un resorte. Uno lleva el PBI trimestral y el otro su nivel de equilibrio según los precios de Lima. Un dial mide la brecha.",
  body: capasHtml(capas),
});
const brechaPeor = Math.abs((PBI[peor] / EQUI[peor] - 1) * 100).toFixed(1);
const cuerpo = k.plateHtml({
  fig: "Fig QNT-08",
  title: "Carros con resorte",
  hint: "Cursor · flechas",
  readout: lectura(INICIO),
  keys: [
    { mark: "lit", label: "Resorte: se estira con la brecha y vuelve a juntar los carros" },
    { mark: "raised", label: "Carro de adelante: PBI trimestral. Carro de atrás: su equilibrio" },
    { mark: "edge", label: "Dial: brecha en desviaciones estándar (z), de −6 a 6" },
  ],
  caption: `Cada carro avanza según su nivel. El de adelante es el PBI trimestral y el de atrás es el nivel que le corresponde según el IPC de Lima (${TRIMESTRES[0]} a ${TRIMESTRES[N_T - 1]}, ${N_T} trimestres). Si se separan, el resorte los acerca: la brecha baja a la mitad cada ${metricas["Vida media del spread (trimestres)"]} trimestres. La mayor fue en ${TRIMESTRES[peor]}, con el PBI ${brechaPeor} % por debajo. De cuatro series probadas, solo el IPC mostró este lazo (p corregido ${metricas["p-valor Holm (Engle-Granger)"]}). Ojo: ambas series crecen con los años; ir juntas no prueba que una cause a la otra.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Trimestre: flechas izquierda y derecha" aria-valuemin="0" aria-valuemax="${N_T - 1}" aria-valuenow="${INICIO}" aria-valuetext="${lectura(INICIO)}">${svg}</div>`,
});

guardar("QNT-08", { titulo: "QNT-08 · Carros con resorte", cuerpo, live });
