// Figs 2–5 · Las piezas del banco. Construidas con el kit de Anatomy (MIT, github.com/wheresryan22/anatomy).
//
//   Fig 2 · Resorte de Hooke (módulo B): la masa vuelve al equilibrio con el φ real de la serie.
//   Fig 3 · Tablero de Galton (módulo C): el histograma de la serie contra la campana de Gauss.
//   Fig 4 · Tamiz STL (módulo D): tendencia, estación y residuo en tres bandejas apiladas.
//   Fig 5 · Riel del backtest: las 10 ventanas de origen móvil y cuáles ganó el retador.
//
// Cada figura se dibuja entera desde sus datos con funciones autocontenidas: la misma función corre
// en Node (render inicial con la serie demo) y en el navegador (con los datos que inyecta la app
// entre los marcadores PIEZA_JSON). Uso: node build_piezas.mjs  → 8 archivos (4 figuras × 2 temas).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "./kit/iso-kit.mjs";

Object.assign(globalThis, k); // las funciones de dibujo usan el kit sin prefijo, igual que en el navegador
const HERE = dirname(fileURLToPath(import.meta.url));
const kitScript = () => readFileSync(join(HERE, "kit", "iso-kit.mjs"), "utf8").replace(/^export /gm, "");
const DEMO = JSON.parse(readFileSync(join(HERE, "demo_piezas.json"), "utf8"));

