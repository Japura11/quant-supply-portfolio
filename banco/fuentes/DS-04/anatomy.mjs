import { k, celda, guardar } from "../../kit/anatomy.mjs";

const ANCHO = 640;
const ALTO = 420;

const { datos } = celda("DS-04", "tipo_cambio");
const PERNOS = datos.puntajes_calibracion;
const Q = datos.q;
const FECHAS = datos.fechas_prueba.map((f) => f.slice(0, 7));
const ERRORES = datos.prueba_real.map((v, i) => Math.abs(v - datos.pronostico[i]));
const N = ERRORES.length;
const CABE = ERRORES.map((e) => e <= Q);
const VAN = CABE.map((_, i) => CABE.slice(0, i + 1).filter(Boolean).length);
const I_Q = PERNOS.indexOf(Q); // el perno que fija la abertura
if (I_Q < 0) throw new Error("q no coincide con ningún error de calibración");
if (Math.abs(VAN[N - 1] / N - datos.cobertura) > 1e-3) throw new Error("la cuenta no coincide con la cobertura del método");

// Misma escala de altura para pernos, piezas y mordaza. PIE es la base común de todos.
const ESC = 290;
const PIE = 1.6;
const alto = (error) => PIE + error * ESC;
const Z0 = 13; // cara superior del casillero y del plato
const Z_BRAZO = Z0 + alto(Q);
const BRAZO_H = 6;

const BASE = { x: -152, y: -66, w: 292, d: 132, r: 9 };
const BASE_H = 11;
const PATA_H = 5;

const PLATO = [70, 0];
const R_PLATO = 61;
const R_PISTA = 53; // carril de prueba
const R_APARTE = 39; // carril de las que no caben
const R_PIEZA = 1.9;
const ANG_J = Math.PI - 0.22; // lugar de la mordaza
const PASO = (Math.PI * 2) / (N + 4);

const Y_J = PLATO[1] + R_PISTA * Math.sin(ANG_J);
const X_J = PLATO[0] + R_PISTA * Math.cos(ANG_J);
const BRAZO_D = 5;
const BRAZO = { y0: Y_J - BRAZO_D / 2, y1: Y_J + BRAZO_D / 2, x1: X_J + 8 };
const PATA_D = 3.4; // ancho de las dos patas de la mordaza
const X_PATA = PLATO[0] - R_PLATO - 4.8;

const PASO_P = 2.75;
const X_P0 = -141;
const Y_P = -6;
const xPerno = (i) => X_P0 + i * PASO_P;
const X_Q = xPerno(I_Q);
const X_PF = xPerno(PERNOS.length - 1);

const P = k.fitProjection(
  [...k.boxCorners(BASE, -BASE_H - PATA_H, 0), [X_P0, -18, 66], [X_PF, -18, 66]],
  ANCHO,
  ALTO,
  { pad: 30, azimuth: 54, elevation: 35 },
);

const en = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const porProf = (pts) => [...pts].sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));

