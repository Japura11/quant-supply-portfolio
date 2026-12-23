import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;
const { datos, metricas } = celda("PHY-01", "pbi_trimestral");

// Una lengüeta por periodo del espectro. Orden: la más larga a la izquierda (más lejos), la más corta a la derecha.
const LENG = datos.periodos_fft
  .map((periodo, i) => ({ periodo, pot: datos.potencia_fft[i], tope: datos.umbral_rojo_95[i] }))
  .sort((a, b) => b.periodo - a.periodo);
const N = LENG.length;
const I_RES = LENG.reduce((m, l, i) => (Math.abs(l.periodo - datos.periodo_dominante) < Math.abs(LENG[m].periodo - datos.periodo_dominante) ? i : m), 0);

const BASE = { x: -122, y: -56, w: 256, d: 102, r: 8 };
const PASO = 5.7;
const X0 = -103;
const xL = (i) => X0 + PASO * i;
const ANCHO_L = 3.6;
const Y_PUNTA = 12; // todas las puntas en línea, como en la ventana de un frecuencímetro
const raizY = (i) => Y_PUNTA - 10 * Math.sqrt(LENG[i].periodo); // largo de una lámina real: raíz del periodo
const Z_L = 25; // cara alta de la lámina en reposo
const ESP = 1;
const ESC = 2.3; // alto por unidad de potencia; la misma escala para el tope
const RIEL = { x: -108, y: 23, w: 216, d: 5, r: 1 };

const P = k.fitProjection(
  [...k.boxCorners(BASE, -18, 0), [xL(0), Y_PUNTA, Z_L + LENG[0].tope * ESC + 2]],
  ANCHO, ALTO, { pad: 40, azimuth: 47, elevation: 30 },
);
const en = (p) => k.iso(p, P);
const S = k.solidSvg;
const L = k.lineSvg;
const D = k.dotsSvg;

// Lámina en voladizo: doblada por la punta
const flexion = (u) => (u * u * (3 - u)) / 2;
// Frente de la mordaza en x: une las raíces vecinas
const frenteY = (x) => {
  const u = Math.min(LENG.length - 1, Math.max(0, (x - X0) / PASO));
  const j = Math.min(LENG.length - 2, Math.floor(u));
  return raizY(j) + (raizY(j + 1) - raizY(j)) * (u - j);
};
const curva = (i, x, dz, alza) => {
  const y0 = frenteY(x);
  return Array.from({ length: 9 }, (_, j) => en([x, y0 + ((Y_PUNTA - y0) * j) / 8, Z_L + dz + alza * flexion(j / 8)]));
};
const trazos = (i, alza) => {
  const a = xL(i) - ANCHO_L / 2;
  const b = xL(i) + ANCHO_L / 2;
  const izq = curva(i, a, 0, alza);
  const der = curva(i, b, 0, alza);
  const baja = curva(i, b, -ESP, alza);
  return {
    tapa: k.pathOf([...izq, ...[...der].reverse()], true),
    lado: k.pathOf([...der, ...[...baja].reverse()], true),
    filo: k.pathOf(izq) + k.pathOf(der) + k.pathOf(baja),
  };
};
// Estela: todo lo que barre la lámina, como la ve el ojo
const estela = (i) => {
  const A = LENG[i].pot * ESC;
  const b = xL(i) + ANCHO_L / 2;
  return k.pathOf([...curva(i, b, 0, A), ...curva(i, b, -ESP, -A).reverse()], true);
};

