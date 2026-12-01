/**
 * Montos de Aura que el admin necesita mostrar (fase 214).
 *
 * Espejo de el-templo-api/src/modules/aura/amounts.ts: la fuente de verdad es la API,
 * que es quien acredita. Si el monto cambia allá, se cambia acá.
 */
export const AURA_AMOUNTS = {
  profilePhoto: 5,
  // Fase 220.1 D-01: lo que suma el regalo de un alumno (era 1). Quien regala suma 1 aparte (D-02); el del profe es configurable.
  giftMember: 2,
} as const;
