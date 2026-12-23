import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;
const { datos, metricas } = celda("PHY-02", "pbi_mensual");
const SERIES = datos.series;
const CARGA = datos.cargas_modo_1;
const N = SERIES.length;
const I_LIDER = CARGA.reduce((m, c, i) => (Math.abs(c) > Math.abs(CARGA[m]) ? i : m), 0);

// Todos cuelgan de la misma barra y tienen el mismo largo. El ángulo máximo, en radianes, es la carga.
const BASE = { x: -122, y: -70, w: 244, d: 142, r: 8 };
const PASO = 27;
const xP = (i) => (i - (N - 1) / 2) * PASO;
const H = 104; // eje de giro
const LARGO = 80;
const R_BOLA = 7.5;
const PUNTA = 5;
const ALCANCE = LARGO + R_BOLA + PUNTA;
const Z_CARRIL = 1.6;
const CARRIL = 60;
const X_MARCO = 104;

const P = k.fitProjection(
  [...k.boxCorners(BASE, -17, 0), [-X_MARCO - 4, 0, H + 14], [X_MARCO + 10, 0, H + 14]],
  ANCHO, ALTO, { pad: 38, azimuth: 50, elevation: 27 },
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

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -17, 12, P)}"/>`];
  const pies = k.corners(BASE, 20).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of pies) out.push(S(k.cylinder(x, y, 7, -17, 2, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -15, 4, P, 28), { tone: "mid" }));
  out.push(S(k.slabOf(BASE, -11, 11, P, 8, 1.5), { tone: "mid", inner: L(k.sideSeam(BASE, -7, P), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 4.5), 0, P), { tone: "lo" }));
  const tor = k.corners(BASE, 9.5);
  out.push(L(tor.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }), D(tor.map(([x, y]) => en([x, y, 0]))));
  return out.join("");
}

// Carril con escala de carga bajo cada péndulo: marca corta cada 0.1, larga en 0, 0.2, 0.4 y 0.6
function carril(i) {
  const c = { x: xP(i) - 5, y: -CARRIL, w: 10, d: CARRIL * 2, r: 1.2 };
  const t = [[], []];
  for (let j = -6; j <= 6; j++) {
    const y = ALCANCE * Math.sin(j / 10);
    t[j % 2 ? 0 : 1].push(k.lineOnTop([c.x + c.w, y], [c.x + c.w - (j % 2 ? 2.4 : 4.4), y], Z_CARRIL, P));
  }
  return S(k.slabOf(c, 0, Z_CARRIL, P, 3), { tone: "lo", crease: "none" }) + L(k.planOutline(c, Z_CARRIL, P, 3), { tone: "lo" }) + L(t[0].join(""), { tone: "lo" }) + L(t[1].join(""), { tone: "mid" }) +
    D([en([xP(i), -CARRIL + 3, Z_CARRIL]), en([xP(i), CARRIL - 3, Z_CARRIL])], { size: 0.45 });
}

// Varilla testigo: marca hasta dónde llega la punta
function testigo(i, lado) {
  const y = lado * (ALCANCE * Math.sin(Math.abs(CARGA[i])) + 2.4);
  const z = H - ALCANCE * Math.cos(CARGA[i]);
  return S(k.cylinder(xP(i), y, 2.2, Z_CARRIL, 1.8, P, 18), { tone: "mid" }) + S(k.cylinder(xP(i), y, 0.8, Z_CARRIL + 1.8, z - Z_CARRIL, P, 12), { tone: "mid", crease: "none" }) +
    S(k.cylinder(xP(i), y, 1.5, z + 1.8, 1.8, P, 16), { tone: "hi", crease: "lo" });
}

