// Escena común de Visualize para el banco: dibuja series reales en un lienzo, con la marca Nebulosa.
// El modelo de cada lección devuelve sim.vista = { paneles: [panel, ...] }.
//
// panel = { id, titulo, unidad, peso?: 1, x: [min, max], y: [min, max], ejeX: [[posicion, "texto"], ...], ejeY?: [numeros], capas: [capa, ...] }
// capa  = { id, tipo, color?, ... }  según tipo:
//   linea      { y: [..], x?: [..], grosor?, trazo?: true }     null en y corta la línea
//   banda      { bajo: [..], alto: [..], x?: [..] }
//   barras     { y: [..], x?: [..], ancho?: 0.8, colores?: [..] }
//   puntos     { x: [..], y: [..], radio? }
//   tramo      { x0, x1 }            fondo vertical sombreado
//   vertical   { x, texto? }         línea de corte
//   horizontal { y, texto? }         umbral
// color = "morado" | "azul" | "cian" | "rosa" | "ambar" | "lavanda" | "suave"
// Los id de panel y de capa sirven para focus, reveal y callouts. `ancla: [x, y]` (en datos) mueve el punto del callout.

const TEMAS = {
  dark: { morado: "#9B7BFF", azul: "#4F8BFF", cian: "#35D0E8", rosa: "#FF7AC6", ambar: "#FFC46B", lavanda: "#C9B8FF", suave: "#A9A3D1", tinta: "#F1EEFF", regla: "#2A2560", panel: "#15123A" },
  light: { morado: "#6A3DF0", azul: "#2A58E0", cian: "#0A7F96", rosa: "#C22C86", ambar: "#96620A", lavanda: "#7A5FD0", suave: "#5F5890", tinta: "#1B1547", regla: "#D9D3F2", panel: "#FFFFFF" },
};

