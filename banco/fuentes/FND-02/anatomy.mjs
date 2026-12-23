import { k, celda, guardar } from "../../kit/anatomy.mjs";

// Quimógrafo con amortiguador: un tambor gira un trimestre por paso; una pluma traza el dato y otra,
// unida a la primera por un émbolo con resorte, traza el nivel suave.
const { datos, metricas } = celda("FND-02", "pbi_trimestral");
const N = datos.fechas.length;
const K = datos.ganancia_k;
const trimestre = (f) => `${f.slice(0, 4)} T${(Number(f.slice(5, 7)) + 2) / 3}`;
const CAIDA = datos.observado.reduce((m, v, i) => (v - datos.nivel_kalman[i] < datos.observado[m] - datos.nivel_kalman[m] ? i : m), 0);

const BASE = { x: -98, y: -50, w: 202, d: 112, r: 8 };
const M = {
  n: N, inicio: N - 1, etiquetas: datos.fechas.map(trimestre), dato: datos.observado, nivel: datos.nivel_kalman,
 
  cx: -44, r: 34, z0: 14, alto: 100, vMin: 70000, porMil: 1, paso: (3.8 * Math.PI) / 180,
  yA: -9, yB: 9, xCol: 68,
};
const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [M.cx, 0, 128], [34, 0, 136], [M.xCol, 0, 128]], 640, 420, { pad: 40, azimuth: 50 },
);

function en(p) { return k.iso(p, P); }
function S(s, o) { return k.solidSvg(s, o); }
function L(d, o) { return k.lineSvg(d, o); }
function D(pts, o) { return k.dotsSvg(pts.map(en), o); }
function losa(x, y, w, d, r, z, h, o, b = 0.4) { return S(k.slabOf({ x, y, w, d, r }, z, h, P, 3, b), o); }
function altura(v) { return M.z0 + 4 + ((v - M.vMin) / 1000) * M.porMil; }

// Resorte vertical, partido en mitad trasera y mitad delantera
function resorte(cx, cy, z0, z1, radio, vueltas) {
  const cam = k.cameraOf(P), a0 = Math.atan2(cam.sinA, cam.cosA) + Math.PI / 2, total = vueltas * 20;
  const partes = [[], []];
  let tramo = [], lado = null;
  for (let i = 0; i <= total; i++) {
    const a = a0 + (i / 20) * Math.PI * 2, nx = Math.cos(a), ny = Math.sin(a);
    const p = en([cx + radio * nx, cy + radio * ny, z0 + (z1 - z0) * (i / total)]);
    const l = nx * cam.cosA + ny * cam.sinA > 1e-6 ? 1 : 0;
    tramo.push(p);
    if (lado === null) { lado = i ? l : null; continue; }
    if (l !== lado) { partes[lado].push(k.pathOf(tramo)); tramo = [p]; lado = l; }
  }
  if (tramo.length > 1) partes[lado].push(k.pathOf(tramo));
  return partes.map((x) => x.join(""));
}

