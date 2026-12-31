/**
 * Corre las comprobaciones de física y de técnica de todos los ejercicios 3D y sale con
 * error si alguna falla. Ver `README.md` para cómo correrlo.
 */

import { readFileSync } from "node:fs";
import { EJERCICIOS_3D } from "../../el-templo-admin/src/ejercicios3d/ejercicios/index";
import { comprobar } from "../../el-templo-admin/src/ejercicios3d/motor/comprobar";
import {
  type CuerpoJson,
  leerCuerpo,
} from "../../el-templo-admin/src/ejercicios3d/motor/cuerpo";
import { Esqueleto } from "../../el-templo-admin/src/ejercicios3d/motor/esqueleto";

const base = process.argv[2];
if (!base) {
  process.stderr.write("uso: comprobar <ruta del cuerpo sin extensión>\n");
  process.exit(2);
}

const json = JSON.parse(readFileSync(`${base}.json`, "utf8")) as CuerpoJson;
const bin = readFileSync(`${base}.bin`);
const cuerpo = leerCuerpo(
  json,
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
);
const esq = new Esqueleto(json);

let fallas = 0;
for (const ej of Object.values(EJERCICIOS_3D)) {
  process.stdout.write(`\n${ej.clave} — ${ej.titulo}\n`);
  for (const c of comprobar(esq, cuerpo, ej)) {
    if (!c.ok) fallas++;
    process.stdout.write(
      `  ${c.ok ? "OK   " : "FALLA"} [${c.grupo}] ${c.titulo}\n        ${c.detalle}\n`,
    );
  }
}
process.stdout.write(
  `\n${fallas === 0 ? "Todo en orden." : `${fallas} comprobaciones fallan.`}\n`,
);
process.exit(fallas === 0 ? 0 : 1);
