/**
 * Los mensajes de los errores de encuentros (sketch 051, punto 6): ningún texto de
 * Ágora llama "alumno" a quien lo lee. Puro, sin base.
 */

import { describe, it, expect } from "vitest";
import {
  ENCUENTRO_ERROR_CODES,
  EncuentroError,
  encuentroErrorBody,
} from "../../src/modules/encuentros/errors";

describe("mensajes de los errores de encuentros", () => {
  it.each(ENCUENTRO_ERROR_CODES.map((code) => [code]))(
    "%s no dice 'alumno'",
    (code) => {
      const err = new EncuentroError(code);
      const body = encuentroErrorBody(err);
      expect(body.message).not.toMatch(/alumn/i);
      expect(body.error).not.toMatch(/alumn/i);
    },
  );

  it("ENCUENTRO_NO_HABILITADO dice 'solo con plan activo'", () => {
    expect(
      encuentroErrorBody(new EncuentroError("ENCUENTRO_NO_HABILITADO")),
    ).toEqual({
      error: expect.any(String),
      message: "Este encuentro es solo con plan activo.",
      code: "ENCUENTRO_NO_HABILITADO",
    });
  });
});