function pintar(u) {
  const i = Math.min(M.n - 1, Math.floor(u)), j = Math.min(M.n - 1, i + 1), f = u - i;
  const va = (s) => s[i] + (s[j] - s[i]) * f;
  const zA = altura(va(M.dato)), zB = altura(va(M.nivel));
  const az = (P.azimuth * Math.PI) / 180, borde = az + Math.PI / 2;
  const enTambor = (a, z) => en([M.cx + M.r * Math.cos(a), M.r * Math.sin(a), z]);

  // Papel: una línea por año, que gira con el tambor
  let anios = "";
  const guia = Math.asin(M.yB / M.r);
  for (let q = -60; q < M.n + 60; q += 4) {
    const a = guia + (u - q) * M.paso;
    if (a < borde - 0.03 && a > az - Math.PI / 2 + 0.03) anios += k.pathOf([enTambor(a, M.z0), enTambor(a, M.z0 + M.alto)]);
  }
  // Cada trazo nace en su pluma y el pasado se aleja hacia la izquierda
  const trazo = (serie, y) => {
    const a0 = Math.asin(y / M.r), puntos = [];
    for (let a = a0, q = u; ; ) {
      const b = Math.min(M.n - 1, Math.floor(q)), g = q - b, s = Math.min(M.n - 1, b + 1);
      const v = serie[b] + (serie[s] - serie[b]) * g;
      puntos.push(enTambor(a, altura(v)));
      if (q <= 0 || a >= borde - 1e-9) break;
      let q1 = Math.ceil(q) - 1;
      const limite = u - (borde - a0) / M.paso;
      if (q1 < limite) q1 = limite;
      q = Math.max(0, q1); a = a0 + (u - q) * M.paso;
    }
    return puntos.length > 1 ? k.pathOf(puntos) : "";
  };
  const finTrazo = (serie, y) => {
    const a = Math.asin(y / M.r) + u * M.paso;
    return a < borde ? k.dotsSvg([enTambor(a, altura(serie[0]))], { size: 0.7, tone: "mid" }) : "";
  };
  const papel = L(anios, { tone: "faint" }) + L(trazo(M.dato, M.yA), { tone: "mid" }) + finTrazo(M.dato, M.yA)
    + L(trazo(M.nivel, M.yB), { tone: "hi", className: "fnd-nivel" }) + finTrazo(M.nivel, M.yB);

  const brazo = (y, z, lit) => {
    const x0 = M.cx + Math.sqrt(M.r * M.r - y * y), o = lit ? { tone: "hi", lit: true } : { tone: "mid" };
    return S(k.extrude([[x0 + 0.2, y - 0.3], [x0 + 7, y - 1.5], [M.xCol - 7, y - 1.5], [M.xCol - 7, y + 1.5], [x0 + 7, y + 1.5], [x0 + 0.2, y + 0.3]], z - 1.2, 2.4, P), o);
  };
  const columna = (y, z, lit) => {
    const x = M.xCol, plan = { x: x - 7, y: y - 7, w: 14, d: 14, r: 2 }, alto = 118;
    const tubo = (a, b) => S(k.cylinder(x, y, 3.4, a, b - a, P, 24), { tone: "mid", crease: "none" });
    return tubo(7, z - 6) + S(k.slabOf(plan, z - 6, 12, P, 3, 0.5), lit ? { tone: "hi", crease: "lo" } : { tone: "mid" })
      + L(k.ring(x, y, 4.8, z + 6, P, 24), { tone: "lo" }) + D([[x - 4.8, y + 4.8, z + 6], [x + 4.8, y - 4.8, z + 6]])
      + S(k.cylinder(x + 1, y + 9.6, 2.6, z - 2.5, 5, P, 20), { tone: "mid" }) + L(k.knurl(x + 1, y + 9.6, 2.6, z - 2.5, z + 2.5, 18, P, 0.2)) + tubo(z + 6, alto);
  };

  // Émbolo: la varilla sale del brazo del dato y entra al cilindro que sostiene el brazo del nivel
  const x = 34, zc = zB + 11, base = zA + 1.6;
  const [atras, frente] = resorte(x, 0, base + 1.4, zc, 3.6, 4);
  const ladoA = brazo(M.yA, zA, false) + losa(x - 6, -11.5, 12, 17, 1.6, zA - 1.4, 3, { tone: "mid" }) + D([[x - 4, 3.6, zA + 1.6], [x + 4, -9.6, zA + 1.6]], { size: 0.4 });
  const embolo = S(k.cylinder(x, 0, 4.6, base, 1.4, P, 24), { tone: "mid" }) + L(k.ring(x, 0, 3.6, base + 1.4, P, 24)) + L(atras, { tone: "lo" })
    + S(k.cylinder(x, 0, 1.4, base + 1.4, zc - base - 1.4, P, 16), { tone: "mid", crease: "none" }) + L(frente, { tone: "mid" });
  const abraz = { x: 23.5, y: -7, w: 18, d: 17.5, r: 2.5 };
  const cilindro = S(k.cylinder(x, 0, 5.4, zc, 4, P, 28), { tone: "mid", inner: L(k.sideArc(x, 0, 5.4, zc + 1.6, P), { tone: "faint" }) });
  const arriba = S(k.slabOf(abraz, zc + 4, 5, P, 4, 0.5), { tone: "mid" }) + D([[26, -4.5, zc + 9], [26, 8, zc + 9], [39, 8, zc + 9]])
    + S(k.cylinder(x, 0, 5.4, zc + 9, 7, P, 28, 0.5), { tone: "mid", inner: L(k.sideArc(x, 0, 5.4, zc + 14, P), { tone: "faint" }) })
    + S(k.cylinder(x, 0, 2, zc + 16, 1.6, P, 18), { tone: "mid" });
  return {
    papel, colA: columna(-14, zA, false), ladoA, embolo: embolo + cilindro,
    ladoB: brazo(M.yB, zB, true) + losa(24.5, 7.6, 5, 2.8, 0.6, zB + 1.2, zc + 4 - zB - 1.2, { tone: "mid", crease: "none" }, 0) + arriba,
    colB: columna(14, zB, true),
  };
}

