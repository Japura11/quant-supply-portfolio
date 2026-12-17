import { k, celda, guardar } from "../../kit/anatomy.mjs";

// DS-08 · Almacén en miniatura: una tolva llena dos bodegas (regla s,S y regla aprendida) y una balanza pesa sus costos.
const { datos, metricas } = celda("DS-08", "importaciones_fob");
const FECHAS = datos.fechas_prueba.map((f) => f.slice(0, 7));
const N = FECHAS.length;

// Existencias tras el pedido, despejadas del costo del mes: costo = 4 por pedir + 5 por unidad faltante.
// El primer mes ninguna regla pide (arranca con 10). Los costos salen de banco/metodos/ds_08.py y del aviso de la corrida.
const PEDIR = 4, FALTA = 5;
const tener = (acum) => datos.demanda_norm.map((d, i) => {
  const costo = acum[i] - (i ? acum[i - 1] : 0);
  return Math.round(10 * (d - (costo - (i ? PEDIR : 0)) / FALTA)) / 10;
});
const REGLA = tener(datos.costo_acum_ss);
const APRENDIDA = tener(datos.costo_acum_rl);
if (REGLA.slice(1).some((x) => x !== datos.S_opt)) throw new Error("DS-08: las existencias despejadas no coinciden con S");

const W = 640;
const H = 420;

// Geometría compartida por el dibujo inicial y la página viva (se pega tal cual en el script).
function poliedro(K, P, V, caras) {
  const rad = Math.PI / 180;
  const a = P.azimuth * rad, e = P.elevation * rad;
  const ojo = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
  const c = [0, 1, 2].map((i) => V.reduce((s, p) => s + p[i], 0) / V.length);
  const px = V.map((p) => K.iso(p, P));
  const tonos = ["", "", "", ""];
  const lados = new Map();
  let techo = "";
  for (const cara of caras) {
    const [A, B, C] = [V[cara[0]], V[cara[1]], V[cara[2]]];
    const u = [0, 1, 2].map((i) => B[i] - A[i]), w = [0, 1, 2].map((i) => C[i] - A[i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const largo = Math.hypot(...n) || 1;
    const fuera = n.reduce((s, v, i) => s + v * (A[i] - c[i]), 0) < 0 ? -1 : 1;
    n = n.map((v) => (v * fuera) / largo);
    const ve = n.reduce((s, v, i) => s + v * ojo[i], 0) > 1e-6;
    if (ve) {
      const d = K.pathOf(cara.map((i) => px[i]), true);
      if (n[2] > 0.5) techo += d;
      else {
        const luz = (-Math.sin(a) * n[0] + Math.cos(a) * n[1] + 1) / 2;
        tonos[Math.min(3, Math.max(0, Math.floor(luz * 4)))] += d;
      }
    }
    cara.forEach((i, j) => {
      const s = cara[(j + 1) % cara.length];
      const id = Math.min(i, s) + "-" + Math.max(i, s);
      lados.set(id, (lados.get(id) || 0) + (ve ? 1 : 0));
    });
  }
  let borde = "", pliegue = "";
  for (const [id, n] of lados) {
    const [i, j] = id.split("-").map(Number);
    if (n === 1) borde += K.pathOf([px[i], px[j]]);
    if (n === 2) pliegue += K.pathOf([px[i], px[j]]);
  }
  const orden = [...px].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const media = (lista) => {
    const r = [];
    for (const p of lista) {
      while (r.length > 1) {
        const [m, l] = [r[r.length - 2], r[r.length - 1]];
        if ((l[0] - m[0]) * (p[1] - m[1]) - (l[1] - m[1]) * (p[0] - m[0]) > 0) break;
        r.pop();
      }
      r.push(p);
    }
    return r.slice(0, -1);
  };
  const casco = [...media(orden), ...media([...orden].reverse())];
  return { fill: K.pathOf(casco, true), outline: borde, crease: pliegue, top: techo, shades: tonos };
}

// Prisma con perfil en el plano x-z y espesor en y.
function prismaY(K, P, perfil, y0, y1) {
  const n = perfil.length;
  const V = [...perfil.map(([x, z]) => [x, y0, z]), ...perfil.map(([x, z]) => [x, y1, z])];
  const idx = perfil.map((_, i) => i);
  return poliedro(K, P, V, [idx, idx.map((i) => i + n), ...idx.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n])]);
}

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

