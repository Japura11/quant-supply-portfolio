import { k, celda, guardar } from "../../kit/anatomy.mjs";

// DS-07 · Escalera con contrapeso: cada peldaño baja hasta la parte de las rachas que sigue viva en ese mes.
const { datos, metricas } = celda("DS-07", "tipo_cambio");
const N = datos.tiempos.length;

const W = 640;
const H = 420;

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

const B = { x: -120, y: -42, w: 240, d: 88, r: 8 };
const P = k.fitProjection([...k.boxCorners(B, -17, 0), [-104, -9, 122], [106, -3, 122]], W, H, { pad: 36, azimuth: 54, elevation: 30 });
const C = {
  n: N, ini: 2, salto: 3, pausa: 2, tau: 0.35, paradas: datos.tiempos.map((_, i) => i),
  km: datos.supervivencia_km, azar: datos.supervivencia_azar,
  x0: -59, paso: 16, z0: 8, alto: 74, peso: -92, yc: -6, viga: 112,
};
C.fx = [0, N - 1].map((i) => k.iso([C.x0 + (i + 0.5) * C.paso, -6, 30], P)[0] / W);

function texto(C, i) {
  const pc = (x) => (100 * x).toFixed(1) + " %";
  return (i === 0 ? "Inicio" : i === 1 ? "Mes 1" : "Mes " + i) + " · siguen cayendo " + pc(C.km[i]) + " · azar " + pc(C.azar[i]);
}
function meta(C, i) { return [i]; }