// ───────────────────────────── Fig 2 · Resorte ─────────────────────────────
function dibujarResorte(D, P, s) {
  const S = (paths, style) => solidSvg(paths, style);
  const L = (d, style) => lineSvg(d, style);
  const out = [];
  const PLATE = { x: -130, y: -35, w: 260, d: 70, r: 6 };
  out.push(`<path class="iso-halo" d="${haloOf(PLATE, -8, 8, P)}"/>`);
  out.push(S(slabOf(PLATE, -8, 8, P, 8, 1.4), { tone: "mid" }));
  out.push(L(planOutline(insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const reglas = topTicks(-110, 110, 10, 5, 22, 0, [2, 4.5], P);
  out.push(L(reglas.minor, { tone: "lo" }), L(reglas.major, { tone: "mid" }));
  out.push(L(lineOnTop([0, -30], [0, 30], 0, P), { tone: "hi", dashed: true }));
  out.push(faceTextSvg(topMatrix([3, -27], 0, P, "x"), "equilibrio", { size: 4, tone: "mid" }));
  const X0 = 80;
  if (D.vida) {
    out.push(L(lineOnTop([X0 / 2, -30], [X0 / 2, -14], 0, P), { tone: "lo", dotted: true }));
    out.push(faceTextSvg(topMatrix([X0 / 2 + 2, -27], 0, P, "x"), "mitad del shock", { size: 3.4, tone: "lo" }));
  }
  out.push(L(lineOnTop([X0, -30], [X0, -14], 0, P), { tone: "lo", dotted: true }));
  out.push(faceTextSvg(topMatrix([X0 + 2, -27], 0, P, "x"), "shock", { size: 3.4, tone: "lo" }));
  out.push(S(slabOf({ x: -112, y: -4, w: 226, d: 8, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" }));
  out.push(S(slabOf({ x: -124, y: -24, w: 12, d: 48, r: 1.5 }, 0, 46, P, 3, 0.6), { tone: "mid" }));
  out.push(dotsSvg([[-118, -18, 40], [-118, 18, 40], [-118, -18, 8], [-118, 18, 8]].map(([x, y, z]) => iso([x - 6, y, z], P)), { size: 0.5 }));
  const espiral = coil(-112, -12 + s, [0, 15], 7, 11, "x", P, 18);
  out.push(`<g data-part="espiral-atras">${L(espiral.back, { tone: "lo" })}</g>`);
  out.push(`<g data-part="masa">${S(slabOf({ x: -12 + s, y: -13, w: 24, d: 26, r: 2.5 }, 3, 24, P, 4, 1), { tone: "hi", lit: true })}</g>`);
  out.push(`<g data-part="espiral-frente">${L(espiral.front, { tone: "hi" })}</g>`);
  return out.join("");
}
function lecturaResorte(D, s) {
  const pct = Math.round((100 * s) / 80);
  if (!(D.phi > 0 && D.phi < 1)) return `φ ${D.phi.toFixed(3)} · sin resorte: el shock no vuelve`;
  return `φ ${D.phi.toFixed(3)} · queda ${pct}% · vida media ${D.vida} per.`;
}

// ───────────────────────────── Fig 3 · Galton ─────────────────────────────
function dibujarGalton(D, P) {
  const S = (paths, style) => solidSvg(paths, style);
  const L = (d, style) => lineSvg(d, style);
  const out = [];
  const PLATE = { x: -125, y: -70, w: 250, d: 120, r: 6 };
  out.push(`<path class="iso-halo" d="${haloOf(PLATE, -8, 8, P)}"/>`);
  out.push(S(slabOf(PLATE, -8, 8, P, 8, 1.4), { tone: "mid" }));
  out.push(L(planOutline(insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  // tolva y clavos: el azar que suma muchos golpes pequeños (TLC)
  out.push(L(lineOnTop([-30, -64], [-6, -54], 0, P) + lineOnTop([30, -64], [6, -54], 0, P), { tone: "mid" }));
  const clavos = [];
  for (let fila = 0; fila < 6; fila++) {
    for (let j = 0; j <= fila + 4; j++) {
      const x = (j - (fila + 4) / 2) * 13;
      clavos.push([x, -48 + fila * 7]);
    }
  }
  for (const [x, y] of clavos) out.push(S(cylinder(x, y, 1.3, 0, 4, P, 12), { tone: "mid", crease: "none" }));
  // contenedores: una barra por intervalo del histograma de la serie
  const n = D.barras.length;
  const ancho = 200 / n;
  const ALTO = 58;
  const orden = D.barras.map((v, i) => i).sort((a, b) => depthOf([-100 + (a + 0.5) * ancho, 18, 0], P) - depthOf([-100 + (b + 0.5) * ancho, 18, 0], P));
  for (const i of orden) {
    const x0 = -100 + i * ancho;
    const alto = Math.max(0.6, D.barras[i] * ALTO);
    out.push(S(slabOf({ x: x0 + 1.2, y: 6, w: ancho - 2.4, d: 24, r: 0.8 }, 0, alto, P, 3, 0.3), { tone: "hi" }));
  }
  // campana teórica con la misma media y desviación
  const curva = D.normal.map((v, i) => [-100 + (i + 0.5) * ancho, 18, v * ALTO]);
  out.push(L(pathOf(pointsAt(curva, P)), { tone: "lit", free: "both" }));
  out.push(faceTextSvg(topMatrix([-118, 40], 0, P, "x"), "barras = tu serie · línea = campana de Gauss", { size: 3.6, tone: "lo" }));
  return out.join("");
}
function lecturaGalton(D) {
  return `curtosis ${D.curtosis} · ${D.normal_aceptada ? "Normal defendible" : "no es Normal"} · gana ${D.ganadora}`;
}

// ───────────────────────────── Fig 4 · Tamiz STL ─────────────────────────────
function dibujarTamiz(D, P) {
  const S = (paths, style) => solidSvg(paths, style);
  const L = (d, style) => lineSvg(d, style);
  const out = [];
  const BANDEJA = { x: -120, y: -30, w: 240, d: 60, r: 3 };
  const niveles = [
    { z: 0, dy: 0, datos: D.residuo, texto: "residuo · lo que el stock de seguridad cubre" },
    { z: 26, dy: -70, datos: D.estacional, texto: `estación · Fs ${D.fs.toFixed(2)}` },
    { z: 52, dy: -140, datos: D.tendencia, texto: `tendencia · Ft ${D.ft.toFixed(2)}` },
  ];
  // escalera: cada bandeja más alta y más atrás, para que las tres trazas se vean
  niveles.slice().reverse().forEach((nivel) => {
    const B = { ...BANDEJA, y: BANDEJA.y + nivel.dy };
    for (const [x, y] of corners(B, 6)) out.push(S(cylinder(x, y, 1.8, -4, nivel.z + 4, P, 14), { tone: "mid", crease: "none" }));
  });
  niveles.slice().reverse().forEach((nivel, inv) => {
    const idx = 2 - inv;
    const BANDEJA_N = { ...BANDEJA, y: BANDEJA.y + nivel.dy };
    const B = BANDEJA_N;
    out.push(S(slabOf(B, nivel.z, 3, P, 6, 0.6), { tone: idx === 1 ? "hi" : "mid" }));
    out.push(L(planOutline(insetPlan(B, 4), nivel.z + 3, P), { tone: "lo" }));
    for (let i = 1; i < 4; i++) out.push(L(lineOnTop([B.x + 5, B.y + (B.d * i) / 4], [B.x + B.w - 5, B.y + (B.d * i) / 4], nivel.z + 3, P), { tone: "faint" }));
    if (nivel.datos.length > 1) {
      const pts = nivel.datos.map((v, i) => [B.x + 8 + (i / (nivel.datos.length - 1)) * (B.w - 16), B.y + B.d - 6 - v * (B.d - 12)]);
      out.push(L(onTop(pts, nivel.z + 3.1, P), { tone: idx === 1 ? "lit" : "hi", free: "both" }));
    }
    out.push(faceTextSvg(topMatrix([B.x + 6, B.y + 5.5], nivel.z + 3, P, "x"), nivel.texto, { size: 4.5, tone: "mid" }));
  });
  return out.join("");
}
function lecturaTamiz(D) {
  return `Fs ${D.fs.toFixed(2)} · Ft ${D.ft.toFixed(2)}`;
}

// ───────────────────────────── Fig 5 · Riel del backtest ─────────────────────────────
function dibujarRiel(D, P) {
  const S = (paths, style) => solidSvg(paths, style);
  const L = (d, style) => lineSvg(d, style);
  const out = [];
  const PLATE = { x: -140, y: -45, w: 280, d: 90, r: 6 };
  const PAPEL = { x: -132, y: -8, w: 264, d: 44, r: 1.5 };
  out.push(`<path class="iso-halo" d="${haloOf(PLATE, -8, 8, P)}"/>`);
  out.push(S(slabOf(PLATE, -8, 8, P, 8, 1.4), { tone: "mid" }));
  out.push(L(planOutline(insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  out.push(S(slabOf({ x: PAPEL.x, y: -30, w: PAPEL.w, d: 6, r: 1 }, 0, 3, P, 3, 0.4), { tone: "mid" }));
  out.push(S(slabOf(PAPEL, 0, 0.8, P, 3), { tone: "hi", crease: "none", flat: true }));
  const xDe = (f) => PAPEL.x + 3 + f * (PAPEL.w - 6);
  for (const v of D.ventanas) {
    out.push(S(slabOf({ x: xDe(v.inicio), y: PAPEL.y + 1, w: Math.max(1, xDe(v.fin) - xDe(v.inicio)), d: PAPEL.d - 2, r: 0.3 }, 0.8, 0.15, P, 2), { tone: "lo", crease: "none", flat: true }));
  }
  if (D.ventanas.length) {
    out.push(L(lineOnTop([xDe(D.ventanas[0].inicio), PAPEL.y - 1], [xDe(D.ventanas[0].inicio), PAPEL.y + PAPEL.d + 1], 0.9, P), { tone: "hi", dashed: true }));
    out.push(faceTextSvg(topMatrix([xDe(D.ventanas[0].inicio) - 60, PAPEL.y + PAPEL.d + 6], 0, P, "x"), "entrenamiento ←  → prueba", { size: 3.6, tone: "lo" }));
  }
  const n = D.normalizados.length;
  if (n > 1) {
    const pts = D.normalizados.map((v, i) => [xDe(i / (n - 1)), PAPEL.y + PAPEL.d - 3 - v * (PAPEL.d - 6)]);
    out.push(L(onTop(pts, 1, P), { tone: "hi", free: "both" }));
  }
  // una lámpara por ventana: encendida si el retador le ganó al baseline en esa ventana
  for (const v of D.ventanas) {
    const x = (xDe(v.inicio) + xDe(v.fin)) / 2;
    out.push(S(cylinder(x, -27, 3.2, 3, 2.5, P, 18), { tone: "mid" }));
    out.push(S(cylinder(x, -27, 2.2, 5.5, v.gana ? 10 : 3, P, 16), { tone: v.gana ? "hi" : "lo", lit: v.gana, crease: "none" }));
    if (v.gana) out.push(S(cylinder(x, -27, 3, 15.5, 1.2, P, 16), { tone: "hi", lit: true }));
  }
  return out.join("");
}
function lecturaRiel(D) {
  const ganadas = D.ventanas.filter((v) => v.gana).length;
  const quien = D.ganador === D.baseline ? "el mejor retador" : D.ganador;
  return `${quien} gana ${ganadas} de ${D.ventanas.length} ventanas a ${D.baseline} · ${D.metrica}`;
}

// ───────────────────────────── Ensamblado ─────────────────────────────
const FIGURAS = [
  {
    nombre: "resorte", fig: "Fig 2", titulo: "Resorte de Hooke", hint: "El shock vuelve con tu φ",
    datos: DEMO.resorte, dibujar: dibujarResorte, lectura: lecturaResorte, ancho: 640, alto: 330,
    caja: [[-130, -35, -8], [130, 35, -8], [-124, -24, 46], [130, 35, 30], [-130, -35, 46]],
    keys: [{ mark: "lit", label: "Masa: la demanda desviada de su nivel" }, { mark: "raised", label: "Pared y riel: el nivel de equilibrio" }],
    caption: "φ = 1 + γ sale del ADF. Cada período sobrevive una fracción φ del desvío; la vida media es ln 0.5 / ln φ (Guía PHY-03 Hooke). Con φ ≥ 1 no hay resorte: el shock se queda.",
  },
  {
    nombre: "galton", fig: "Fig 3", titulo: "Tablero de Galton", hint: "Si las barras siguen la línea, z·σ es honesto",
    datos: DEMO.galton, dibujar: dibujarGalton, lectura: lecturaGalton, ancho: 640, alto: 380,
    caja: [[-125, -70, -8], [125, 50, -8], [-125, -70, 60], [125, 50, 60]],
    keys: [{ mark: "raised", label: "Barras: histograma de tu serie" }, { mark: "lit", label: "Línea: Normal con la misma media y desviación" }],
    caption: "Galton (1889) dejó caer bolitas entre clavos: la suma de muchos golpes pequeños da la campana (TLC, Guía FND-05). Si tu demanda no la sigue, el stock de seguridad por z·σ queda corto en la cola.",
  },
  {
    nombre: "tamiz", fig: "Fig 4", titulo: "Tamiz STL", hint: "Tres bandejas: lo lento, lo que se repite y lo que sobra",
    datos: DEMO.tamiz, dibujar: dibujarTamiz, lectura: lecturaTamiz, ancho: 640, alto: 420,
    caja: [[-120, -170, -6], [120, 30, -6], [-120, -170, 58], [120, 30, 58]],
    keys: [{ mark: "lit", label: "Bandeja del medio: la estación (Fs)" }, { mark: "raised", label: "Arriba la tendencia, abajo el residuo" }],
    caption: "STL (Cleveland et al. 1990) separa la serie como un tamiz: lo grueso queda arriba. Fs y Ft miden cuánta varianza explica cada bandeja frente al residuo (Wang, Smith y Hyndman 2006; Guía PHY-01 Fourier).",
  },
  {
    nombre: "riel", fig: "Fig 5", titulo: "Riel del backtest", hint: "Una lámpara por ventana de origen móvil",
    datos: DEMO.riel, dibujar: dibujarRiel, lectura: lecturaRiel, ancho: 680, alto: 320,
    caja: [[-140, -45, -8], [140, 45, -8], [-140, -45, 12], [140, 45, 12]],
    keys: [{ mark: "lit", label: "Lámpara encendida: el retador le ganó al baseline en esa ventana" }, { mark: "flat", label: "Tira: tu serie; franjas: las ventanas de prueba" }],
    caption: "Se entrena con todo lo anterior a cada franja y se pronostica la franja sin verla (Guía QNT-10). La regla: bajar el error al menos 5 % y ganar al menos 7 de 10 ventanas.",
  },
];

const ANIMA_RESORTE = `
let t = 0, last = 0, frame = 0;
const X0 = 80, T = 0.45;
const desplazamiento = (k) => {
  const phi = DATOS.phi;
  if (phi >= 1) return X0;
  if (phi > 0) return X0 * Math.pow(phi, k);
  return X0 * Math.pow(Math.abs(phi), k) * Math.cos(Math.PI * k);
};
const limite = Math.min(40, Math.max(12, 3 * (DATOS.vida || 4)));
function paso(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  t += dt;
  const k = t / T;
  if (k > limite + 3) t = 0;
  const s = k > limite ? X0 * Math.min(1, (k - limite) / 3) + desplazamiento(limite) * (1 - Math.min(1, (k - limite) / 3)) : desplazamiento(k);
  pintar(s);
  frame = requestAnimationFrame(paso);
}
if (matchMedia("(prefers-reduced-motion: reduce)").matches) pintar(desplazamiento(DATOS.vida || 3));
else new IntersectionObserver((e) => { const v = e[e.length - 1].isIntersecting; if (v && !frame) { last = 0; frame = requestAnimationFrame(paso); } if (!v && frame) { cancelAnimationFrame(frame); frame = 0; } }).observe(stage);
`;

for (const theme of ["dark", "light"]) {
  for (const f of FIGURAS) {
    const P = fitProjection(f.caja, f.ancho, f.alto, { pad: 22, azimuth: 40 });
    const s0 = f.nombre === "resorte" ? 80 : 0;
    const svg = figureSvg({ width: f.ancho, height: f.alto, label: `${f.titulo}: ${f.caption}`, body: f.dibujar(f.datos, P, s0) });
    const live = `
const P = ${JSON.stringify(P)};
const DATOS = /*PIEZA_JSON*/${JSON.stringify(f.datos)}/*FIN*/;
const dibujar = ${f.dibujar.toString()};
const lectura = ${f.lectura.toString()};
const stage = document.querySelector(".iso-stage");
const readout = document.querySelector("[data-readout]");
function pintar(s) {
  stage.innerHTML = figureSvg({ width: ${f.ancho}, height: ${f.alto}, label: ${JSON.stringify(f.titulo)}, body: dibujar(DATOS, P, s) });
  readout.textContent = lectura(DATOS, s);
}
pintar(${s0});
${f.nombre === "resorte" ? ANIMA_RESORTE : ""}
`;
    const body = k.plateHtml({
      fig: f.fig, title: f.titulo, hint: f.hint, readout: f.lectura(f.datos, s0), keys: f.keys, caption: f.caption,
      body: `<div class="iso-stage">${svg}</div>`,
    });
    const salida = theme === "light" ? `${f.nombre}-light.html` : `${f.nombre}.html`;
    writeFileSync(join(HERE, salida), k.pageHtml({ title: f.titulo, theme, body, script: kitScript() + live, width: f.ancho + 40 }));
    console.log("escrito", salida);
  }
}