const B = { x: -122, y: -50, w: 246, d: 104, r: 8 };
const P = k.fitProjection([...k.boxCorners(B, -17, 0), [-60, -20, 128], [-60, -40, 120]], W, H, { pad: 34, azimuth: 52, elevation: 30 });
const C = {
  n: N, ini: N - 1, salto: 12, pausa: 2.8, tau: 0.16,
  paradas: [0, 5, 15, 26, 38, 41, 50, N - 1],
  fechas: FECHAS, dem: datos.demanda_norm, regla: REGLA, apr: APRENDIDA,
  costoR: datos.costo_acum_ss, costoA: datos.costo_acum_rl,
  piso: 6, uni: 3, bodegas: [-94, -54], fondo: -28,
  eje: [56, -10, 76], brazo: 40, giro: 14 / 150,
  disco: [92, 34],
};
C.fx = [-100, 100].map((x) => k.iso([x, 10, 0], P)[0] / W);

function texto(C, i) {
  const a = C.costoR[i] - C.costoA[i];
  return C.fechas[i] + " · demanda " + C.dem[i].toFixed(1) + " · hay " + C.regla[i] + " y " + C.apr[i] + " · ahorro " + a.toFixed(0).replace("-", "−");
}
// Estado: existencias de ambas bodegas, demanda, dos costos, compuerta, mes. Primero se vacía, luego llega el pedido.
function meta(C, i, t) {
  const vacia = t < 0.6;
  return [vacia ? 0 : C.regla[i], vacia ? 0 : C.apr[i], C.dem[i], C.costoR[i] / 100, C.costoA[i] / 100, t > 0.5 && t < 1.3 && i > 0 ? 1 : 0, i % 12];
}

