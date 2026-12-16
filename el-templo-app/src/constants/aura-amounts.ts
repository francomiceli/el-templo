/**
 * Montos de Aura que la interfaz escribe en un texto antes de que el servidor responda.
 * Espejo de el-templo-api/src/modules/aura/amounts.ts (AURA_AMOUNTS.profilePhoto,
 * AURA_AMOUNTS.giftMember, AURA_AMOUNTS.giftGiver, AURA_AMOUNTS.attendance, AURA_AMOUNTS.training,
 * AURA_AMOUNTS.caminoStep y AURA_AMOUNTS.caminoCompleto);
 * si cambia allá, cambia acá. Todo otro monto sale de lo que manda el servidor (`auraAwarded`, etc.).
 *
 * Fase 220.1 D-01 y D-02: el regalo de un alumno vale 2 para quien lo recibe (era 1) y quien regala
 * suma 1. Fase 222.1 DP-1: `attendance` y `training` los usa el texto de la sección VII de la Guía.
 * El +20 de la fuente nueva de la fase 222.1 NO va al espejo a propósito: ninguna parte de la app lo
 * escribe, porque la tarjeta y el cierre muestran `auraAmount`, que manda el servidor (fuente única:
 * `AURA_AMOUNTS` en la API; con el módulo de Aura apagado llega `null` y no hay etiqueta).
 * `el-templo-api/test/unit/aura-amounts-sync.test.ts` falla si este archivo, o el espejo del
 * admin, se desincroniza de la API.
 */
export const AURA_AMOUNTS_UI = {
  profilePhoto: 5,
  giftMember: 2,
  giftGiver: 1,
  attendance: 5,
  training: 3,
  // Fase 228, plan 30: lo que paga el camino NUEVO (+1 por ping pong, +5 por los siete). La moneda del cierre
  // NUNCA los escribe: muestra lo que el servidor acreditó de verdad (`auraAwarded`). Solo los usa la ruta de
  // desarrollo del reproductor (`/dev/camino/:n`) para dibujar el cierre con su monto nominal.
  caminoStep: 1,
  caminoCompleto: 5,
} as const
