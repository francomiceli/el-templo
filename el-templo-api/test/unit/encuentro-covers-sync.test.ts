// Fase 219 (D-23, DP-40, T-219-52): los dibujos de portada de los encuentros viven en dos archivos
// (la app y el admin no comparten paquete de tipos). Este test es la red que evita que un espejo
// diverja: lee los dos archivos y compara el bloque entre `// espejo:inicio` y `// espejo:fin`.
//
// Se normaliza lo que Prettier cambia entre apps (espacios, puntos y coma y comas finales). FAIL-CLOSED:
// si un archivo no se puede leer, el test FALLA con la ruta en el mensaje (no hay skip silencioso).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const APP_PATH = path.resolve(
  __dirname,
  "../../../el-templo-app/src/constants/encuentro-covers.ts",
);
const ADMIN_PATH = path.resolve(
  __dirname,
  "../../../el-templo-admin/src/components/comunidad/encuentro-covers.ts",
);

function readFile(filePath: string): string {
  try {
    return readFileSync(filePath, "utf-8");
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `encuentro-covers-sync: no se pudo leer ${filePath} (${reason}) — el espejo no existe o la ruta relativa cambió`,
    );
  }
}

/** Lo que hay entre la línea `// espejo:inicio ...` y la línea `// espejo:fin` (sin las marcas). */
function mirrorBlock(filePath: string): string {
  const lines = readFile(filePath).split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith("// espejo:inicio"));
  const end = lines.findIndex((l) => l.startsWith("// espejo:fin"));
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(
      `encuentro-covers-sync: ${filePath} no tiene el bloque entre "// espejo:inicio" y "// espejo:fin"`,
    );
  }
  return lines.slice(start + 1, end).join("\n");
}

/** Sin espacios en blanco, sin `;` y sin comas antes de `}` o `]`. */
function normalize(block: string): string {
  return block
    .replace(/\s+/g, "")
    .replace(/;/g, "")
    .replace(/,(?=[}\]])/g, "");
}

describe("encuentro-covers-sync", () => {
  const appBlock = mirrorBlock(APP_PATH);
  const adminBlock = mirrorBlock(ADMIN_PATH);

  it("el bloque de dibujos del admin es idéntico al de la app", () => {
    expect(normalize(adminBlock)).toBe(normalize(appBlock));
  });

  it("el bloque tiene las 4 claves de dibujo y sus SVG", () => {
    for (const block of [appBlock, adminBlock]) {
      for (const key of ["luces", "sierra", "playa", "templo"]) {
        expect(block).toMatch(new RegExp(`\\b${key}:\\s*\\{`));
      }
      expect(block.match(/<svg /g)).toHaveLength(4);
    }
  });

  it("ningún dibujo usa azul (paleta cálida)", () => {
    const blue = /#(0{2}[0-9a-f]{2}f{2}|1e88e5|2196f3|3f51b5)/i;
    for (const block of [appBlock, adminBlock]) {
      expect(block).not.toMatch(blue);
      expect(block.toLowerCase()).not.toContain("blue");
    }
  });
});