function lengueta(i) {
  const l = LENG[i];
  const x = xL(i);
  const y = Y_PUNTA;
  const lit = i === I_RES;
  const t = trazos(i, l.pot * ESC);
  const zTope = Z_L + l.tope * ESC;
  const xp = x - PASO / 2;
  // Poste del tope, a la izquierda de la punta
  const poste = S(k.slabOf({ x: xp - 0.5, y: y - 1.6, w: 1, d: 1.4, r: 0.2 }, 2, zTope - 2, P, 2), { tone: "lo", crease: "none" });
  const barrido = `<path style="fill:var(--anatomy-${lit ? "lit-top" : "mid"})" opacity="${lit ? 0.8 : 0.22}" d="${estela(i)}"/>`;
  const hoja = `<g class="iso-solid" data-hoja="${i}"${lit ? ' data-lit=""' : ""}><path class="iso-shade" data-shade="0" d="${t.lado}"/><path class="iso-top" d="${t.tapa}"/><path class="iso-line iso-edge" data-tone="mid" d="${t.filo}"/></g>`;
  // Punta pintada, como en un frecuencímetro de verdad
  const punta = `<g data-punta="${i}" transform="${k.translateAlong(P, [0, 0, l.pot * ESC])}">${S(k.slabOf({ x: x - ANCHO_L / 2, y, w: ANCHO_L, d: 1.2, r: 0.2 }, Z_L - 5, 5, P, 2), { tone: "hi", crease: "lo", lit })}</g>`;
  const brazo = S(k.slabOf({ x: xp - 0.8, y: y - 1.9, w: PASO / 2 + 2.2, d: 2, r: 0.3 }, zTope, 1.4, P, 2), { tone: "mid", crease: "none" });
  return poste + barrido + hoja + punta + brazo;
}

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -18, 12, P)}"/>`];
  const pies = k.corners(BASE, 20).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of pies) out.push(S(k.cylinder(x, y, 7, -18, 2, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -16, 4, P, 28), { tone: "mid" }));
  const junta = L(k.sideSeam(BASE, -3, P) + k.sideSeam(BASE, -9, P), { tone: "faint" });
  out.push(S(k.slabOf(BASE, -12, 12, P, 8, 1.5), { tone: "mid", inner: junta }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 4.5), 0, P), { tone: "lo" }));
  const tor = k.corners(BASE, 9.5);
  out.push(L(tor.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }), D(tor.map(([x, y]) => en([x, y, 0]))));
  return out.join("");
}

// Mordaza en forma de arpa: su frente sigue la raíz de cada lámina
function mordaza() {
  const x0 = xL(0) - 7;
  const x1 = xL(N - 1) + 7;
  const atras = -49;
  const frente = [[x0, raizY(0)], ...LENG.map((_, i) => [xL(i), raizY(i)]), [x1, raizY(N - 1)]];
  const anillo = (d) => [[x0, atras], ...frente.map(([x, y]) => [x, y + d]), [x1, atras]].reverse();
  const bloque = (d, z, h, inner = "") => S(k.extrude(anillo(d), z, h, P, { convex: false }), { tone: "mid", inner });
  const out = [bloque(3, 0, 2.6), bloque(0, 2.6, Z_L - ESP - 2.6, L(k.ringSeam(anillo(0), 13, P), { tone: "faint" })), bloque(0, Z_L - ESP, 7)];
  const z = Z_L - ESP + 7;
  for (let i = 1; i < N; i += 5) {
    const y = raizY(i) - 5;
    out.push(S(k.cylinder(xL(i), y, 2.6, z, 2, P, 22), { tone: "mid" }), D([en([xL(i), y, z + 2])], { tone: "hi" }));
  }
  // Placa de rótulo
  const placa = { x: 42, y: -42, w: 48, d: 15, r: 1.5 };
  out.push(S(k.slabOf(placa, z, 0.9, P, 4), { tone: "lo", crease: "none" }), L(k.planOutline(k.insetPlan(placa, 1.6), z + 0.9, P, 4), { tone: "faint" }));
  out.push(L([[5, 34], [8, 40], [11, 26]].map(([dy, w]) => k.lineOnTop([placa.x + 5, placa.y + dy - 0.5], [placa.x + 5 + w, placa.y + dy - 0.5], z + 0.9, P)).join(""), { tone: "lo", free: true }));
  return out.join("");
}