function leer(u) {
  const i = Math.round(u), miles = (v) => Math.round(v).toLocaleString("en-US");
  return M.etiquetas[i] + " · dato " + miles(M.dato[i]) + " · nivel " + miles(M.nivel[i]);
}

const capa = (id, html) => `<g data-capa="${id}">${html}</g>`;
const tornillo = (x, y, z, r = 1.4) => L(k.ring(x, y, r, z, P, 14)) + D([[x, y, z]], { size: 0.45 });

function base() {
  const o = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  for (const [x, y] of k.corners(BASE, 20).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P))) {
    o.push(S(k.cylinder(x, y, 7, -17, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -15.4, 3.4, P, 28), { tone: "mid" }));
  }
  o.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.4), { tone: "mid" }), L(k.planOutline(k.insetPlan(BASE, 5), 0, P)));
  for (const [x, y] of k.corners(BASE, 11)) o.push(tornillo(x, y, 0, 2.2));
  return o.join("");
}

function tambor() {
  const o = [], { cx, r, z0, alto } = M;
  // Motor que hace girar el plato
  o.push(losa(-8, -42, 30, 20, 2.5, 0, 14, { tone: "mid", inner: L(k.sideSeam({ x: -8, y: -42, w: 30, d: 20, r: 2.5 }, 10, P, 3), { tone: "faint" }) }));
  o.push(D([[-4, -38, 14], [18, -38, 14], [18, -26, 14], [-4, -26, 14]]), S(k.cylinder(7, -32, 6, 14, 3, P, 28), { tone: "mid" }), L(k.knurl(7, -32, 6, 14, 17, 28, P, 0.2)), L(k.ring(7, -32, 3.4, 17, P, 20)));
  // Zócalo, plato y tambor
  o.push(S(k.cylinder(cx, 0, 40, 0, 5, P, 64, 0.6), { tone: "mid" }), S(k.cylinder(cx, 0, 33, 5, 4, P, 64), { tone: "lo" }));
  const marcas = k.knurl(cx, 0, 37, 9, 14, 96, P, 0.3);
  o.push(S(k.cylinder(cx, 0, 37, 9, 5, P, 72, 0.5), { tone: "mid" }), L(marcas));
  // Escala del papel: cada línea son 20 mil millones de soles
  let finas = "";
  for (let v = 80000; v <= 160000; v += 20000) finas += k.sideArc(cx, 0, r, altura(v), P, 48);
  o.push(S(k.cylinder(cx, 0, r, z0, alto, P, 72), { tone: "mid", inner: L(finas, { tone: "faint" }) }));
  return o.join("");
}

