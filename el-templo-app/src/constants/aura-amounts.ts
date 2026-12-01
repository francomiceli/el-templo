/**
 * Montos de Aura que la interfaz escribe en un texto antes de que el servidor responda.
 * Espejo de el-templo-api/src/modules/aura/amounts.ts (AURA_AMOUNTS.profilePhoto,
 * AURA_AMOUNTS.giftMember y AURA_AMOUNTS.giftGiver); si cambia allá, cambia acá. Todo otro monto
 * sale de lo que manda el servidor (`auraAwarded`, etc.).
 *
 * Fase 220.1 D-01 y D-02: el regalo de un alumno vale 2 para quien lo recibe (era 1) y quien regala
 * suma 1. `el-templo-api/test/unit/aura-amounts-sync.test.ts` falla si este archivo, o el espejo del
 * admin, se desincroniza de la API.
 */
export const AURA_AMOUNTS_UI = { profilePhoto: 5, giftMember: 2, giftGiver: 1 } as const
