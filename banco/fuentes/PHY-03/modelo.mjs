// Reversión a la media de la tasa interbancaria (metodos/phy_03.py), con la serie real y la curva de decaimiento guardada. Puro y determinista.
// Los controles eligen el mes en la curva guardada y simulan un desvío inicial de 0.5 a 4 pp sin volver a estimar el AR(4).
function simModel(params, variant) {
  const serie = DATOS.serie, n = serie.length, eq = DATOS.equilibrio;
  const dec = DATOS.decaimiento, hor = DATOS.horizonte;
  const mRaw = params && params.meses != null && Number.isFinite(+params.meses) ? Math.round(+params.meses) : 0;
  const meses = Math.max(0, Math.min(110, mRaw));
  const dRaw = params && params.desvio != null && Number.isFinite(+params.desvio) ? +params.desvio : 2;
  const desvio = Math.max(0.5, Math.min(4, dRaw));
  const queda = +dec[meses].toFixed(2);
  const tasaEsperada = +(eq + (desvio * queda) / 100).toFixed(2);
  const vidaMedia = +DATOS.vidaMedia.toFixed(1);
  return {
    meses, desvio, queda, tasaEsperada, vidaMedia, equilibrio: +eq.toFixed(2),
    vista: { paneles: [
      {
        id: "serie", titulo: "Tasa interbancaria del Perú",
        unidad: "% efectivo anual · azul: tasa real · cian: centro (4.09%) · rosa: esperada",
        peso: 1.5, x: [0, n - 1], y: [0, 13], ejeY: [0, 4, 8, 12], ejeX: DATOS.ejeX,
        capas: [
          { id: "dato", tipo: "linea", y: serie, color: "azul", grosor: 1.8 },
          { id: "centro", tipo: "horizontal", y: eq, color: "cian", ancla: [45, eq] },
          { id: "esperada", tipo: "horizontal", y: tasaEsperada, color: "rosa", ancla: [145, tasaEsperada] },
        ],
      },
      {
        id: "resorte", titulo: "Cuánto queda del desvío en el tiempo",
        unidad: "% del desvío inicial · eje: meses tras el desvío",
        peso: 1.3, x: [-2, hor[hor.length - 1]], y: [-15, 225], ejeY: [0, 50, 100, 150, 200],
        ejeX: [0, 20, 40, 60, 80, 100].map((v) => [v, String(v)]),
        capas: [
          { id: "mitad", tipo: "horizontal", y: 50, color: "ambar", texto: "Mitad: 50%", ancla: [65, 50] },
          { id: "curva", tipo: "linea", x: hor, y: dec, color: "azul", grosor: 2.4, ancla: [7, dec[7]] },
          { id: "aqui", tipo: "puntos", x: [meses], y: [queda], color: "rosa", radio: 8 },
        ],
      },
    ] },
  };
}
