// Construye la explicación Visualize de un método: node banco/kit/visualize.mjs DS-02
// Lee banco/fuentes/<ID>/{modelo.mjs, leccion.mjs, evidence.json} y banco/resultados/<ID>.json; escribe banco/reportes/<ID>/visualize.html
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = process.env.VISUALIZE_SKILL || join(homedir(), ".claude", "skills", "visualize");
const { studioPage } = await import(pathToFileURL(join(SKILL, "src/studio/director.mjs")).href);
const { buildSync } = createRequire(join(SKILL, "package.json"))("esbuild");
const BANCO = join(dirname(fileURLToPath(import.meta.url)), ".."), id = process.argv[2];
const fuente = join(BANCO, "fuentes", id), salida = join(BANCO, "reportes", id);
const ficha = JSON.parse(readFileSync(join(BANCO, "resultados", `${id}.json`), "utf8"));

const { default: crear, datosDe } = await import(pathToFileURL(join(fuente, "leccion.mjs")).href);
const datos = datosDe(ficha);                       // solo los números de la corrida que usa la lección
const modelo = readFileSync(join(fuente, "modelo.mjs"), "utf8");
// El modelo lee la constante global DATOS; va detrás de simModel para cumplir el formato de Visualize.
const modelSrc = `${modelo}\nvar DATOS = ${JSON.stringify(datos)};`;
const engineBundle = buildSync({ entryPoints: [join(BANCO, "kit", "escena.mjs")], bundle: true, write: false, format: "iife", platform: "browser", target: ["es2022"], minify: true }).outputFiles[0].text;

const leccion = crear(datos, ficha), evidence = JSON.parse(readFileSync(join(fuente, "evidence.json"), "utf8"));
leccion.steps.forEach((s, i) => { s.step = i; });
// Cada texto de un paso queda respaldado por las afirmaciones que declaran ese paso.
evidence.coverage = leccion.steps.map((s, i) => {
  const ids = evidence.claims.filter((c) => c.steps.includes(i)).map((c) => c.id), campos = { title: ids, narration: ids };
  s.callouts.forEach((_, j) => { campos[`callout.${j}`] = ids; });
  if (s.tryOut) { const reto = evidence.claims.filter((c) => c.steps.includes(i) && c.when === "success").map((c) => c.id); campos.prompt = reto; campos.success = reto; }
  return campos;
});
let html = studioPage({ mode: "interactive", engine: "C", hint: "", themeDefault: "dark", voice: null, ...leccion, evidence, modelSrc, engineBundle });

const NEBULOSA = `<style>
html[data-theme],body[data-theme]{--sans:Inter,"Segoe UI",system-ui,sans-serif;--mono:"JetBrains Mono",Consolas,monospace}
html[data-theme="dark"],body[data-theme="dark"]{--canvas:#0A0820;--canvas-bg:radial-gradient(ellipse 80% 70% at 78% 0%,#24175f 0%,#0A0820 62%);--ink:#F1EEFF;--ink-2:#A9A3D1;--ink-3:#8C85B8;--hair:#2A2560;--hair-strong:#463d92;--glass:rgba(21,18,58,.82);--glass-strong:rgba(21,18,58,.95);--glass-hover:rgba(201,184,255,.1);--pill-active:#7C4DFF;--pill-active-ink:#fff;--accent:#C9B8FF;--verified:#35D0E8;--verified-bg:rgba(53,208,232,.12);--verified-hair:rgba(53,208,232,.4);--leader-stroke:rgba(201,184,255,.55);--leader-halo:rgba(10,8,32,.9)}
html[data-theme="light"],body[data-theme="light"]{--canvas:#F6F3FF;--canvas-bg:#F6F3FF;--ink:#1B1547;--ink-2:#5F5890;--ink-3:#736CA3;--pill-active:#6A3DF0;--pill-active-ink:#fff;--accent:#6A3DF0}
#sd-sound-btn{display:none!important}
@media(min-width:1100px){#sd-challenge{top:auto!important;bottom:28px!important;left:28px!important;width:min(330px,23vw)!important}}
</style>`;
html = html.replace("</head>", `${NEBULOSA}</head>`).replace(/<html lang="en"/, '<html lang="es"');
const TEXTOS = [[">Evidence<", ">Fuentes<"], ['uncertain ? "Evidence · uncertainty" : "Evidence"', 'uncertain ? "Fuentes · dudas" : "Fuentes"'], ["Use the presets or Tune sliders below — verified live.", "Mueve el control de Ajustar: se comprueba al instante."], ["✓ Verified", "✓ Logrado"], ["Verified with the live simulation.", "Comprobado con el modelo."], ['"Applies to "', '"Vale para "'], ['"Step " + (step + 1) + " · " + variant + " · Values at opening"', '"Paso " + (step + 1) + " · valores al abrir"'], ['[c.kind, c.when === "success" ? "challenge goal" : c.when, c.variant]', '[{ derived: "calculado", sourced: "con fuente", simulated: "simulado", observed: "observado", illustrative: "ilustrativo", estimated: "estimado" }[c.kind] ?? c.kind, c.when === "success" ? "meta del reto" : ""]'], ['" · current "', '" · ahora "'], ['" · target "', '" · meta "'], ['"Reference cases ("', '"Casos de control ("'], ['" · should pass"', '" · debe pasar"'], ['" · should fail"', '" · debe fallar"'], ['"Model limits"', '"Límites"'], ['"Source due for recheck since "', '"Fuente por revisar desde "'], [">Tune<", ">Ajustar<"], [">Studio<", ">Guiado<"], [">Interactive<", ">Interactivo<"], [">Play<", ">Ver<"], [">Sound<", ">Sonido<"], [">Close<", ">Cerrar<"], [">Now you try<", ">Ahora tú<"], [">Challenge<", ">Reto<"],
  ['"Continue →"', '"Seguir →"'], ['"Finish ✓"', '"Fin ✓"'], ['"Evidence · uncertainty"', '"Fuentes · dudas"'], ['"Light"', '"Claro"'], ['"Dark"', '"Oscuro"'], ['"Pause"', '"Pausa"'], ['"Play"', '"Ver"'], ['"Muted"', '"Sin sonido"'], ['"Sound"', '"Sonido"'],
  ['title="Reset view"', 'title="Volver al inicio"'], ['title="Follow the guided steps"', 'title="Seguir los pasos"'], ['title="Explore the model"', 'title="Explorar"']];
for (const [a, b] of TEXTOS) html = html.replaceAll(a, b);
mkdirSync(salida, { recursive: true });
writeFileSync(join(salida, "visualize.html"), html);
console.log(`visualize ${id}: ${(html.length / 1024).toFixed(0)} KB`);