// Péndulo a un ángulo dado: punta, bola con cintura, varilla y tuerca
function pendulo(i, ang) {
  const x = xP(i);
  const s = Math.sin(ang);
  const c = Math.cos(ang);
  const en2 = (largo, lado) => [s * largo + c * lado, H - c * largo + s * lado]; // [y, z]
  const barra = (a, b, g, gx) => prismaDe(k, P, [en2(a, -g), en2(a, g), en2(b, g), en2(b, -g)], "x", x - gx, x + gx);
  const lit = i === I_LIDER;
  const op = { tone: "hi", crease: "lo", lit };
  const centro = [x, s * LARGO, H - c * LARGO];
  const [cx, cy] = k.iso(centro, P);
  const R = R_BOLA * U;
  const disco = (dx, dy, q) => `<circle cx="${(cx + dx * R).toFixed(1)}" cy="${(cy + dy * R).toFixed(1)}" r="${(q * R).toFixed(1)}"`;
  const { sinA, cosA, sinE, cosE } = k.cameraOf(P);
  const cintura = [];
  const fase = Math.atan2(sinA * cosE * c + sinE * s, cosA * cosE);
  for (let j = 0; j <= 24; j++) {
    const a = fase - Math.PI / 2 + (Math.PI * j) / 24;
    cintura.push(k.iso([x + R_BOLA * Math.cos(a), centro[1] + R_BOLA * Math.sin(a) * c, centro[2] + R_BOLA * Math.sin(a) * s], P));
  }
  const bola = `<g class="iso-solid"${lit ? ' data-lit=""' : ""}>${disco(0, 0, 1)} class="iso-shade" data-shade="0"/>${disco(-0.08, -0.12, 0.86)} class="iso-shade" data-shade="3"/>${disco(-0.22, -0.3, 0.46)} class="iso-top"/>` +
    k.lineSvg(k.pathOf(cintura), { tone: "mid", free: true }) + `${disco(0, 0, 1)} class="iso-line iso-edge" data-tone="hi"/></g>`;
  return k.solidSvg(barra(LARGO + R_BOLA - 0.6, ALCANCE, 0.8, 0.8), op) + bola +
    k.solidSvg(barra(0, LARGO - R_BOLA, 0.75, 0.75), { ...op, crease: "none" }) + k.solidSvg(barra(LARGO - R_BOLA - 4, LARGO - R_BOLA + 0.4, 1.9, 1.9), op);
}
const cubo = (i) => S(prismaDe(k, P, circulo(0, H, 3.6, 24), "x", xP(i) - 3, xP(i) + 3), { tone: "mid" }) + L(k.sideRing([xP(i) + 3, 0, H], 1.4, "x", P), { tone: "lo" }) + D([en([xP(i) + 3, 0, H])], { tone: "hi" });

// Resorte flojo entre varillas vecinas: el acoplamiento
const BAJO = 24;
const resorte = (i, a, b) => {
  const p = [xP(i) + 0.8, BAJO * Math.sin(a), H - BAJO * Math.cos(a)];
  const q = [xP(i + 1) - 0.8, BAJO * Math.sin(b), H - BAJO * Math.cos(b)];
  const n = 72;
  const pts = [];
  for (let j = 0; j <= n; j++) {
    const u = j / n;
    const r = 1.7 * Math.min(1, u * 8, (1 - u) * 8);
    const g = u * Math.PI * 2 * 7;
    pts.push(k.iso([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u + r * Math.cos(g), p[2] + (q[2] - p[2]) * u + r * Math.sin(g)], P));
  }
  return k.pathOf(pts);
};

// Caballete en A
function caballete(x) {
  const pata = (s) => S(prismaDe(k, P, [[50 * s, 3], [56 * s, 3], [4 * s, H + 6], [-2 * s, H + 6]], "x", x - 3, x + 3), { tone: "mid" });
  const out = [S(k.slabOf({ x: x - 7, y: -62, w: 14, d: 124, r: 2.5 }, 0, 3, P, 4, 0.5), { tone: "mid" }), D([-59, -40, 40, 59].map((y) => en([x, y, 3])))];
  out.push(pata(-1));
  const z = 40;
  const y = 53 - (z - 3) * 0.5;
  out.push(S(k.slabOf({ x: x - 2, y: -y, w: 4, d: 2 * y, r: 0.4 }, z, 5, P, 2, 0.3), { tone: "mid" }));
  out.push(pata(1));
  return out.join("");
}

