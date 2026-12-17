// Ayudas comunes para las figuras anatomy del banco, con la marca Nebulosa.
// Cada figura vive en banco/fuentes/<ID>/anatomy.mjs:   import { k, ficha, celda, guardar } from "../../kit/anatomy.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = process.env.ANATOMY_SKILL || join(homedir(), ".claude", "skills", "anatomy");
export const k = await import(pathToFileURL(join(SKILL, "kit/iso-kit.mjs")).href);
const { kitScript } = await import(pathToFileURL(join(SKILL, "scripts/inline-kit.mjs")).href);
const BANCO = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Resultado completo de un método: { id, nombre, celdas: [...] }. */
export const ficha = (id) => JSON.parse(readFileSync(join(BANCO, "resultados", `${id}.json`), "utf8"));
/** La celda de un dataset: { estado, motivo, metricas, datos }. */
export const celda = (id, dataset) => ficha(id).celdas.find((c) => c.dataset === dataset);

const NEBULOSA = `<style>
.iso,.iso[data-theme],body.iso,:root{--anatomy-page:#0A0820;--anatomy-card:#15123A;--anatomy-text:#A9A3D1;--anatomy-strong:#F1EEFF;--anatomy-muted:#8C85B8;
--anatomy-paper:#15123A;--anatomy-face:#1E1A50;--anatomy-top:#231E5C;--anatomy-shade-0:#100D2E;--anatomy-shade-1:#141138;--anatomy-shade-2:#181542;--anatomy-shade-3:#1C184A;
--anatomy-lit-top:#3A2A94;--anatomy-lit-shade:#2A1F70;--anatomy-hi:#C9B8FF;--anatomy-mid:#7E74C4;--anatomy-lo:#4C4491;--anatomy-faint:#332D70;--anatomy-lit:#FFFFFF;
--anatomy-halo:#05040F;--anatomy-halo-opacity:.9;--anatomy-dot:#C9B8FF;--anatomy-mono:"JetBrains Mono",Consolas,monospace}
body{font-family:Inter,"Segoe UI",sans-serif}
</style>`;

/** Escribe banco/reportes/<ID>/anatomy.html. `live` es el JavaScript de la página; ya tiene el kit incluido. */
export function guardar(id, { titulo, cuerpo, live }) {
  const html = k.pageHtml({ title: titulo, theme: "dark", body: cuerpo, script: kitScript() + live });
  const carpeta = join(BANCO, "reportes", id);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, "anatomy.html"), html.replace("</head>", `${NEBULOSA}</head>`).replace('<html lang="en"', '<html lang="es"'));
  console.log(`anatomy ${id}: ${(html.length / 1024).toFixed(0)} KB`);
}