// Zócalo que sostiene los topes
const zocalo = () => {
  const t = { x: xL(0) - 7, y: Y_PUNTA - 3.5, w: xL(N - 1) - xL(0) + 14, d: 6, r: 1 };
  return S(k.slabOf(t, 0, 2, P, 3, 0.4), { tone: "mid" });
};

// Bobina que hace vibrar la fila
function bobina() {
  const x = 119;
  const y = -34;
  const out = [S(k.slabOf({ x: x - 10, y: y - 11, w: 20, d: 22, r: 2.5 }, 0, 4, P, 4, 0.5), { tone: "mid" })];
  out.push(S(k.cylinder(x, y, 8.4, 4, 2, P, 36), { tone: "mid" }));
  const vueltas = Array.from({ length: 9 }, (_, j) => k.sideArc(x, y, 6.6, 7.6 + j * 1.6, P, 28)).join("");
  out.push(S(k.cylinder(x, y, 6.6, 6, 16, P, 36), { tone: "mid", crease: "none", inner: L(vueltas, { tone: "lo" }) }));
  out.push(S(k.cylinder(x, y, 8.4, 22, 2, P, 36, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, 2.8, 24, 4, P, 24), { tone: "hi", crease: "lo" }), D([en([x, y, 28])], { tone: "hi" }));
  return out.join("");
}

function frente() {
  const out = [];
  const tope = (x) => S(k.slabOf({ x, y: RIEL.y - 1.5, w: 5, d: RIEL.d + 3, r: 1 }, 0, 7, P, 3, 0.4), { tone: "mid" }) + D([en([x + 2.5, RIEL.y + 2.5, 7])]);
  out.push(tope(RIEL.x - 5));
  out.push(S(k.slabOf(RIEL, 0, 3.4, P, 3, 0.4), { tone: "mid" }));
  out.push(`<g data-part="cursor" transform="${k.translateAlong(P, [xL(I_RES), 0, 0])}">${cursor()}</g>`);
  out.push(tope(RIEL.x + RIEL.w));
  return out.join("");
}
// Regla con una marca por lengüeta
function reglilla() {
  const t = { x: RIEL.x, y: 34, w: RIEL.w, d: 6, r: 0.8 };
  const m = (cada) => LENG.map((_, i) => i).filter((i) => ((N - 1 - i) % 5 === 0) === cada).map((i) => k.lineOnTop([xL(i), t.y], [xL(i), t.y + (cada ? 3.8 : 2.2)], 0.8, P)).join("");
  return S(k.slabOf(t, 0, 0.8, P, 3), { tone: "lo", crease: "none" }) + L(m(false), { tone: "lo" }) + L(m(true), { tone: "mid" });
}
function cursor() {
  return S(k.slabOf({ x: -5, y: RIEL.y - 1.2, w: 10, d: RIEL.d + 2.4, r: 1.2 }, 3.4, 4, P, 3, 0.4), { tone: "mid" }) +
    S(k.slabOf({ x: -0.8, y: RIEL.y - 3.6, w: 1.6, d: 4.4, r: 0.3 }, 7.4, 1, P, 2), { tone: "hi", crease: "lo" }) +
    S(k.cylinder(0, RIEL.y + 3.4, 2.6, 7.4, 4, P, 24), { tone: "hi", crease: "lo" }) + L(k.knurl(0, RIEL.y + 3.4, 2.6, 7.4, 11.4, 18, P, 0.2), { tone: "lo" }) +
    S(k.slabOf({ x: -0.7, y: RIEL.y + RIEL.d + 1.2, w: 1.4, d: 4.6, r: 0.3 }, 3.6, 1.2, P, 2), { tone: "hi", crease: "lo" });
}
function mandos() {
  const out = [];
  for (const y of [-2, 15]) {
    out.push(S(k.cylinder(120, y, 6.6, 0, 1.4, P, 32), { tone: "lo" }), S(k.cylinder(120, y, 5, 1.4, 5, P, 32, 0.3), { tone: "mid" }));
    out.push(L(k.knurl(120, y, 5, 1.4, 6.4, 28, P, 0.2), { tone: "lo" }), L(k.lineOnTop([120, y], [120, y + 5], 6.4, P), { tone: "hi" }), D([en([120, y, 6.4])], { tone: "hi" }));
  }
  return out.join("");
}

