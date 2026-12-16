// deploy: 2026-10-13 — el push del fix de tests tras CI rojo tiene que redeployar la app.
// deploy: los pushes cd11de6e0 y 000fe47a7 (Aura de El Templo, desglose del Olimpo, analiticas de Comunidad, foto, Oraculo, 1.10.1) murieron en CI por tests, este fuerza el build (paths-filter, 2026-12-08)
// deploy: fase 228 (primer mes) a staging, el push 3253a6cd4 no llego a desplegar porque GitHub no pudo bajar MySQL de Docker Hub (paths-filter, 2026-12-16)
// deploy: fase 228 a staging, 3er intento: MySQL de los tests desde el espejo de AWS porque Docker Hub corta a GitHub (paths-filter, 2026-12-16)
// deploy: fase 228 a master y staging, el push e3bb7ea74 murio en CI por un test del reporte de inactivos (regla de los nuevos), paths-filter, 2026-12-16
/**
 * Formato único del código de invitación / de socio (Fase 194, LO-10).
 *
 * Mismo formato que acepta el servidor (`code`: 1..24, `[A-Za-z0-9-]`): `PREFIJO-XXXX`.
 * Antes vivía copiado en `pending-invitation.ts` y `signup-code.ts`; ahora los dos importan de acá.
 */

export const INVITATION_CODE_MAX_LENGTH = 24

/** Código ya normalizado (mayúsculas): 1 a 24 caracteres de `A-Z`, `0-9` y guion. */
export const INVITATION_CODE_PATTERN = new RegExp(`^[A-Z0-9-]{1,${INVITATION_CODE_MAX_LENGTH}}$`)

/** Todo lo que NO es parte de un código (para limpiar lo que tipea o pega la persona). */
export const INVITATION_CODE_DISALLOWED = /[^A-Z0-9-]/g
