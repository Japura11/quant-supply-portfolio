// VaR y ES con cola GPD, como metodos/qnt_07.py: VaR = u + (sigma/xi)·((p_u/alfa)^xi - 1); ES = (VaR + sigma - xi·u)/(1 - xi). Puro.
function simModel(params, variant) {
  const { u, xi, sigma, pu, mu, sd } = DATOS;
  const N = params && Number.isFinite(+params.N) ? +params.N : 100;
  const var_ = (n) => u + (sigma / xi) * (Math.pow(pu * n, xi) - 1);
  const es_ = (n) => (var_(n) + sigma - xi * u) / (1 - xi);
  const norm_ = (n) => mu + sd * qnorm(1 - 1 / n);
  function qnorm(p) {   // inversa de la normal (Acklam)
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - 0.02425) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const v = var_(N), e = es_(N), vn = norm_(N);
  const ns = DATOS.Ns;
  const r = DATOS.retornos, n = r.length;
  return {
    N, var: +v.toFixed(4), es: +e.toFixed(4), normal: +vn.toFixed(4), mas: +(e - v).toFixed(4), umbral: u,
    vista: { paneles: [
      { id: "serie", titulo: "Retorno diario de la bolsa de Lima", unidad: "% diario · 250 días de muestra, de 2024 a 2026", peso: 1.3, x: [0, n - 1], y: DATOS.rango, ejeY: [-6, -4, -2, 0, 2, 4], ejeX: DATOS.ejeX, capas: [
        { id: "dato", tipo: "linea", y: r, color: "suave", grosor: 1.2, ancla: [DATOS.peor, r[DATOS.peor]] },
        { id: "lineaVar", tipo: "horizontal", y: -v, color: "rosa", texto: "peor 1 de cada " + N + ": -" + v.toFixed(2) + "%" },
        { id: "lineaEs", tipo: "horizontal", y: -e, color: "ambar", texto: "promedio más allá: -" + e.toFixed(2) + "%" },
      ] },
      { id: "curva", titulo: "Pérdida que se supera 1 día de cada N", unidad: "% diario · rosa: peor día (VaR) · ámbar: promedio más allá (ES) · cian: si fuera campana normal", peso: 1, x: [ns[0], ns[ns.length - 1]], y: DATOS.rangoCurva, ejeY: DATOS.ejeCurva, ejeX: ns.map((k) => [k, "1 de " + k]), capas: [
        { id: "cVar", tipo: "linea", x: ns, y: ns.map(var_), color: "rosa", grosor: 2.4 },
        { id: "cEs", tipo: "linea", x: ns, y: ns.map(es_), color: "ambar", grosor: 2.4 },
        { id: "cNorm", tipo: "linea", x: ns, y: ns.map(norm_), color: "cian", grosor: 1.8, trazo: true },
        { id: "aqui", tipo: "vertical", x: N, color: "lavanda" },
        { id: "pVar", tipo: "puntos", x: [N], y: [v], color: "rosa", radio: 6 },
        { id: "pEs", tipo: "puntos", x: [N], y: [e], color: "ambar", radio: 6 },
      ] },
    ] },
  };
}