const texto = (i) => {
  const l = LENG[i];
  return `${l.periodo.toFixed(2)} trimestres · potencia ${l.pot.toFixed(2)} · umbral ${l.tope.toFixed(2)}${l.pot > l.tope ? " · supera" : ""}`;
};

const svg = k.figureSvg({
  width: ANCHO, height: ALTO,
  label: `Frecuencímetro de ${N} lengüetas, una por periodo del espectro del PBI trimestral. Cada una vibra tanto como su potencia, bajo un tope que marca el umbral del ruido. Solo la de ${LENG[I_RES].periodo.toFixed(2)} trimestres toca su tope.`,
  body: [base(), mordaza(), zocalo(), LENG.map((_, i) => lengueta(i)).join(""), bobina(), mandos(), frente(), reglilla()],
});

const cerca = (t) => LENG.reduce((m, l, i) => (Math.abs(l.periodo - t) < Math.abs(LENG[m].periodo - t) ? i : m), 0);
const segunda = LENG.map((l, i) => i).filter((i) => i !== I_RES).sort((a, b) => LENG[b].pot - LENG[a].pot)[0];
const PARADAS = [I_RES, cerca(4), segunda, 0];
const superan = LENG.filter((l) => l.pot > l.tope).length;

const live = `
(() => {
  const P = ${JSON.stringify(P)};
  const LENG = ${JSON.stringify(LENG)};
  const N = LENG.length, PASO = ${PASO}, X0 = ${X0}, ANCHO_L = ${ANCHO_L}, Y_PUNTA = ${Y_PUNTA}, Z_L = ${Z_L}, ESP = ${ESP}, ESC = ${ESC};
  const PARADAS = ${JSON.stringify(PARADAS)};
  const FRAC = ${JSON.stringify([0, N - 1].map((i) => Number((en([xL(i), RIEL.y, 4])[0] / ANCHO).toFixed(4))))};
  const k = { pathOf };
  const en = (p) => iso(p, P);
  const xL = ${xL.toString()};
  const raizY = ${raizY.toString()};
  const flexion = ${flexion.toString()};
  const frenteY = ${frenteY.toString()};
  const curva = ${curva.toString()};
  const trazos = ${trazos.toString()};
  const texto = ${texto.toString()};
  const TRIM_POR_SEG = 1.6; // un segundo equivale a 1.6 trimestres, igual para todas

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const nodoCursor = lienzo.querySelector('[data-part="cursor"]');
  const hojas = LENG.map((_, i) => {
    const g = lienzo.querySelector('[data-hoja="' + i + '"]');
    return { lado: g.querySelector(".iso-shade"), tapa: g.querySelector(".iso-top"), filo: g.querySelector(".iso-edge"), punta: lienzo.querySelector('[data-punta="' + i + '"]') };
  });
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

  let pos = ${I_RES}, meta = pos, t = 0, reloj = 0, recorrido = !quieto.matches, cuadro = 0, previo = 0, visible = false, espera = 0;

  function dibujar() {
    LENG.forEach((l, i) => {
      const alza = Math.min(l.pot, l.tope) * ESC * Math.cos((2 * Math.PI * t) / l.periodo);
      const d = trazos(i, alza);
      const h = hojas[i];
      h.lado.setAttribute("d", d.lado);
      h.tapa.setAttribute("d", d.tapa);
      h.filo.setAttribute("d", d.filo);
      h.punta.setAttribute("transform", translateAlong(P, [0, 0, alza]));
    });
    nodoCursor.setAttribute("transform", translateAlong(P, [xL(pos), 0, 0]));
    const i = limitar(Math.round(pos), 0, N - 1);
    const s = texto(i);
    if (lectura.textContent !== s) lectura.textContent = s;
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(i));
      escenario.setAttribute("aria-valuetext", s);
    }
  }
  function paso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    if (recorrido) { reloj += dt; meta = PARADAS[Math.floor(reloj / 4) % PARADAS.length]; }
    if (quieto.matches) { pos = meta; t = 0; }
    else { t += dt * TRIM_POR_SEG; pos += (meta - pos) * (1 - Math.exp(-dt / 0.22)); if (Math.abs(meta - pos) < 0.01) pos = meta; }
    dibujar();
    cuadro = visible && !quieto.matches ? requestAnimationFrame(paso) : 0;
  }
  const arrancar = () => { if (!cuadro && visible) { previo = 0; cuadro = requestAnimationFrame(paso); } };
  const mover = (i) => {
    recorrido = false;
    meta = limitar(Math.round(i), 0, N - 1);
    clearTimeout(espera);
    espera = setTimeout(() => { recorrido = !quieto.matches; reloj = 0; arrancar(); }, 4200);
    arrancar();
  };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) arrancar(); }, { rootMargin: "120px 0px" }).observe(escenario);
  const conPuntero = (e) => {
    const caja = lienzo.getBoundingClientRect();
    mover((((e.clientX - caja.left) / caja.width - FRAC[0]) / (FRAC[1] - FRAC[0])) * (N - 1));
  };
  escenario.addEventListener("pointermove", conPuntero);
  escenario.addEventListener("pointerdown", conPuntero);
  escenario.addEventListener("pointerleave", () => mover(meta));
  escenario.addEventListener("keydown", (e) => {
    const salto = e.shiftKey ? 5 : 1;
    let a = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") a = meta + salto;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") a = meta - salto;
    else if (e.key === "Home") a = 0;
    else if (e.key === "End") a = N - 1;
    if (a === null) return;
    e.preventDefault();
    mover(a);
  });
  dibujar();
})();
`;