function barra() {
  const b = { x: -X_MARCO - 5, y: -5, w: 2 * X_MARCO + 10, d: 10, r: 1.5 };
  const z = H + 4.4;
  const out = [S(k.slabOf(b, z, 8, P, 4, 0.7), { tone: "mid", inner: L(k.sideSeam(b, z + 2.4, P, 4), { tone: "faint" }) })];
  for (let i = 0; i < N; i++) out.push(S(k.cylinder(xP(i), 0, 2.4, z + 8, 1.8, P, 20), { tone: "mid" }), D([en([xP(i), 0, z + 9.8])], { tone: "hi" }));
  for (const x of [-X_MARCO + 1, X_MARCO - 1]) {
    out.push(S(k.cylinder(x, 0, 4, z + 8, 4.4, P, 28), { tone: "mid" }), L(k.knurl(x, 0, 4, z + 8, z + 12.4, 24, P, 0.2), { tone: "lo" }), D([en([x, 0, z + 12.4])], { tone: "hi" }));
  }
  return out.join("");
}

// Botón de selección al pie de cada carril: sube el que se está leyendo
const BOTON_Y = 64.6;
const boton = (i) => L(k.ring(xP(i), BOTON_Y, 3.4, 0, P, 24), { tone: "lo" }) +
  `<g data-boton="${i}">${S(k.cylinder(xP(i), BOTON_Y, 2.5, 0, i === I_LIDER ? 5 : 1.4, P, 22), { tone: "hi", crease: "lo" })}</g>`;

const texto = (i) => `${SERIES[i]} · carga ${CARGA[i].toFixed(2)} · aporta ${(100 * CARGA[i] * CARGA[i]).toFixed(0)}% del modo`;

const cuerpos = SERIES.map((_, i) =>
  testigo(i, -1) + cubo(i) + `<g data-pendulo="${i}">${pendulo(i, CARGA[i])}</g>` + testigo(i, 1) +
  (i < N - 1 ? `<path data-resorte="${i}" class="iso-line" data-tone="mid" d="${resorte(i, CARGA[i], CARGA[i + 1])}"/>` : ""));

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: `Siete péndulos iguales colgados de una misma barra, uno por serie económica mensual. Oscilan juntos y la amplitud de cada uno es su carga en el primer modo. ${SERIES[I_LIDER]} es el que más se abre.`,
  body: [base(), SERIES.map((_, i) => carril(i)).join(""), caballete(-X_MARCO), cuerpos.join(""), caballete(X_MARCO), barra(), SERIES.map((_, i) => boton(i)).join("")],
});