function tapa() {
  const { cx, r, z0, alto } = M, z = z0 + alto;
  const o = [S(k.cylinder(cx, 0, r + 1.2, z, 3, P, 72, 0.5), { tone: "mid" }), L(k.ring(cx, 0, r - 5, z + 3, P, 64), { tone: "faint" })];
  for (let a = 0; a < 6; a++) o.push(tornillo(cx + 20 * Math.cos((a * Math.PI) / 3), 20 * Math.sin((a * Math.PI) / 3), z + 3, 1.3));
  o.push(S(k.cylinder(cx, 0, 9, z + 3, 2.5, P, 36), { tone: "mid" }), S(k.cylinder(cx, 0, 5, z + 5.5, 6, P, 28), { tone: "mid" }), L(k.knurl(cx, 0, 5, z + 5.5, z + 11.5, 26, P, 0.2)), D([[cx, 0, z + 11.5]], { tone: "hi" }));
  return o.join("");
}

function pieColumnas() {
  const x = M.xCol, o = [losa(x - 13, -27, 26, 54, 3, 0, 4, { tone: "mid" })];
  [[-9, -23], [9, -23], [-9, 23], [9, 23]].forEach(([a, b]) => o.push(tornillo(x + a, b, 4)));
  for (const y of [-14, 14]) o.push(S(k.cylinder(x, y, 5.4, 4, 3, P, 28), { tone: "mid" }));
  return o.join("");
}

function puente() {
  const x = M.xCol, o = [losa(x - 6, -21, 12, 42, 2.5, 118, 6, { tone: "mid" })];
  for (const y of [-14, 14]) o.push(S(k.cylinder(x, y, 3.8, 124, 2, P, 24), { tone: "mid" }), D([[x, y, 126]]));
  o.push(D([[x - 3.6, 0, 124], [x + 3.6, 0, 124]]));
  return o.join("");
}

function frente() {
  // Perilla de ganancia: escala de 0 a 1 en 270 grados
  const x = 30, y = 42, z = 3, o = [];
  o.push(losa(10, 25, 40, 33, 4, 0, z, { tone: "mid" }));
  [[14, 29], [46, 29], [14, 54], [46, 54]].forEach(([a, b]) => o.push(tornillo(a, b, z, 1.2)));
  const g = k.radialTicks(x, y, 14.5, 20, 5, z, [1.8, 3.2], P, -Math.PI * 0.75, Math.PI * 1.5);
  o.push(L(k.ring(x, y, 14.5, z, P, 56)), L(g.minor), L(g.major, { tone: "mid" }));
  o.push(S(k.cylinder(x, y, 9.6, z, 1.6, P, 40), { tone: "mid" }), S(k.cylinder(x, y, 8, z + 1.6, 7, P, 40, 0.5), { tone: "hi", crease: "lo" }), L(k.knurl(x, y, 8, z + 1.6, z + 8.6, 40, P, 0.3)));
  const a = (-0.75 + K * 1.5) * Math.PI;
  o.push(L(k.lineOnTop([x, y], [x + 8 * Math.sin(a), y - 8 * Math.cos(a)], z + 8.6, P), { tone: "hi" }), D([[x, y, z + 8.6]], { tone: "hi" }));
  // Placa de rótulo
  o.push(losa(-76, 44, 46, 11, 1.5, 0, 0.9, { tone: "lo", crease: "none" }, 0), L(k.planOutline({ x: -74.6, y: 45.4, w: 43.2, d: 8.2, r: 1 }, 0.9, P, 3), { tone: "faint" }));
  [[47.4, 28], [49.5, 34], [51.6, 20]].forEach(([b, w]) => o.push(L(k.lineOnTop([-70, b], [-70 + w, b], 0.9, P), { free: true })));
  return o.join("");
}

const v = pintar(M.inicio);
const svg = k.figureSvg({
  width: 640, height: 420,
  label: "Registrador de tambor con dos plumas. Una pluma sigue el dato de cada trimestre; la otra, unida a la primera por un émbolo con resorte, sigue el nivel suave. Las dos trazan su línea en el tambor, que gira un trimestre por paso.",
  body: [base(), tambor(), capa("papel", v.papel), tapa(), pieColumnas(), capa("colA", v.colA), capa("ladoA", v.ladoA), capa("embolo", v.embolo), capa("ladoB", v.ladoB), capa("colB", v.colB), puente(), frente()],
});

