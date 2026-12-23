// Prueba de un ciclo contra ruido rojo (metodos/phy_01.py), con el espectro guardado y la serie real. Puro: mismos ajustes, mismo resultado.
function simModel(params, variant) {
  const { z, per, pot, umb, n } = DATOS, m = per.length, jmax = n / per[0] > 0 ? Math.round(n / per[0]) : 39;
  const j = Math.min(jmax, Math.max(jmax - m + 1, Math.round(params && Number.isFinite(+params.ciclos) ? +params.ciclos : jmax))), i = jmax - j;
  const c = -2 * Math.log(1 - 0.95 ** (1 / m));
  const q = (pot[i] * c) / umb[i], pp = Math.exp(-q / 2), p = 1 - (1 - pp) ** m;
  const f = j / n; let re = 0, im = 0;
  for (let s = 0; s < n; s++) { re += z[s] * Math.cos(2 * Math.PI * f * s); im -= z[s] * Math.sin(2 * Math.PI * f * s); }
  const onda = z.map((_, t) => (2 / n) * (re * Math.cos(2 * Math.PI * f * t) - im * Math.sin(2 * Math.PI * f * t)));
  const razon = pot.map((v, k) => (100 * v) / umb[k]);
  return {
    ciclos: j, periodo: +per[i].toFixed(2), explica: +((100 * pot[i]) / (n - 1)).toFixed(1), umbral: +razon[i].toFixed(1), pValor: +p.toFixed(4), resuena: razon[i] > 100 ? 1 : 0,
    vista: { paneles: [
      { id: "serie", titulo: "PBI trimestral del Perú sin tendencia", unidad: "desviaciones estándar · gris: PBI · celeste: ciclo que se prueba", peso: 1.7, x: [0, n - 1], y: [-5, 2], ejeY: [-4, -2, 0, 2], ejeX: DATOS.ejeX, capas: [
        { id: "dato", tipo: "linea", y: z, color: "suave", grosor: 1.6 },
        { id: "onda", tipo: "linea", y: onda, color: "cian", grosor: 3, ancla: [12, onda[12]] },
      ] },
      { id: "espectro", titulo: "Cuánto resuena cada ciclo", unidad: "% del umbral del ruido rojo · 100% es el límite · eje: trimestres que dura el ciclo", peso: 1.2, x: [1, 27.5], y: [0, 125], ejeY: [0, 50, 100], ejeX: [2, 4, 8, 13, 26].map((v) => [v, String(v)]), capas: [
        { id: "limite", tipo: "horizontal", y: 100, color: "suave", texto: "límite del ruido: 100%" },
        { id: "ciclos", tipo: "puntos", x: per, y: razon, color: "azul", radio: 4 },
        { id: "aqui", tipo: "puntos", x: [per[i]], y: [razon[i]], color: "rosa", radio: 8 },
      ] },
    ] },
  };
}