const live = `
(() => {
  const P = ${JSON.stringify(P)};
  const SERIES = ${JSON.stringify(SERIES)}, CARGA = ${JSON.stringify(CARGA)};
  const N = SERIES.length, PASO = ${PASO}, H = ${H}, LARGO = ${LARGO}, R_BOLA = ${R_BOLA}, ALCANCE = ${ALCANCE}, U = ${U}, I_LIDER = ${I_LIDER}, BAJO = ${BAJO}, BOTON_Y = ${BOTON_Y};
  const FRAC = ${JSON.stringify(SERIES.map((_, i) => Number((en([xP(i), 0, 30])[0] / ANCHO).toFixed(4))))};
  const CICLO = 3.2; // segundos por vaivén: el mismo para todos
  const k = { iso, pathOf, cameraOf, segment, solidSvg, lineSvg };
  const xP = ${xP.toString()};
  ${prismaDe.toString()}
  ${pendulo.toString()}
  const resorte = ${resorte.toString()};
  const texto = ${texto.toString()};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const uno = (n, i) => lienzo.querySelector("[data-" + n + '="' + i + '"]');
  const nodos = SERIES.map((_, i) => ({ p: uno("pendulo", i), r: uno("resorte", i), b: uno("boton", i) }));
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");

  let meta = I_LIDER, t = 0, reloj = 0, recorrido = !quieto.matches, cuadro = 0, previo = 0, visible = false, espera = 0;
  const alto = SERIES.map((_, i) => (i === meta ? 5 : 1.4));

  function dibujar() {
    const fase = Math.cos((2 * Math.PI * t) / CICLO);
    nodos.forEach((n, i) => {
      n.p.innerHTML = pendulo(i, CARGA[i] * fase);
      if (n.r) n.r.setAttribute("d", resorte(i, CARGA[i] * fase, CARGA[i + 1] * fase));
      const va = i === meta ? 5 : 1.4;
      if (alto[i] !== va) {
        alto[i] = quieto.matches || Math.abs(va - alto[i]) < 0.02 ? va : alto[i] + (va - alto[i]) * 0.2;
        n.b.innerHTML = solidSvg(cylinder(xP(i), BOTON_Y, 2.5, 0, alto[i], P, 22), { tone: "hi", crease: "lo" });
      }
    });
    const s = texto(meta);
    if (lectura.textContent !== s) lectura.textContent = s;
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(meta));
      escenario.setAttribute("aria-valuetext", s);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    if (recorrido) { reloj += dt; meta = (I_LIDER + Math.floor(reloj / CICLO)) % N; }
    t = quieto.matches ? 0 : t + dt;
    dibujar();
    cuadro = visible && !quieto.matches ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const elegir = (i) => {
    recorrido = false;
    meta = Math.min(N - 1, Math.max(0, i));
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = ((meta - I_LIDER + N) % N) * CICLO; arrancar(); }, 4200);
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
    else if (e.key === "End") a = N - 1;
    if (a === null) return;
    e.preventDefault();
    elegir(a);
  });
  dibujar();
})();
`;

const mes = (f) => f.slice(0, 7);
const F = datos.fechas;
const orden = CARGA.map((_, i) => i).sort((a, b) => CARGA[b] - CARGA[a]);
const cuerpo = k.plateHtml({
  fig: "Fig PHY-02",
  title: "Péndulos acoplados",
  hint: "Mueve el cursor · flechas",
  readout: texto(I_LIDER),
  keys: [
    { mark: "lit", label: `${SERIES[I_LIDER]}: la serie que más pesa en el movimiento común` },
    { mark: "raised", label: "Péndulos: una serie mensual cada uno" },
    { mark: "edge", label: "Resortes: lo que ata a las series entre sí" },
  ],
  caption: `De izquierda a derecha: ${SERIES.slice(0, -1).join(", ")} e ${SERIES[N - 1]}. Las siete cuelgan de la misma barra y van al mismo compás. Cuánto se abre cada una es su carga, es decir, cuánto sigue al movimiento común. ${SERIES[orden[0]]} (${CARGA[orden[0]].toFixed(2)}) y ${SERIES[orden[1]]} (${CARGA[orden[1]].toFixed(2)}) se abren más; ${SERIES[orden[N - 1]]} (${CARGA[orden[N - 1]].toFixed(2)}) casi no se mueve. Este primer modo explica el ${metricas["Varianza modo 1 (%)"]}% de la variación en ${metricas["Meses alineados"]} meses (${mes(F[0])} a ${mes(F[F.length - 1])}). Hacen falta ${metricas["Modos para 80%"]} modos para llegar al 80%.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Serie elegida: las flechas pasan de un péndulo a otro" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${I_LIDER}" aria-valuetext="${texto(I_LIDER)}">${svg}</div>`,
});

guardar("PHY-02", { titulo: "PHY-02 · Péndulos acoplados", cuerpo, live });