function escena(K, P, C, v) {
  const { S, L, D, losa, cil, perilla } = mano(K, P);
  // Cada mes tiene dos tiempos: el carro avanza y después bajan el peldaño y los que siguen
  const mes = Math.min(C.n - 1, Math.floor(v[0] + 1e-6)), f = Math.max(0, v[0] - mes);
  const sig = Math.min(C.n - 1, mes + 1);
  const carro = mes + Math.min(1, f * 2);
  const baja = Math.max(0, f * 2 - 1);
  const nivel = C.km[mes] + (C.km[sig] - C.km[mes]) * baja;
  const peldanos = [];
  for (let j = 0; j < C.n; j++) {
    const h = Math.max(0.3, C.alto * (j <= mes ? C.km[j] : nivel));
    const plan = { x: C.x0 + j * C.paso, y: -20, w: C.paso - 1, d: 28, r: 0.6 };
    const juntas = h > 6 ? K.sideSeam(plan, C.z0 + h - 3, P, 2) : "";
    peldanos.push(
      S(K.slabOf(plan, C.z0, h, P, 2, 0.3), "mid", { inner: L(juntas, "faint") }),
      L(K.planOutline(K.insetPlan(plan, 2.2), C.z0 + h, P, 2), j <= mes ? "lo" : "faint"),
    );
  }
  const cx = C.x0 + carro * C.paso + (C.paso - 1) / 2;
  const zp = C.z0 + Math.max(0.3, C.alto * nivel);
  const zw = C.z0 + 2 + C.alto * (1 - nivel);
  const cuerda = cil(cx, C.yc, 3.4, zp, 1.4) + cil(cx, C.yc, 1.8, zp + 1.4, 2.6, "hi") + D([[cx, C.yc, zp + 4]], 0.6, "hi") + L(K.segment([cx, C.yc, zp + 4], [cx, C.yc, C.viga], P), "hi");
  const w = { x: C.peso - 8, y: C.yc - 8, w: 16, d: 16, r: 2 };
  const pesa = [
    S(K.slabOf(w, zw, 14, P, 4, 0.6), "mid", { inner: L(K.sideSeam(w, zw + 4, P, 4) + K.sideSeam(w, zw + 10, P, 4), "faint") }),
    losa(C.peso - 14, C.yc - 3, 28, 6, zw + 14, 3, "mid", 1),
    cil(C.peso, C.yc, 2, zw + 17, 2.4, "hi"),
    D([[C.peso, C.yc, zw + 19.4]], 0.6, "hi"),
    L(K.segment([C.peso, C.yc, zw + 19.4], [C.peso, C.yc, C.viga], P), "hi"),
    cil(C.peso - 11, C.yc, 1.5, zw + 17, C.viga - zw - 17, "mid", { crease: "none" }),
    cil(C.peso + 11, C.yc, 1.5, zw + 17, C.viga - zw - 17, "mid", { crease: "none" }),
  ].join("");
  const guias = cil(C.peso - 11, C.yc, 1.5, 8, zw + 6, "mid", { crease: "none" }) + cil(C.peso + 11, C.yc, 1.5, 8, zw + 6, "mid", { crease: "none" });
  const cabeza = [
    losa(cx - 7, C.yc - 6, 14, 12, C.viga - 3, 13, "mid", 1.4, { inner: L(K.sideSeam({ x: cx - 7, y: C.yc - 6, w: 14, d: 12, r: 1.4 }, C.viga, P, 4), "faint") }),
    D([[cx - 4.5, C.yc + 6, C.viga + 4], [cx + 4.5, C.yc + 6, C.viga + 4]], 0.5),
    cx + 7 < 114 ? losa(cx + 7, C.yc - 3, 114 - cx - 7, 6, C.viga, 7, "mid", 0) : "",
    perilla(cx, C.yc, 3.4, C.viga + 10, 4),
  ].join("");
  return { peldanos: peldanos.join(""), guias, pesa, cuerda, cabeza };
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

const centro = (j) => C.x0 + j * C.paso + (C.paso - 1) / 2;
const FIN = C.x0 + N * C.paso;
const z50 = C.z0 + C.alto / 2;

const torre = [
  losa(C.peso - 17, C.yc - 13, 34, 26, 0, 8, "mid", 2.5, { inner: L(k.sideSeam({ x: C.peso - 17, y: C.yc - 13, w: 34, d: 26, r: 2.5 }, 3, P, 4), "faint") }),
  D([[-13, -9], [13, -9], [-13, 9], [13, 9]].map(([a, b]) => [C.peso + a, C.yc + b, 8]), 0.5),
  cil(C.peso - 11, C.yc, 3, 8, 1.6), cil(C.peso + 11, C.yc, 3, 8, 1.6),
].join("");
const cama = losa(C.x0 - 4, -24, N * C.paso + 7, 50, 0, C.z0, "mid", 2, { inner: L(k.sideSeam({ x: C.x0 - 4, y: -24, w: N * C.paso + 7, d: 50, r: 2 }, 3, P, 4), "faint") });
const pilar = [
  losa(102, C.yc - 8, 14, 16, 0, 5, "lo", 2),
  cil(109, C.yc, 3.4, 5, C.viga - 5, "mid", { crease: "none", inner: L([30, 60, 90].map((z) => k.sideArc(109, C.yc, 3.4, z, P, 18)).join(""), "faint") }),
].join("");
const viga = losa(-108, C.yc - 3, 222, 6, C.viga, 7, "mid", 0) + D([[-103, C.yc, C.viga + 7], [C.peso, C.yc, C.viga + 7]], 0.5)
  + losa(C.peso - 5, C.yc - 4.4, 10, 8.8, C.viga - 2, 11, "mid", 1.2);

// Regla de altura: 0 a 100 %, y la barra clara clavada en 50 %
const RX = C.x0 - 14;
const tira = (grande) => Array.from({ length: 11 }, (_, i) => i).filter((i) => (i % 5 === 0) === grande)
  .map((i) => k.segment([RX + 9, 18, C.z0 + (C.alto * i) / 10], [RX + (grande ? 4.6 : 6.4), 18, C.z0 + (C.alto * i) / 10], P)).join("");
const regla = [
  losa(RX - 3, 8, 13, 13, 0, 4, "lo", 1.5),
  S(k.slabOf({ x: RX, y: 11, w: 9, d: 7, r: 0 }, 4, C.z0 + C.alto + 2, P, 1), "mid", { crease: "lo", inner: L(k.segment([RX + 9, 18, 4], [RX + 9, 18, C.z0 + C.alto + 6], P)) + L(tira(false)) + L(tira(true), "hi") }),
].join("");
const barra = [
  S(k.slabOf({ x: RX + 9, y: 12.6, w: FIN + 2 - RX - 9, d: 3, r: 0 }, z50 - 1.3, 2.6, P, 1), "hi", { lit: true, crease: "lo" }),
].join("");
const mediana = Number(metricas["Mediana KM (meses)"]);
const clip = losa(centro(mediana) - 3.2, 11.6, 6.4, 5.4, z50 - 3.6, 7.2, "hi", 1) + D([[centro(mediana), 17, z50]], 0.6, "hi");
const tope = [
  losa(FIN + 0.5, 9, 10, 11, 0, 4, "lo", 1.5),
  losa(FIN + 2, 11, 7, 7, 4, z50 + 2, "mid", 1),
  D([[FIN + 5.5, 18, z50]], 0.55),
].join("");

// Pasadores: la parte que seguiría viva si cada mes fuera una moneda al aire
const pasadores = C.azar.map((a, j) => cil(centro(j), 21.5, 3, C.z0, 1) + cil(centro(j), 21.5, 1.7, C.z0 + 1, Math.max(0.6, C.alto * a - 1), "mid") + D([[centro(j), 21.5, C.z0 + Math.max(1.6, C.alto * a)]], 0.45, "hi")).join("");
const meses = [
  losa(C.x0 - 4, 30, N * C.paso + 7, 8, 0, 0.8, "lo", 0.8, { crease: "none" }),
  L(C.azar.map((_, j) => k.lineOnTop([centro(j), 30], [centro(j), 33.4], 0.8, P)).join(""), "mid"),
  ...C.azar.map((_, j) => k.faceTextSvg(k.topMatrix([centro(j) + 2.4, 36.6], 0.8, P, "x"), String(j), { size: 4, tone: "mid" })),
].join("");

const m = metricas;
const svg = k.figureSvg({
  width: W, height: H,
  label: `Escalera de ${N} peldaños con un contrapeso. Cada peldaño baja a la parte de las rachas de caída del dólar que sigue viva en ese mes; una barra marca el 50 % y se cruza en el mes ${mediana}.`,
  body: [base(B), torre, capa("guias"), capa("pesa"), cama, capa("peldanos"), pilar, capa("cuerda"), viga, capa("cabeza"), regla, barra, clip, tope, pasadores, meses, placa(-112, 26, 34, 12)],
});

guardar("DS-07", {
  titulo: "DS-07 · Escalera de supervivencia",
  cuerpo: k.plateHtml({
    fig: "Fig DS-07",
    title: "Escalera de supervivencia",
    hint: "Cursor · flechas",
    readout: texto(C, C.ini),
    keys: [
      { mark: "lit", label: `Barra del 50 %: la escalera la cruza en el mes ${mediana}` },
      { mark: "raised", label: "Peldaños: rachas que siguen cayendo después de ese mes" },
      { mark: "edge", label: "Pasadores: lo mismo si subir o bajar fuera azar" },
    ],
    caption: `Al pasar cada mes, el carro avanza y el peldaño baja hasta la parte de las rachas de caída que aún no termina. El contrapeso sube lo mismo: son las rachas que ya acabaron. Se midieron ${m["Rachas analizadas"]} rachas seguidas de baja del tipo de cambio mensual. La mitad termina al cumplir ${mediana} meses; en promedio duran ${m["Duración media KM (meses)"].toFixed(1)} meses, contra ${m["Media azar geométrico (meses)"].toFixed(1)} del azar. La brecha mayor es de ${m["Brecha máxima vs azar (pp)"]} puntos y el azar queda dentro del margen de error de la curva, así que la ventaja es solo un indicio.`,
    body: marco(svg, "Escalera de supervivencia: las flechas recorren los meses de la racha"),
  }),
  live: vivo(mano, meta, texto, escena),
});
