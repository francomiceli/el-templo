/**
 * Aura que anuncia la ficha del botón "Empezar entrenamiento" de Semana, o null si no va ficha.
 * Pura: la pantalla le pasa lo que sabe.
 *
 * La ficha solo se muestra cuando el botón arranca a entrenar (hoy, sin terminar), y eso ya
 * descarta los días en que entrenar no suma: si el alumno marcó asistencia o terminó la sesión en
 * la app, el día figura como hecho y el botón es "Ver resumen" (el check-in se espeja en
 * `completed_sessions`). Acá se descartan los dos casos que el botón no ve:
 * - sin módulo de Aura (`auraVisible` false): no se nombra el Aura en ningún lado.
 * - plan a medida: ese botón abre la sesión del plan, que suma por su propia fuente y con su
 *   propio monto (no está en el espejo de la interfaz). Sin ficha, antes que prometer de más.
 */
export interface TrainingAuraInput {
  auraVisible: boolean
  hasActiveGoalPlan: boolean
  /** `AURA_AMOUNTS_UI.training` */
  amount: number
}

export function trainingAuraHint(i: TrainingAuraInput): number | null {
  if (!i.auraVisible) return null
  if (i.hasActiveGoalPlan) return null
  return i.amount > 0 ? i.amount : null
}