function escena(K, P, C, v) {
  const { S, L, D, losa, cil, perilla } = mano(K, P);
  const capas = {};
  // Existencias: una junta por cada 2 unidades
  C.bodegas.forEach((x, j) => {
    const h = Math.max(0.3, v[j] * C.uni);
    const plan = { x, y: C.fondo, w: 32, d: 31, r: 1 };
    let juntas = "";
    for (let u = 2; u * C.uni < h - 0.8; u += 2) juntas += K.sideSeam(plan, C.piso + u * C.uni, P, 4);
    capas["bodega" + j] = S(K.slabOf(plan, C.piso, h, P, 4, 0.3), "mid", { inner: L(juntas) })
      + L(K.planOutline(K.insetPlan(plan, 3), C.piso + h, P, 4), "faint")
      + L(K.lineOnTop([x + 16, C.fondo], [x + 16, C.fondo + 31], C.piso + h, P));
  });
  const zd = C.piso + v[2] * C.uni;
  capas.demanda = [
    losa(-101, 9.5, 88, 3.4, zd - 1.4, 2.8, "hi", 0.6),
    losa(-101, 8, 7, 7, zd - 3, 6, "mid", 1) + D([[-97.5, 15, zd]], 0.5, "hi"),
    losa(-20, 8, 7, 7, zd - 3, 6, "mid", 1) + D([[-16.5, 15, zd]], 0.5, "hi"),
  ].join("");
  const ab = v[5] * 9;
  capas.compuerta = losa(-67, -24, 14, 22 + ab, 86, 2.4, "hi", 0.6) + losa(-64, -2 + ab, 8, 2.6, 85, 4.6, "hi", 0.8);

  // Balanza: el brazo gira según la diferencia de costo acumulado; baja el lado más caro
  const [ex, ey, ez] = C.eje;
  const g = ((v[3] - v[4]) * 100 * C.giro * Math.PI) / 180;
  const en = (a, b) => [ex + a * Math.cos(g) - b * Math.sin(g), ez + a * Math.sin(g) + b * Math.cos(g)];
  const plato = (lado, costo) => {
    const [x, z] = en(lado * C.brazo, 0);
    const zp = z - 48, h = costo * 1.9;
    let aros = "";
    for (let c = 2; c < costo; c += 2) aros += K.sideArc(x, ey, 8, zp + 3 + c * 1.9, P, 20);
    return [
      cil(x, ey, 15, zp, 3, "mid"),
      L(K.ring(x, ey, 12.6, zp + 3, P, 48), "faint"),
      S(K.cylinder(x, ey, 1.1, zp + 3, 34, P, 14), "mid", { crease: "none" }),
      S(K.cylinder(x, ey, 8, zp + 3, Math.max(0.3, h), P, 36), "mid", { inner: L(aros) }),
      S(K.cylinder(x, ey, 1.1, zp + 3 + h, Math.max(0.1, 43 - h), P, 14), "mid", { crease: "none" }),
      cil(x, ey, 2.4, zp + 3 + h, 1.6, "mid"),
    ].join("");
  };
  capas.platoR = plato(-1, v[3]);
  capas.platoA = plato(1, v[4]);
  const r = C.brazo + 3;
  capas.brazo = [
    S(prismaY(K, P, [en(-r, -2), en(0, -4.4), en(r, -2), en(r, 2), en(0, 4.4), en(-r, 2)], ey - 3, ey + 3), "hi", { lit: true, crease: "lo" }),
    D([[...en(-C.brazo, 0)], [...en(0, 0)], [...en(C.brazo, 0)]].map(([x, z]) => [x, ey + 3, z]), 0.8, "hi"),
  ].join("");
  const fin = en(0, -38);
  const ini = en(0, -5.4);
  capas.fiel = L(K.segment([ini[0], ey + 4.4, ini[1]], [fin[0], ey + 4.4, fin[1]], P), "hi", { free: true });

  const [mx, my] = C.disco;
  const a = (v[6] / 12) * Math.PI * 2;
  capas.mes = perilla(mx, my, 6, 5, 4) + L(K.lineOnTop([mx, my], [mx + Math.sin(a) * 6, my - Math.cos(a) * 6], 9, P), "hi");
  return capas;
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

const zU = (u) => C.piso + u * C.uni;
const PARED = 80;

const nave = [
  losa(-106, -38, 98, 48, 0, 3, "lo", 2.5),
  losa(-104, -36, 94, 44, 3, 3, "mid", 2),
  losa(-100, -33, 86, 4, 6, PARED - 6, "mid", 0.4, { inner: L([30, 54].map((z) => k.sideSeam({ x: -100, y: -33, w: 86, d: 4, r: 0.4 }, z, P, 4)).join(""), "faint") }),
  losa(-100, -29, 4, 31, 6, PARED - 6, "mid", 0.4),
].join("");
const muro = losa(-61, -29, 5, 32, 6, 22, "mid", 0.4) + D([[-58.5, -25, 28], [-58.5, -1, 28]]);
const pilares = [-98, -17].map((x) => cil(x, 11.2, 2.6, 0, 2.4) + cil(x, 11.2, 1.5, 2.4, PARED - 2.4, "mid", { crease: "none" }) + cil(x, 11.2, 2.6, PARED, 2.4, "hi")).join("");

// Mástil con la escala de unidades y los dos topes de la regla: s (pedir) y S (llenar hasta aquí)
const escala = (grande) => Array.from({ length: 23 }, (_, i) => i).filter((i) => (i % 5 === 0) === grande)
  .map((i) => k.segment([-105, 8, zU(i)], [-105 - (grande ? 4.2 : 2.6), 8, zU(i)], P)).join("");
const topeDe = (u, letra) => losa(-112, 8, 18, 3, zU(u) - 2.6, 5.2, "hi", 0.8)
  + k.faceTextSvg(k.sideMatrix([-105.5, 11], zU(u) - 1.6, P, "left"), letra, { size: 4.6, tone: "hi", anchor: "middle" })
  + D([[-96, 11, zU(u)]], 0.5, "hi");
const mastil = [
  losa(-117, -2, 15, 13, 0, 3, "lo", 1.5),
  S(k.slabOf({ x: -113, y: 3, w: 8, d: 5, r: 0 }, 3, 72, P, 1), "mid", { crease: "lo", inner: L(k.segment([-105, 8, 3], [-105, 8, 75], P)) + L(escala(false)) + L(escala(true), "mid") }),
  topeDe(datos.s_opt, "s"), topeDe(datos.S_opt, "S"),
].join("");

const techo = losa(-102, -35, 90, 36, PARED, 4, "mid", 1.5, { inner: L(k.sideSeam({ x: -102, y: -35, w: 90, d: 36, r: 1.5 }, PARED + 2, P, 4), "faint") })
  + D([[-98, -31, 84], [-16, -31, 84], [-98, -3, 84], [-16, -3, 84]], 0.5);
const guias = losa(-71, -24, 4, 19, 84, 5) + losa(-53, -24, 4, 19, 84, 5);
const cuadro = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
const CARAS = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
const tolva = [
  losa(-70, -25, 20, 20, 89, 4, "mid", 1),
  S(poliedro(k, P, [...cuadro(-67, -53, -22, -8, 93), ...cuadro(-82, -38, -36, 6, 112)], CARAS), "mid", { crease: "lo" }),
  losa(-84, -38, 48, 46, 112, 5, "mid", 1.5),
  D([[-81, -35, 117], [-39, -35, 117], [-81, 5, 117], [-39, 5, 117]], 0.5),
  L(k.planOutline({ x: -79, y: -33, w: 38, d: 36, r: 1 }, 117, P, 3)),
  S(poliedro(k, P, [...cuadro(-78, -42, -32, 2, 117), ...cuadro(-64, -56, -19, -11, 123)], CARAS), "mid", { crease: "faint" }),
].join("");

const [ex, ey, ez] = C.eje;
const pie = [
  losa(ex - 20, ey - 16, 40, 34, 0, 5, "lo", 3),
  losa(ex - 15, ey - 11, 30, 24, 5, 4, "mid", 2.5),
  D([[-17, -13], [17, -13], [-17, 15], [17, 15]].map(([a, b]) => [ex + a, ey + b, 5]), 0.5),
  losa(ex - 4, ey - 3.5, 8, 7, 9, ez - 13.4, "mid", 1, { inner: L([22, 60].map((z) => k.sideSeam({ x: ex - 4, y: ey - 3.5, w: 8, d: 7, r: 1 }, z, P, 4)).join(""), "faint") }),
].join("");
// Escala del fiel, atornillada a la columna
const arco = Array.from({ length: 9 }, (_, i) => i - 4).map((i) => k.segment([ex + i * 2.4, ey + 4.3, 37], [ex + i * 2.4, ey + 4.3, i % 4 === 0 ? 32.4 : 34.4], P)).join("");
const placaFiel = losa(ex - 12, ey + 3.5, 24, 0.8, 28, 9, "mid", 0, { crease: "lo", inner: L(arco, "mid") });

const [mx, my] = C.disco;
const calendario = [
  cil(mx, my, 14, 0, 3, "lo"),
  cil(mx, my, 12.4, 3, 2, "mid"),
  L(k.radialTicks(mx, my, 12.4, 12, 3, 5, [2.2, 3.6], P).minor), L(k.radialTicks(mx, my, 12.4, 12, 3, 5, [2.2, 3.6], P).major, "mid"),
].join("");

// Andén: tarima con cajas listas para despacho
const caja = (x, y, z, w = 11, d = 10, h = 8) => losa(x, y, w, d, z, h, "mid", 0.5, { inner: L(k.sideSeam({ x, y, w, d, r: 0.5 }, z + h * 0.6, P, 4), "faint") }) + L(k.lineOnTop([x + w / 2, y], [x + w / 2, y + d], z + h, P));
const tarima = (x, n) => [
  ...[0, 11, 22].map((d) => losa(x, 26 + d * 0.77, 30, 3, 0, 2, "lo", 0.3)),
  losa(x - 1, 25, 32, 22, 2, 1.6, "mid", 0.4),
  caja(x + 2, 26, 3.6), caja(x + 16, 26, 3.6), caja(x + 2, 36.4, 3.6), n > 3 ? caja(x + 16, 36.4, 3.6) : "", n > 4 ? caja(x + 4, 30, 11.6) : "",
].join("");

const m = metricas;
const svg = k.figureSvg({
  width: W, height: H,
  label: `Almacén en miniatura con una tolva, dos bodegas y una balanza. La regla fija pide al bajar de ${datos.s_opt} y llena hasta ${datos.S_opt}; la otra bodega sigue una regla aprendida. La balanza se inclina hacia la regla fija porque acumula más costo.`,
  body: [base(B), nave, capa("bodega0"), muro, capa("bodega1"), techo, guias, capa("compuerta"), tolva, mastil, pilares, capa("demanda"), tarima(-96, 4), tarima(-52, 5), pie, placaFiel, capa("platoR"), capa("platoA"), capa("brazo"), capa("fiel"), calendario, capa("mes"), placa(24, 34, 40, 12)],
});

guardar("DS-08", {
  titulo: "DS-08 · Almacén con balanza de costos",
  cuerpo: k.plateHtml({
    fig: "Fig DS-08",
    title: "Almacén con balanza",
    hint: "Cursor · flechas",
    readout: texto(C, C.ini),
    keys: [
      { mark: "lit", label: "Brazo de la balanza: baja el lado que más cuesta" },
      { mark: "raised", label: `Bodega izquierda: regla fija, pide en s = ${datos.s_opt} y llena hasta S = ${datos.S_opt}` },
      { mark: "flat", label: "Bodega derecha: regla aprendida por prueba y error" },
      { mark: "edge", label: "Travesaño: demanda del mes" },
    ],
    caption: `Cada mes la tolva repone las dos bodegas y el travesaño marca la demanda: el espacio vacío debajo de él es lo que faltó. La balanza pesa el costo acumulado de cada regla (guardar, quedarse corto y pedir). Con las importaciones FOB como demanda, en unidades donde 10 es el promedio de los meses de aprendizaje, de ${FECHAS[0]} a ${FECHAS[N - 1]} (${N} meses): la regla aprendida cuesta ${m["Costo medio RL (prueba)"].toFixed(2)} por mes contra ${m["Costo medio (s,S) (prueba)"].toFixed(2)}, un ${m["Ahorro vs (s,S) (%)"]} % menos. Ojo: la demanda creció y ambas bodegas terminan vacías todos los meses; la aprendida atiende ${m["Nivel de servicio RL (%)"]} % y la fija ${m["Nivel de servicio (s,S) (%)"]} %.`,
    body: marco(svg, "Almacén con balanza: las flechas recorren los meses de prueba"),
  }),
  live: vivo(poliedro, prismaY, mano, meta, texto, escena),
});
