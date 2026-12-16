// Module: scheduling (fase 219.1, consentimiento de la comunidad)
//
// Texto del pop-up "Nueva Comunidad de El Templo" por version, con su huella.
//
// - D-04: cada version del texto es inmutable. Si cambia una sola palabra se
//   crea la version siguiente ("v2") y se vuelve a preguntar a todos; nunca se
//   edita el texto de una version existente.
// - DP-3 / DP-4: el texto y su huella sha256 viven en el servidor. El historial
//   (`community_consent_log`) guarda la version y la huella de lo que el
//   alumno vio, y el servidor rechaza una version que no conoce.
// - 2026-12-16: "v2" cambia solo el titulo. La respuesta dada a "v1" sigue
//   valiendo (`COMMUNITY_CONSENT_EQUIVALENT_VERSIONS`), asi que no se vuelve a
//   preguntar a nadie por ese cambio.
// - El texto de "v1" tiene que ser IDENTICO al de
//   `el-templo-app/src/constants/community-consent-copy.ts` (5 lineas unidas
//   con "\n", sin salto final). Los tests de app y servidor fijan la misma
//   huella.
//
// Puro: sin DB ni reloj.

import { createHash } from "node:crypto";

/** Las 5 lineas del texto "v1": titulo, dos parrafos y los dos botones. */
export const CONSENT_V1_LINES = [
  "Nueva Comunidad de El Templo",
  "Al participar de la comunidad, los demás alumnos ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura en quiénes van, en los encuentros y en el Olimpo.",
  "Si no participás, vos tampoco ves a los demás. Lo cambiás cuando quieras en Perfil. Al aceptar confirmás que sos mayor de 18.",
  "Acepto",
  "No acepto",
] as const;

/**
 * Texto "v2" (2026-12-16, pedido de Franco): cambia SOLO el titulo, de
 * "Nueva Comunidad de El Templo" a "La comunidad de El Templo". Los dos
 * parrafos y los dos botones son los de v1, letra por letra.
 */
export const CONSENT_V2_LINES = [
  "La comunidad de El Templo",
  CONSENT_V1_LINES[1],
  CONSENT_V1_LINES[2],
  CONSENT_V1_LINES[3],
  CONSENT_V1_LINES[4],
] as const;

export const COMMUNITY_CONSENT_TEXTS: Readonly<Record<string, string>> = {
  v1: CONSENT_V1_LINES.join("\n"),
  v2: CONSENT_V2_LINES.join("\n"),
};

/** Version del texto que se le muestra hoy a quien tiene que responder. */
export const COMMUNITY_CONSENT_CURRENT_VERSION = "v2";

/**
 * Versiones anteriores cuya respuesta sigue valiendo: a quien las respondio NO
 * se le vuelve a preguntar. "v1" entra porque v2 solo cambia el titulo y no lo
 * que se comparte ni con quien. Tambien es lo que deja responder a la app ya
 * publicada, que sigue mandando "v1". Una version que cambie el fondo NO se
 * suma aca: ahi si corresponde volver a preguntar a todos (D-04).
 */
export const COMMUNITY_CONSENT_EQUIVALENT_VERSIONS: readonly string[] = ["v1"];

/**
 * Es una version que el servidor conoce. `hasOwnProperty` evita que
 * "constructor" o "__proto__" pasen por claves heredadas del objeto.
 */
export function isKnownConsentVersion(version: string): boolean {
  return Object.prototype.hasOwnProperty.call(COMMUNITY_CONSENT_TEXTS, version);
}

/** Huella sha256 (hex) del texto de `version` en NFC, o null si no existe. */
export function consentTextHash(version: string): string | null {
  if (!isKnownConsentVersion(version)) return null;
  return createHash("sha256")
    .update(COMMUNITY_CONSENT_TEXTS[version].normalize("NFC"), "utf8")
    .digest("hex");
}
