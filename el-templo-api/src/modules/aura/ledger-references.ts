// Module: aura — referencias del libro de Aura que se comparten entre módulos
/**
 * Reversa de una asistencia: la escribe `AttendanceService` a través de
 * `AuraService.spend`, que la guarda con `source_type = 'manual_adjustment'` y
 * monto negativo. La leen el Olimpo (221 D-03b: es el movimiento en contra de
 * una asistencia, así que resta en la semana en que ocurre) y las etiquetas de
 * movimientos ("Asistencia anulada").
 *
 * Es la ÚNICA definición del texto en `src/`.
 */
export const ATTENDANCE_REVERSAL_REFERENCE = "attendance_reversal";