const live = `
const k = { ${Object.keys(k).join(", ")} };
const M = ${JSON.stringify(M)}, P = ${JSON.stringify(P)};
${[en, S, L, D, losa, altura, resorte, pintar, leer].join("\n")}
(() => {
  const escenario = document.querySelector(".iso-stage"), lienzo = escenario.querySelector("svg");
  const lectura = document.querySelector("[data-readout]"), quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const capas = {}, previa = {};
  lienzo.querySelectorAll("[data-capa]").forEach((n) => { capas[n.dataset.capa] = n; });
  let u = M.inicio, meta = u, cuadro = 0, antes = 0, gira = !quieto.matches, vuelve = false, visible = false, espera = 0, pausa = 3;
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
      // Recorre los trimestres, descansa en el último y rebobina
      if (pausa > 0) { pausa -= dt; if (pausa <= 0) vuelve = u >= M.n - 1; }
      else if (vuelve) { u = Math.max(0, u - dt * 30); vuelve = u > 0; }
      else { u = limitar(u + dt * 2.2); if (u >= M.n - 1) pausa = 3; }
      meta = u;
    } else u = quieto.matches || Math.abs(meta - u) < 0.002 ? meta : u + (meta - u) * (1 - Math.exp(-dt / 0.3));
    dibujar();
    cuadro = visible && (gira || u !== meta) ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { antes = 0; cuadro = requestAnimationFrame(paso); } };
  const ir = (x) => {
    gira = false; meta = Math.round(limitar(x)); clearTimeout(espera);
    espera = setTimeout(() => { gira = !quieto.matches; vuelve = false; pausa = 0.5; arrancar(); }, 5000);
    arrancar();
  };
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "80px 0px" }).observe(escenario);
  const puntero = (ev) => { const c = lienzo.getBoundingClientRect(); ir(((ev.clientX - c.left) / c.width - 0.12) / 0.76 * (M.n - 1)); };
  escenario.addEventListener("pointermove", puntero);
  escenario.addEventListener("pointerdown", puntero);
  escenario.addEventListener("keydown", (ev) => {
    const b = Math.round(gira ? u : meta);
    const a = { ArrowRight: b + 1, ArrowLeft: b - 1, ArrowUp: b + 4, ArrowDown: b - 4, Home: 0, End: M.n - 1 }[ev.key];
    if (a === undefined) return;
    ev.preventDefault(); ir(a);
  });
  dibujar();
})();
`;

const miles = (x) => Math.round(x).toLocaleString("en-US");
guardar("FND-02", {
  titulo: "FND-02 · Registrador con amortiguador", live,
  cuerpo: "<style>.fnd-nivel{stroke-width:1}</style>" + k.plateHtml({
    fig: "Fig FND-02", title: "Registrador con amortiguador", hint: "Mueve el cursor · flechas", readout: leer(M.inicio),
    keys: [
      { mark: "lit", label: "Pluma del nivel: la señal de fondo, sin ruido ni estación" },
      { mark: "flat", label: "Pluma del dato: el PBI de cada trimestre, tal como se publica" },
      { mark: "raised", label: `Perilla: ganancia ${K.toFixed(2)}, cuánto se corrige el nivel con cada dato nuevo` },
    ],
    caption: `El tambor gira un trimestre por paso y cada pluma traza donde apoya, por eso las dos líneas salen algo corridas. Una pluma sigue el PBI publicado; la otra va unida por un émbolo con resorte y sigue el nivel de fondo. Cuanto más se estira o se comprime el émbolo, más se aparta el dato de su nivel, por la estación del año o por ruido pasajero. De ${M.etiquetas[0]} a ${M.etiquetas[N - 1]}, la mayor separación fue en ${M.etiquetas[CAIDA]}: el dato marcó ${miles(M.dato[CAIDA])} y el nivel ${miles(M.nivel[CAIDA])} millones de soles de 2007. El ruido explica ${metricas["Proporción de ruido (%)"].toFixed(1)}% de la variación nueva de cada trimestre.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Registrador con amortiguador: izquierda y derecha cambian de trimestre, arriba y abajo saltan un año" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${M.inicio}" aria-valuetext="${leer(M.inicio)}">${svg}</div>`,
  }),
});
