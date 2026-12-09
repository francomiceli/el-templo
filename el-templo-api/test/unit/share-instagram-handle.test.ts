/**
 * Fase 223 (plan 04, D-16): regla de la cuenta de Instagram de una sede
 * (`share/instagram.ts`). Sin base de datos.
 */
import { describe, it, expect } from "vitest";
import {
  INSTAGRAM_HANDLE_MAX,
  INSTAGRAM_HANDLE_PATTERN,
  normalizeInstagramHandle,
} from "../../src/modules/share/instagram";
import { BadRequestError } from "../../src/modules/shared/errors";

describe("normalizeInstagramHandle — lo que acepta", () => {
  it("deja una cuenta válida como está", () => {
    expect(normalizeInstagramHandle("eltemplomdp")).toBe("eltemplomdp");
  });

  it("recorta los espacios y saca la arroba inicial", () => {
    expect(normalizeInstagramHandle(" @eltemplomdp ")).toBe("eltemplomdp");
  });

  it("saca la arroba aunque no haya espacios", () => {
    expect(normalizeInstagramHandle("@eltemplomdp")).toBe("eltemplomdp");
  });

  it("no cambia las mayúsculas, el punto ni el guion bajo", () => {
    expect(normalizeInstagramHandle("El.Templo_BCN")).toBe("El.Templo_BCN");
  });

  it("acepta números", () => {
    expect(normalizeInstagramHandle("templo2026")).toBe("templo2026");
  });

  it("acepta un texto de exactamente 30 caracteres", () => {
    const handle = "a".repeat(INSTAGRAM_HANDLE_MAX);
    expect(handle).toHaveLength(30);
    expect(normalizeInstagramHandle(handle)).toBe(handle);
  });

  it("acepta 30 caracteres con la arroba adelante", () => {
    const handle = "b".repeat(INSTAGRAM_HANDLE_MAX);
    expect(normalizeInstagramHandle(`@${handle}`)).toBe(handle);
  });
});

describe("normalizeInstagramHandle — vacío borra la cuenta", () => {
  it("null devuelve null", () => {
    expect(normalizeInstagramHandle(null)).toBeNull();
  });

  it("undefined devuelve null", () => {
    expect(normalizeInstagramHandle(undefined)).toBeNull();
  });

  it("el texto vacío devuelve null", () => {
    expect(normalizeInstagramHandle("")).toBeNull();
  });

  it("solo espacios devuelve null", () => {
    expect(normalizeInstagramHandle("  ")).toBeNull();
  });
});

describe("normalizeInstagramHandle — lo que rechaza", () => {
  const invalid: Array<[string, string]> = [
    ["un espacio en el medio", "el templo"],
    ["una barra", "a/b"],
    ["un signo de exclamación", "templo!"],
    ["dos arrobas", "@@doble"],
    ["una URL", "instagram.com/eltemplomdp"],
    ["una URL con https", "https://instagram.com/eltemplomdp"],
    ["una arroba sola", "@"],
    ["una arroba en el medio", "el@templo"],
    ["un guion medio", "el-templo"],
    ["letras con acento", "templó"],
    ["una etiqueta HTML", "<b>templo</b>"],
    ["31 caracteres", "a".repeat(31)],
    ["31 caracteres con la arroba adelante", `@${"a".repeat(31)}`],
  ];

  it.each(invalid)("%s lanza BadRequestError", (_label, raw) => {
    expect(() => normalizeInstagramHandle(raw)).toThrow(BadRequestError);
  });

  it("el mensaje dice qué se admite", () => {
    expect(() => normalizeInstagramHandle("a/b")).toThrow(
      /letras, números, punto y guion bajo, hasta 30 caracteres/,
    );
  });
});

describe("INSTAGRAM_HANDLE_PATTERN", () => {
  it("es el mismo patrón que usa la función, reusable en el JSON-schema", () => {
    const re = new RegExp(INSTAGRAM_HANDLE_PATTERN);
    expect(re.test("eltemplomdp")).toBe(true);
    expect(re.test("el templo")).toBe(false);
    expect(re.test("a".repeat(31))).toBe(false);
  });
});
