export const datosDe = (ficha) => {
  const { datos } = ficha.celdas.find((c) => c.dataset === "ipc_lima");
  const marcas = new Set(["2011", "2016", "2021", "2026"]);
  const ventanas = [8, 15, 27, 50];
  return {
    serie: datos.serie,
    fechas: datos.fechas,
    ejeX: datos.fechas
      .map((f, i) => [i, f.slice(0, 4)])
      .filter(([i, a]) => datos.fechas[i].slice(5, 7) === "01" && marcas.has(a)),
    escalas: datos.escalas,
    fluctuaciones: datos.fluctuaciones,
    ejeEscala: ventanas.map((v) => [Math.log10(v), v + " m"]),
    intervalo: datos.intervalo_barajado,
    pendiente: datos.pendiente,
    hDefecto: +datos.pendiente.toFixed(2),
  };
};

const paso = (tab, title, narration, extra = {}) => ({
  tab, title, narration, focus: null, accents: {}, reveal: null,
  camera: { preset: "general", zoom: 1 }, sim: {}, callouts: [], tryOut: null, ...extra,
});

export default (datos) => {
  const h0 = datos ? datos.hDefecto : 0.86;
  return {
    sceneId: "qnt-06",
    title: "¿Los precios en Lima arrastran memoria?",
    about: "Exponente de Hurst con DFA · IPC Lima Metropolitana del BCRP",
    variants: [{ name: "ipc", label: "IPC Lima", defaults: { h: h0 } }],
    controls: [{ id: "h", label: "H supuesta", min: 0.3, max: 1.2, step: 0.01, unit: "" }],
    telemetry: [
      { id: "h", label: "H supuesta", formatSrc: "(s) => s.h.toFixed(2)" },
      { id: "error", label: "Error medio", formatSrc: "(s) => s.error.toFixed(3)" },
      { id: "veredicto", label: "Lectura", formatSrc: "(s) => s.veredicto" },
    ],
    steps: [
      paso(
        "Sorpresas",
        "Cada mes trae una sorpresa en precios",
        "Esta serie muestra el cambio mensual de precios en Lima desde 2010, ya sin efecto estacional. Si una subida de costos hoy anticipa otra mañana, conviene adelantar compras.",
        { focus: ["dato", "recta"] },
      ),
      paso(
        "Escalas",
        "Cómo crecen las sorpresas al juntar meses",
        "El método DFA agrupa la serie en ventanas de ocho a cincuenta meses y mide cuánto se desvía cada tramo. Si las sorpresas se acumulan más rápido que al azar, los puntos suben con más pendiente.",
        { focus: ["puntos", "recta"], callouts: [{ target: "puntos", label: "Desvío medido en cada ventana", place: "left" }] },
      ),
      paso(
        "El azar",
        "Cómo se vería una serie sin memoria",
        "Al barajar los mismos meses al azar, la pendiente H queda dentro de la banda gris, entre 0.35 y 0.66. Si pruebas H igual a 0.50, la recta entra en esa banda pero se aleja de los puntos reales.",
        { sim: { h: 0.5 }, focus: ["azar", "recta", "puntos"], callouts: [{ target: "azar", label: "Banda del azar", place: "bottom" }] },
      ),
      paso(
        "Memoria",
        "El IPC real supera la banda del azar",
        "La recta que mejor sigue los datos reales tiene H igual a 0.86, con error medio de 0.028. Como supera 0.66, muestra memoria: los saltos de precios tienden a sostenerse.",
        { sim: { h: h0 }, focus: ["escala"] },
      ),
      paso(
        "Ahora tú",
        "Lleva la recta a la zona sin memoria",
        "Baja la H supuesta hasta entrar en la banda del azar y observa cómo crece el error frente a los datos reales.",
        {
          sim: { h: h0 },
          tryOut: {
            prompt: "Baja H supuesta hasta que la lectura cambie a azar, entre 0.35 y 0.66.",
            checkSrc: "(sim) => sim.h >= 0.348 && sim.h <= 0.6623",
            successText: "Con H entre 0.35 y 0.66 la lectura es azar, pero la recta deja de seguir los precios reales.",
          },
        },
      ),
    ],
  };
};
