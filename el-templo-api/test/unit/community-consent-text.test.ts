/**
 * Unit tests del texto del consentimiento de la comunidad (fase 219.1, D-04,
 * D-07, D-08, D-26, D-28, DP-3, DP-4). Puro, sin DB.
 */

import { describe, it, expect } from "vitest";
import {
  COMMUNITY_CONSENT_CURRENT_VERSION,
  COMMUNITY_CONSENT_TEXTS,
  consentTextHash,
  isKnownConsentVersion,
} from "../../src/modules/scheduling/community-consent-text";

// Misma huella que fija `el-templo-app/src/constants/__tests__/community-consent-copy.test.ts`.
// Si cambia una palabra, hay que pasar a v2 (D-04, DP-4), nunca actualizar este valor.
const KNOWN_HASH_V1 =
  "38f42a440e65c1ba025254595ca8f7899eb4e3bdeefc0fa77279377534de1e27";

describe("texto del consentimiento v1", () => {
  it("la huella de v1 es la conocida", () => {
    expect(consentTextHash("v1")).toBe(KNOWN_HASH_V1);
  });

  it("una versión desconocida no tiene huella", () => {
    expect(consentTextHash("v9")).toBeNull();
    expect(consentTextHash("")).toBeNull();
    expect(consentTextHash("constructor")).toBeNull();
    expect(consentTextHash("__proto__")).toBeNull();
  });

  it("reconoce solo las versiones registradas", () => {
    expect(isKnownConsentVersion("v1")).toBe(true);
    expect(isKnownConsentVersion("")).toBe(false);
    expect(isKnownConsentVersion("v2")).toBe(false);
    expect(isKnownConsentVersion("constructor")).toBe(false);
    expect(isKnownConsentVersion("toString")).toBe(false);
  });

  it("tiene 5 líneas: título, dos párrafos y los dos botones (D-28, D-08)", () => {
    const lines = COMMUNITY_CONSENT_TEXTS.v1.split("\n");
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe("Nueva Comunidad de El Templo");
    expect(lines[3]).toBe("Acepto");
    expect(lines[4]).toBe("No acepto");
    expect(lines[1]).toContain("tu nombre de pila");
    expect(lines[2]).toContain("Si no participás");
  });

  it("no dice 'se suma igual' (D-07) y confirma mayor de 18 (D-26)", () => {
    const text = COMMUNITY_CONSENT_TEXTS.v1;
    expect(text).not.toContain("se suma igual");
    expect(text).toContain("Al aceptar confirmás que sos mayor de 18.");
  });

  it("la versión vigente es v1 y está registrada", () => {
    expect(COMMUNITY_CONSENT_CURRENT_VERSION).toBe("v1");
    expect(isKnownConsentVersion(COMMUNITY_CONSENT_CURRENT_VERSION)).toBe(true);
  });
});