export function mount(lienzo, ctx = {}) {
  const c = lienzo.getContext("2d");
  let T = TEMAS[ctx.theme === "light" ? "light" : "dark"];
  let W = 1, H = 1, dpr = 1, vista = { paneles: [] }, foco = null, acentos = {}, visibles = null;
  const anclas = new Map(), vivo = new Map();   // vivo: valores dibujados, siguen suave al modelo
  const quieto = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const seguir = (clave, meta, k) => {
    const antes = vivo.get(clave);
    if (quieto || !antes || antes.length !== meta.length) { vivo.set(clave, meta.slice()); return vivo.get(clave); }
    for (let i = 0; i < meta.length; i++) antes[i] = meta[i] == null || antes[i] == null ? meta[i] : Math.abs(meta[i] - antes[i]) < 1e-9 ? meta[i] : antes[i] + (meta[i] - antes[i]) * k;
    return antes;
  };
  const num = (v) => (Math.abs(v) >= 1000 ? v.toLocaleString("es-PE", { maximumFractionDigits: 0 }) : String(+v.toFixed(Math.abs(v) < 1 ? 3 : 2)));
  const marcas = ([a, b]) => {
    const bruto = (b - a) / 4, p = 10 ** Math.floor(Math.log10(bruto || 1)), paso = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= bruto) || bruto;
    const r = []; for (let v = Math.ceil(a / paso) * paso; v <= b + 1e-9; v += paso) r.push(+v.toFixed(10)); return r;
  };

  function dibujar(dt) {
    const k = 1 - Math.exp(-dt / 0.16);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); anclas.clear();
    const chico = W < 700 || H < 520, izq = chico ? 46 : Math.max(84, W * 0.07), der = chico ? 16 : Math.max(84, W * 0.07);
    const arriba = chico ? Math.min(150, H * 0.26) : 138, abajo = chico ? Math.min(190, H * 0.34) : 236;
    const paneles = (vista.paneles || []).filter((p) => !visibles || visibles.has(p.id) || p.capas.some((q) => visibles.has(q.id)));
    const hueco = chico ? 40 : 58, pesos = paneles.reduce((s, p) => s + (p.peso || 1), 0) || 1;
    const alto = Math.max(60, H - arriba - abajo - hueco * (paneles.length - 1));
    let y0 = arriba;
    for (const p of paneles) {
      const h = (alto * (p.peso || 1)) / pesos, w = W - izq - der;
      const [xa, xb] = p.x, rango = seguir(p.id + "/y", p.y, k), [ya, yb] = rango, base = y0;
      const X = (v) => izq + ((v - xa) / (xb - xa || 1)) * w, Y = (v) => base + h - ((v - ya) / (yb - ya || 1)) * h;
      const luz = (id) => (!foco || foco.has(id) || foco.has(p.id) ? 1 : 0.22);
      anclas.set(p.id, [izq + w / 2, base]);
      c.globalAlpha = 1; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = T.tinta; c.font = `600 ${chico ? 11 : 13}px Inter, "Segoe UI", sans-serif`;
      c.fillText(p.titulo, izq, base - 12); const ancho = c.measureText(p.titulo).width;
      if (p.unidad) { c.fillStyle = T.suave; c.font = `400 ${chico ? 10 : 12}px Inter, "Segoe UI", sans-serif`; c.fillText(p.unidad, izq + ancho + 10, base - 12); }
      c.font = `400 ${chico ? 9 : 11}px "JetBrains Mono", Consolas, monospace`; c.lineWidth = 1; c.strokeStyle = T.regla; c.fillStyle = T.suave; c.textAlign = "right"; c.textBaseline = "middle";
      for (const v of p.ejeY || marcas(p.y)) { const y = Y(v); if (y < base - 1 || y > base + h + 1) continue; c.beginPath(); c.moveTo(izq, y); c.lineTo(izq + w, y); c.stroke(); c.fillText(num(v), izq - 8, y); }
      c.textAlign = "center"; c.textBaseline = "top"; let ultimo = -1e9;
      for (const [v, t] of p.ejeX || []) { const x = X(v); if (x - ultimo < c.measureText(t).width + 14) continue; c.fillText(t, x, base + h + 8); ultimo = x; }
      c.save(); c.beginPath(); c.rect(izq - 1, base - 6, w + 2, h + 8); c.clip();
      const textos = [];
      for (const q of p.capas) {
        if (visibles && !visibles.has(q.id) && !visibles.has(p.id)) continue;
        const color = T[acentos[q.id] && T[acentos[q.id]] ? acentos[q.id] : q.color || "morado"], a = luz(q.id), n = (q.y?.length ?? q.alto?.length) || 0, xs = (i) => X(q.x && Array.isArray(q.x) ? q.x[i] : i);
        c.fillStyle = color; c.strokeStyle = color; c.globalAlpha = a; c.lineJoin = "round";
        if (q.tipo === "linea") {
          const ys = seguir(p.id + q.id, q.y, k); c.lineWidth = q.grosor || 1.8; c.setLineDash(q.trazo ? [5, 5] : []); c.beginPath(); let abierta = false;
          for (let i = 0; i < n; i++) { if (ys[i] == null) { abierta = false; continue; } abierta ? c.lineTo(xs(i), Y(ys[i])) : c.moveTo(xs(i), Y(ys[i])); abierta = true; }
          c.stroke(); c.setLineDash([]); const m = Math.floor(n / 2); anclas.set(q.id, [xs(m), Y(ys[m] ?? ya)]);
        } else if (q.tipo === "banda") {
          const lo = seguir(p.id + q.id + "b", q.bajo, k), hi = seguir(p.id + q.id + "a", q.alto, k); c.globalAlpha = a * 0.24; c.beginPath(); let i0 = -1;
          const cierra = (i1) => { if (i0 < 0) return; for (let i = i1; i >= i0; i--) c.lineTo(xs(i), Y(lo[i])); c.closePath(); i0 = -1; };
          for (let i = 0; i < n; i++) { if (lo[i] == null || hi[i] == null) { cierra(i - 1); continue; } i0 < 0 ? (c.moveTo(xs(i), Y(hi[i])), (i0 = i)) : c.lineTo(xs(i), Y(hi[i])); } cierra(n - 1); c.fill();
          const m = Math.floor(n * 0.7); anclas.set(q.id, [xs(m), Y(hi[m] ?? ya)]);
        } else if (q.tipo === "barras") {
          const ys = seguir(p.id + q.id, q.y, k), b = Math.max(1, (w / (xb - xa || 1)) * (q.ancho || 0.8)), cero = Y(Math.min(Math.max(0, ya), yb)); let mejor = 0;
          for (let i = 0; i < n; i++) { if (ys[i] == null) continue; c.fillStyle = q.colores ? T[q.colores[i]] : color; const y = Y(ys[i]); c.fillRect(xs(i) - b / 2, Math.min(y, cero), b, Math.max(1, Math.abs(cero - y))); if (Math.abs(ys[i]) > Math.abs(ys[mejor] ?? 0)) mejor = i; }
          anclas.set(q.id, [xs(mejor), Y(ys[mejor] ?? 0)]);
        } else if (q.tipo === "puntos") {
          const ys = seguir(p.id + q.id, q.y, k), px = seguir(p.id + q.id + "x", q.x, k); for (let i = 0; i < n; i++) { if (ys[i] == null) continue; c.beginPath(); c.arc(X(px[i]), Y(ys[i]), q.radio || 3.5, 0, 7); c.fill(); }
          if (n) anclas.set(q.id, [X(px[n - 1]), Y(ys[n - 1] ?? ya)]);
        } else if (q.tipo === "tramo") { c.globalAlpha = a * 0.15; c.fillRect(X(q.x0), base, X(q.x1) - X(q.x0), h); anclas.set(q.id, [(X(q.x0) + X(q.x1)) / 2, base]); }
        else if (q.tipo === "vertical") { const x = X(seguir(p.id + q.id, [q.x], k)[0]); c.lineWidth = 2; c.beginPath(); c.moveTo(x, base); c.lineTo(x, base + h); c.stroke(); anclas.set(q.id, [x, base]); if (q.texto) textos.push([q.texto, x, base + 10, color, a]); }
        else if (q.tipo === "horizontal") { const y = Y(seguir(p.id + q.id, [q.y], k)[0]); c.lineWidth = 2; c.setLineDash([7, 5]); c.beginPath(); c.moveTo(izq, y); c.lineTo(izq + w, y); c.stroke(); c.setLineDash([]); anclas.set(q.id, [izq + w * 0.82, y]); if (q.texto) textos.push([q.texto, izq + w, y - 9, color, a, "right"]); }
        if (q.ancla) anclas.set(q.id, [X(q.ancla[0]), Y(q.ancla[1])]);
      }
      c.restore(); c.font = `600 ${chico ? 9 : 11}px Inter, "Segoe UI", sans-serif`; c.textBaseline = "middle"; let finX = -1e9, fila = 0;
      for (const [t, x, y, color, a, lado] of textos) {
        const m = c.measureText(t).width + 10; let tx = lado === "right" ? x - m : Math.min(x + 4, izq + w - m), ty = y;
        if (!lado) { fila = tx < finX ? (fila + 1) % 4 : 0; ty += fila * 18; finX = Math.max(finX, tx + m); }
        c.globalAlpha = a * 0.9; c.fillStyle = T.panel; c.fillRect(tx, ty - 8, m, 16); c.globalAlpha = a; c.fillStyle = color; c.textAlign = "left"; c.fillText(t, tx + 5, ty);
      }
      c.globalAlpha = 1; y0 += h + hueco;
    }
  }
  function medir() {
    W = Math.max(1, lienzo.clientWidth || innerWidth); H = Math.max(1, lienzo.clientHeight || innerHeight); dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const a = Math.round(W * dpr), b = Math.round(H * dpr); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; }
  }
  medir();
  const ids = () => (vista.paneles || []).flatMap((p) => [p.id, ...p.capas.map((q) => q.id)]);
  if (ctx.simModel) try { vista = ctx.simModel(ctx.params, ctx.variant, 0)?.vista || vista; } catch { /* el director registra el error */ }
  return {
    engineKind: "C", getRegisteredIds: ids, getCameraPresets: () => ["general"],
    setFocus(x, a) { foco = x && x.length ? new Set(x) : null; acentos = a || {}; },
    setReveal(x) { visibles = x && x.length ? new Set(x) : null; },
    setCamera() {}, resetCamera() {}, setTheme(t) { T = TEMAS[t === "light" ? "light" : "dark"]; }, resize: medir,
    getCalloutPos(id) { const p = anclas.get(id); return p ? { x: p[0], y: p[1], scale: 1, visible: true } : { x: -9999, y: -9999, scale: 1, visible: false }; },
    update(dt, sim = {}) { vista = sim.vista || vista; dibujar(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0.016); },
  };
}
globalThis.STUDIO_SCENE = { mount };