function base() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, -BASE_H - PATA_H, BASE_H, P)}"/>`];
  for (const [x, y] of porProf(k.corners(BASE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -BASE_H - PATA_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.2, -BASE_H - PATA_H + 1.6, PATA_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, -BASE_H, BASE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 3.5), 0, P), { tone: "lo" }));
  const tornillos = k.corners(BASE, 10);
  out.push(L(tornillos.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(tornillos.map(([x, y]) => en([x, y, 0])), { size: 0.5 }));

  // Regla: una marca por perno, larga cada diez
  const r = { x: X_P0 - 4, y: 32, w: X_PF - X_P0 + 8, d: 7.5, r: 1 };
  out.push(S(k.slabOf(r, 0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  const marcas = { lo: "", mid: "" };
  PERNOS.forEach((_, i) => {
    const decena = (i + 1) % 10 === 0;
    marcas[decena ? "mid" : "lo"] += k.lineOnTop([xPerno(i), r.y], [xPerno(i), r.y + (decena ? 3.8 : 2)], 0.7, P);
  });
  out.push(L(marcas.lo, { tone: "lo" }), L(marcas.mid, { tone: "mid" }));
  out.push(D([en([r.x + 2, r.y + 5, 0.7]), en([r.x + r.w - 2, r.y + 5, 0.7])], { size: 0.45 }));

  const placa = { x: -118, y: 45, w: 54, d: 11.5, r: 1.5 };
  out.push(S(k.slabOf(placa, 0, 0.9, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(placa, 1.5), 0.9, P, 4), { tone: "faint" }));
  for (const [dy, w] of [[3.6, 34], [5.8, 41], [8, 25]]) {
    out.push(L(k.lineOnTop([placa.x + 5.5, placa.y + dy], [placa.x + 5.5 + w, placa.y + dy], 0.9, P), { tone: "lo", free: true }));
  }
  out.push(D([en([placa.x + 2.8, placa.y + 5.8, 0.9]), en([placa.x + placa.w - 2.8, placa.y + 5.8, 0.9])], { size: 0.45 }));
  return out.join("");
}

function casillero() {
  const out = [];
  // Panel graduado: una línea cada S/ 0.05, a la misma escala que los pernos
  const panel = { x: X_P0 - 6, y: Y_P - 12, w: X_PF - X_P0 + 12, d: 4, r: 0.6 };
  const zPanel = Z0 + alto(0.17);
  const lineas = [0.05, 0.1, 0.15].map((e) => k.sideSeam(panel, Z0 + alto(e), P, 2)).join("");
  out.push(S(k.slabOf(panel, 0, zPanel, P, 2, 0.4), { tone: "mid", inner: L(lineas, { tone: "lo" }) }));
  for (const x of [panel.x + 8, panel.x + panel.w - 8]) {
    out.push(S(k.cylinder(x, panel.y + 2, 1.6, zPanel, 2.4, P, 18), { tone: "mid" }));
  }

  const pie = { x: X_P0 - 8, y: Y_P - 8, w: X_PF - X_P0 + 16, d: 18, r: 1.6 };
  const bloque = { x: X_P0 - 6, y: Y_P - 8, w: X_PF - X_P0 + 12, d: 15, r: 1.4 };
  out.push(S(k.slabOf(pie, 0, 3, P, 4, 0.4), { tone: "mid" }));
  out.push(S(k.slabOf(bloque, 3, Z0 - 3, P, 4, 0.5), { tone: "mid", inner: L(k.sideSeam(bloque, 9, P, 4), { tone: "faint" }) }));
  PERNOS.forEach((e, i) => {
    out.push(S(k.cylinder(xPerno(i), Y_P, 1.1, Z0, alto(e), P, 14), { tone: i === I_Q ? "hi" : "mid", crease: "lo" }));
  });
  return out.join("");
}

const RIEL = { y: 13, d: 6, h: 4 };
function riel() {
  const out = [];
  const x0 = X_P0 - 3;
  const x1 = X_PF - 1;
  const tope = (x) =>
    S(k.slabOf({ x, y: RIEL.y - 1, w: 5, d: RIEL.d + 2, r: 1.2 }, 0, 8, P, 3, 0.4), { tone: "mid" }) +
    D([en([x + 2.5, RIEL.y + 1, 8]), en([x + 2.5, RIEL.y + RIEL.d - 1, 8])], { size: 0.4 });
  out.push(tope(x0 - 5));
  out.push(S(k.slabOf({ x: x0, y: RIEL.y, w: x1 - x0, d: RIEL.d, r: 0.6 }, 0, RIEL.h, P, 3, 0.4), { tone: "mid" }));
  out.push(D([x0 + 8, (x0 + x1) / 2, x1 - 4].map((x) => en([x, RIEL.y + 3, RIEL.h])), { size: 0.45 }));
  // Carro del tope: su columna sostiene el brazo a la altura del perno elegido
  const yC = RIEL.y + RIEL.d / 2;
  out.push(S(k.slabOf({ x: X_Q - 8, y: RIEL.y - 2, w: 16, d: RIEL.d + 4, r: 1.8 }, RIEL.h, 6, P, 4, 0.5), { tone: "mid" }));
  out.push(D([-5.5, 5.5].map((dx) => en([X_Q + dx, yC + 3, RIEL.h + 6])), { size: 0.45 }));
  out.push(S(k.cylinder(X_Q, yC, 4, RIEL.h + 6, 3, P, 26), { tone: "mid" }));
  const aro = L(k.sideArc(X_Q, yC, 2.6, 26, P, 16), { tone: "faint" });
  out.push(S(k.cylinder(X_Q, yC, 2.6, RIEL.h + 9, Z_BRAZO - RIEL.h - 9, P, 22), { tone: "mid", crease: "none", inner: aro }));
  out.push(tope(x1));
  // Índice del carro sobre la regla de pernos
  out.push(S(k.slabOf({ x: X_Q - 0.8, y: RIEL.y + RIEL.d + 2, w: 1.6, d: 33 - RIEL.y - RIEL.d - 2, r: 0.4 }, RIEL.h, 1.5, P, 2), { tone: "hi", crease: "lo" }));
  return out.join("");
}

// Pata exterior: apoya en la base, fuera del plato
const pataExterior = () =>
  S(k.slabOf({ x: X_PATA - 1.6, y: BRAZO.y0 - 1.6, w: PATA_D + 3.2, d: BRAZO_D + 3.2, r: 1 }, 0, 2.4, P, 3), { tone: "mid" }) +
  S(k.slabOf({ x: X_PATA, y: BRAZO.y0, w: PATA_D, d: BRAZO_D, r: 0 }, 2.4, Z_BRAZO - 2.4, P, 1), { tone: "hi", lit: true, crease: "lo" });

// Brazo: dedo sobre el perno elegido, cubo sobre la columna y tramo hasta el plato.
// Con las dos patas forma un marco: la pieza cabe si pasa por debajo.
function brazo() {
  const yCol = RIEL.y + RIEL.d / 2;
  const bloque = (x0, x1, y0, y1, z, h) =>
    S(k.slabOf({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r: 0 }, z, h, P, 1), { tone: "hi", lit: true, crease: "lo" });
  const z = Z_BRAZO + BRAZO_H;
  return [
    bloque(BRAZO.x1 - PATA_D, BRAZO.x1, BRAZO.y0, BRAZO.y1, Z0 + 0.5, Z_BRAZO - Z0 - 0.5),
    bloque(X_Q - 1.3, X_Q + 1.3, Y_P - 1.8, BRAZO.y0, Z_BRAZO, BRAZO_H),
    bloque(X_Q - 4.5, X_Q + 4.5, BRAZO.y0, yCol + 4.5, Z_BRAZO, BRAZO_H),
    bloque(X_Q + 4.5, BRAZO.x1, BRAZO.y0, BRAZO.y1, Z_BRAZO, BRAZO_H),
    D([en([X_Q, Y_P + 1, z]), en([X_PATA + PATA_D / 2, Y_J, z]), en([BRAZO.x1 - PATA_D / 2, Y_J, z])], { size: 0.5, tone: "hi" }),
    S(k.cylinder(X_Q, yCol, 3.4, z, 4, P, 26), { tone: "mid" }),
    L(k.knurl(X_Q, yCol, 3.4, z, z + 4, 22, P, 0.2), { tone: "lo" }),
    D([en([X_Q, yCol, z + 4])], { size: 0.5, tone: "hi" }),
  ].join("");
}

const marcasPlato = (m) => k.radialTicks(...PLATO, R_PLATO, N + 4, 4, Z0, [1.8, 3.4], P, -m * PASO);
function plato() {
  const [x, y] = PLATO;
  const t = marcasPlato(0);
  return [
    S(k.cylinder(x, y, 46, 0, 3, P, 64, 0.5), { tone: "lo" }),
    S(k.cylinder(x, y, 38, 3, 3, P, 56), { tone: "mid" }),
    S(k.cylinder(x, y, R_PLATO, 6, Z0 - 6, P, 80, 0.8), { tone: "mid", inner: L(k.sideArc(x, y, R_PLATO, 9.5, P, 48), { tone: "faint" }) }),
    L([R_PISTA + 3, R_PISTA - 3, R_APARTE + 3, R_APARTE - 3].map((r) => k.ring(x, y, r, Z0, P, 72)).join(""), { tone: "faint" }),
    L(t.minor, { tone: "lo", className: "cf-menor" }),
    L(t.major, { tone: "mid", className: "cf-mayor" }),
  ].join("");
}

function eje() {
  const [x, y] = PLATO;
  return [
    S(k.cylinder(x, y, 14, Z0, 2.5, P, 44, 0.4), { tone: "mid" }),
    S(k.cylinder(x, y, 9, Z0 + 2.5, 5, P, 36), { tone: "mid" }),
    L(k.knurl(x, y, 9, Z0 + 2.5, Z0 + 7.5, 40, P, 0.2), { tone: "lo" }),
    S(k.cylinder(x, y, 4, Z0 + 7.5, 2.5, P, 26), { tone: "hi", crease: "lo" }),
    D([en([x, y, Z0 + 10])], { size: 0.6, tone: "hi" }),
  ].join("");
}

// Dónde está cada pieza cuando la mordaza mide el mes m. La que no cabe se aparta justo antes del brazo.
function lugar(i, m) {
  const faltan = i - m;
  let r = R_PISTA;
  if (!CABE[i]) {
    const t = Math.min(1, Math.max(0, (2.4 - faltan) / 1.4));
    r -= (R_PISTA - R_APARTE) * t * t * (3 - 2 * t);
  }
  const a = ANG_J + faltan * PASO;
  return [PLATO[0] + r * Math.cos(a), PLATO[1] + r * Math.sin(a)];
}
const delante = ([x, y]) => x - R_PIEZA > BRAZO.x1 || y - R_PIEZA > BRAZO.y1;

const pieza = (i) =>
  S(k.cylinder(0, 0, R_PIEZA, Z0, alto(ERRORES[i]), P, 18), { tone: CABE[i] ? "mid" : "hi", crease: "lo" });

const texto = (i) =>
  `${FECHAS[i]} · error ${ERRORES[i].toFixed(4)} · ${CABE[i] ? "cabe" : "no cabe"} (q ${Q.toFixed(4)}) · van ${VAN[i]} de ${i + 1} (${Math.round((100 * VAN[i]) / (i + 1))}%)`;
const INICIAL = CABE.indexOf(false) + 2;

function capa(m) {
  const items = ERRORES.map((_, i) => {
    const p = lugar(i, m);
    return {
      grupo: delante(p) ? 2 : 0,
      prof: k.depthOf([...p, 0], P),
      svg: `<g data-pieza="${i}" transform="${k.translateAlong(P, [...p, 0])}">${pieza(i)}</g>`,
    };
  });
  items.push({ grupo: 1, prof: 0, svg: `<g data-part="brazo">${brazo()}</g>` });
  items.push({ grupo: 2, prof: k.depthOf([...PLATO, 0], P), svg: `<g data-part="eje">${eje()}</g>` });
  return items.sort((a, b) => a.grupo - b.grupo || a.prof - b.prof).map((it) => it.svg).join("");
}

const svg = k.figureSvg({
  width: ANCHO,
  height: ALTO,
  label: `Calibre pasa o no pasa. A la izquierda, ${PERNOS.length} pernos ordenados por tamaño de error; un brazo descansa en el perno ${I_Q + 1} y fija la abertura en ${Q.toFixed(3)} soles por dólar. A la derecha, un plato giratorio lleva ${N} piezas, una por mes: ${VAN[N - 1]} caben bajo el brazo y ${N - VAN[N - 1]} no.`,
  body: [base(), casillero(), riel(), pataExterior(), plato(), `<g data-layer="piezas">${capa(INICIAL)}</g>`],
});

const live = `
(() => {
  const CF_P = ${JSON.stringify(P)};
  const CF_CABE = ${JSON.stringify(CABE.map(Number))};
  const CF_TEXTOS = ${JSON.stringify(ERRORES.map((_, i) => texto(i)))};
  const CF_N = ${N}, CF_PASO = ${PASO}, CF_ANG = ${ANG_J};
  const CF_PLATO = ${JSON.stringify(PLATO)}, CF_R_PLATO = ${R_PLATO}, CF_Z0 = ${Z0};
  const CF_PISTA = ${R_PISTA}, CF_APARTE = ${R_APARTE}, CF_R = ${R_PIEZA};
  const CF_X1 = ${BRAZO.x1}, CF_Y1 = ${BRAZO.y1};

  const escenario = document.querySelector(".iso-stage");
  const lienzo = escenario.querySelector("svg");
  const capa = lienzo.querySelector('[data-layer="piezas"]');
  const piezas = CF_CABE.map((_, i) => capa.querySelector('[data-pieza="' + i + '"]'));
  const nodoBrazo = capa.querySelector('[data-part="brazo"]');
  const nodoEje = capa.querySelector('[data-part="eje"]');
  const menor = lienzo.querySelector(".cf-menor"), mayor = lienzo.querySelector(".cf-mayor");
  const lectura = document.querySelector("[data-readout]");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const cfLimitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const CF_PROF_EJE = depthOf([CF_PLATO[0], CF_PLATO[1], 0], CF_P);

  let mes = ${INICIAL}, objetivo = mes, ultimo = -1, orden = "";
  let cuadro = 0, previo = 0, reloj = 0, espera = 0, visible = false, recorrido = !quieto.matches;

  function cfLugar(i) {
    const faltan = i - mes;
    let r = CF_PISTA;
    if (!CF_CABE[i]) {
      const t = cfLimitar((2.4 - faltan) / 1.4, 0, 1);
      r -= (CF_PISTA - CF_APARTE) * t * t * (3 - 2 * t);
    }
    const a = CF_ANG + faltan * CF_PASO;
    return [CF_PLATO[0] + r * Math.cos(a), CF_PLATO[1] + r * Math.sin(a)];
  }

  function cfDibujar() {
    const items = piezas.map((el, i) => {
      const [x, y] = cfLugar(i);
      el.setAttribute("transform", translateAlong(CF_P, [x, y, 0]));
      return { el, id: i, grupo: x - CF_R > CF_X1 || y - CF_R > CF_Y1 ? 2 : 0, prof: depthOf([x, y, 0], CF_P) };
    });
    items.push({ el: nodoBrazo, id: "b", grupo: 1, prof: 0 }, { el: nodoEje, id: "e", grupo: 2, prof: CF_PROF_EJE });
    items.sort((a, b) => a.grupo - b.grupo || a.prof - b.prof);
    const nuevo = items.map((it) => it.id).join();
    if (nuevo !== orden) {
      orden = nuevo;
      capa.append(...items.map((it) => it.el));
    }
    const t = radialTicks(CF_PLATO[0], CF_PLATO[1], CF_R_PLATO, CF_N + 4, 4, CF_Z0, [1.8, 3.4], CF_P, -mes * CF_PASO);
    menor.setAttribute("d", t.minor);
    mayor.setAttribute("d", t.major);

    const i = Math.round(mes);
    if (i === ultimo) return;
    ultimo = i;
    lectura.textContent = CF_TEXTOS[i];
    if (!recorrido) {
      escenario.setAttribute("aria-valuenow", String(i));
      escenario.setAttribute("aria-valuetext", CF_TEXTOS[i]);
    }
  }

  function cfPaso(ahora) {
    const dt = previo ? Math.min((ahora - previo) / 1000, 1 / 30) : 1 / 60;
    previo = ahora;
    if (recorrido) {
      // Un mes cada 1.1 s; se detiene más en las piezas que no caben y en la última
      reloj += dt;
      const pausa = !CF_CABE[objetivo] || objetivo === CF_N - 1 ? 3 : 1.1;
      if (reloj > pausa) {
        reloj = 0;
        objetivo = (objetivo + 1) % CF_N;
      }
    }
    if (quieto.matches) mes = objetivo;
    else {
      const avance = (objetivo - mes) * (1 - Math.exp(-dt / 0.24));
      mes += cfLimitar(avance, -24 * dt, 24 * dt);
    }
    if (Math.abs(objetivo - mes) < 0.004) mes = objetivo;
    cfDibujar();
    cuadro = visible && (recorrido || mes !== objetivo) ? requestAnimationFrame(cfPaso) : 0;
  }
  const arrancar = () => {
    if (cuadro || !visible) return;
    previo = 0;
    cuadro = requestAnimationFrame(cfPaso);
  };
  const moverA = (i) => {
    recorrido = false;
    ultimo = -1;
    objetivo = cfLimitar(i, 0, CF_N - 1);
    clearTimeout(espera);
    espera = setTimeout(() => {
      recorrido = !quieto.matches;
      reloj = 0;
      arrancar();
    }, 3600);
    arrancar();
  };

  new IntersectionObserver((entradas) => {
    visible = entradas[entradas.length - 1].isIntersecting;
    if (visible) arrancar();
  }, { rootMargin: "120px 0px" }).observe(escenario);

  // De lado a lado del dibujo, del primer al último mes
  const dePuntero = (evento) => {
    const caja = lienzo.getBoundingClientRect();
    return Math.round(cfLimitar(((evento.clientX - caja.left) / caja.width - 0.1) / 0.8, 0, 1) * (CF_N - 1));
  };
  escenario.addEventListener("pointermove", (evento) => moverA(dePuntero(evento)));
  escenario.addEventListener("pointerdown", (evento) => moverA(dePuntero(evento)));
  escenario.addEventListener("keydown", (evento) => {
    const i = Math.round(recorrido ? mes : objetivo);
    const fallo = (paso) => {
      for (let j = i + paso; j >= 0 && j < CF_N; j += paso) if (!CF_CABE[j]) return j;
      return i;
    };
    const destinos = {
      ArrowRight: () => i + 1, ArrowLeft: () => i - 1, ArrowUp: () => fallo(1), ArrowDown: () => fallo(-1),
      Home: () => 0, End: () => CF_N - 1,
    };
    if (!destinos[evento.key]) return;
    evento.preventDefault();
    moverA(destinos[evento.key]());
  });
  cfDibujar();
})();
`;

const fuera = N - VAN[N - 1];
guardar("DS-04", {
  titulo: "DS-04 · Calibre de errores del dólar",
  cuerpo: k.plateHtml({
    fig: "Fig DS-04",
    title: "Calibre pasa o no pasa",
    hint: "Cursor · flechas",
    readout: texto(INICIAL),
    keys: [
      { mark: "lit", label: `Mordaza: deja pasar errores de hasta S/ ${Q.toFixed(3)} por dólar` },
      { mark: "raised", label: `Pernos: ${PERNOS.length} errores pasados, de menor a mayor` },
      { mark: "edge", label: `Piezas del plato: el error de cada mes de prueba. Las ${fuera} que no caben pasan al carril interior` },
    ],
    caption: `El brazo descansa en el perno ${I_Q + 1} de ${PERNOS.length}, el que pide una garantía del 90%, y así fija la abertura q en S/ ${Q.toFixed(3)} por dólar. Cada mes llega una pieza tan alta como el error del pronóstico, que repite el tipo de cambio del mes anterior. Si cabe bajo el brazo, el margen alcanzó. Entre ${FECHAS[0]} y ${FECHAS[N - 1]} cupieron ${VAN[N - 1]} de ${N} meses (${(datos.cobertura * 100).toFixed(1)}%). La garantía no supone una campana: sale de contar errores pasados.`,
    body: `<div class="iso-stage" tabindex="0" role="slider" style="touch-action:pan-y" aria-label="Calibre de errores del tipo de cambio: izquierda y derecha recorren los meses, arriba y abajo saltan entre los que no caben" aria-valuemin="0" aria-valuemax="${N - 1}" aria-valuenow="${INICIAL}" aria-valuetext="${texto(INICIAL)}">${svg}</div>`,
  }),
  live,
});