const r = LENG[I_RES];
const mes = (f) => f.slice(0, 7);
const F = datos.fechas;
const cuerpo = k.plateHtml({
  fig: "Fig PHY-01",
  title: "Frecuencímetro de lengüetas",
  hint: "Mueve el cursor · flechas",
  readout: texto(I_RES),
  keys: [
    { mark: "lit", label: "La lengüeta que toca su tope: el ciclo que no es ruido" },
    { mark: "raised", label: "Lengüetas: una por periodo, las largas son los ciclos lentos" },
    { mark: "edge", label: "Topes: cuánto vibraría el puro ruido" },
  ],
  caption: `Cada lengüeta responde a un ciclo del PBI trimestral, sin su tendencia (${mes(F[0])} a ${mes(F[F.length - 1])}). Sube y baja tanto como la potencia de ese ciclo. Arriba tiene un tope: el umbral que el ruido casi nunca pasa. De ${N} lengüetas, ${superan === 1 ? "solo una llega" : `${superan} llegan`} al suyo: la de ${r.periodo.toFixed(2)} trimestres, cerca de medio año. Pasa por poco, ${r.pot.toFixed(2)} contra ${r.tope.toFixed(2)}, con p = ${metricas["p-valor vs ruido rojo"]}. Otra vibra casi igual, la de ${LENG[segunda].periodo.toFixed(1)} trimestres, pero su tope está en ${LENG[segunda].tope.toFixed(1)}.`,
  body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Lengüeta elegida: las flechas pasan de un periodo a otro" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${I_RES}" aria-valuetext="${texto(I_RES)}">${svg}</div>`,
});

guardar("PHY-01", { titulo: "PHY-01 · Frecuencímetro de lengüetas", cuerpo, live });
