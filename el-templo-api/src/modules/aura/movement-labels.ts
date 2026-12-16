// Module: aura
//
// Textos por motivo del detalle privado de Aura (fase 214, D-13): cada fila del
// ledger se muestra al alumno con una frase clara en lugar del `description`
// interno. Los textos son los del UI-SPEC ("Borradores para aprobar", punto 6,
// tomados tal cual por D-69); la redacción final puede retocarse acá sin tocar
// la ruta.
//
// El parámetro `sourceType` es `string` y no `AuraSourceType` a propósito: una
// fila con un valor desconocido (fuente futura o dato viejo) cae en el texto
// genérico en vez de romper la respuesta.
import { formatMilestoneLabel } from "../shared/tenure-milestones";
import { ENCUENTRO_AURA_REFERENCE } from "../encuentros/rules";
import {
  GIFT_GIVER_LABEL,
  GIFT_REFERENCE,
  GIFT_VOID_LABEL,
  giftMovementLabel,
  giftVoidLabel,
  type GiftLabelInput,
} from "./gift-rules";
import { SHARE_LEDGER_FALLBACK_LABEL, SHARE_REFERENCE } from "../share/rules";
import {
  CAMINO_COMPLETE_AURA_DESCRIPTION,
  CAMINO_FIRST_STEP_AURA_REFERENCE,
  CAMINO_STEP_AURA_REFERENCE,
} from "../camino/types";
import { GRANT_REFERENCE } from "./grant-rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "./ledger-references";

/** Título que se muestra si la fecha del encuentro ya no existe (fila borrada). */
const ENCUENTRO_FALLBACK_TITLE = "Encuentro";

const FIXED_LABELS: ReadonlyMap<string, string> = new Map([
  ["attendance", "Asistencia a clase"],
  ["onboarding_completion", "Completaste tu perfil"],
  ["training_completion", "Entrenamiento en la app"],
  ["goal_plan_completion", "Sesión de tu plan online"],
  ["extra_block", "Bloque libre"],
  ["stretch", "Estiramiento"],
  ["program_week_completion", "Semana de programa"],
  ["program_completion", "Programa completo"],
  ["profile_photo", "Foto de perfil"],
  // Fase 222.1 D-10 [BORRADOR]
  ["comienzo", "Terminaste Tu camino empieza acá"],
]);

function positiveRef(referenceId: number | null): number | null {
  return referenceId !== null && Number.isFinite(referenceId) && referenceId > 0
    ? referenceId
    : null;
}

const CAMINO_ROMANS = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;

/**
 * Fase 228, plan 30 [BORRADOR]: el +1 de un ping pong del II al VII ("Completaste el paso IV de Tu camino") y el
 * +5 de los siete ("Completaste Tu camino"). Comparten `source_type = 'comienzo'` con El comienzo viejo, que sigue
 * leyéndose igual. El +5 se distingue por su `description`, el +1 por su referencia.
 */
function caminoComienzoLabel(
  referenceType: string | null,
  referenceId: number | null,
  description: string | null | undefined,
): string | null {
  if (referenceType === CAMINO_STEP_AURA_REFERENCE) {
    const roman =
      referenceId !== null ? CAMINO_ROMANS[referenceId - 1] : undefined;
    return roman === undefined
      ? "Completaste un paso de Tu camino"
      : `Completaste el paso ${roman} de Tu camino`;
  }
  if (description === CAMINO_COMPLETE_AURA_DESCRIPTION) {
    return CAMINO_COMPLETE_AURA_DESCRIPTION;
  }
  return null;
}

/**
 * Texto de un movimiento del detalle privado.
 *
 * Fase 215: la fuente `social` es el regalo entre personas. El regalo recibido
 * se lee con quien lo dio y el motivo (D-13, D-19) y la anulación como "Regalo
 * anulado" (D-22), sin nombres. El cuarto parámetro lo arma la ruta con UNA
 * consulta por página; si falta (regalo borrado), cae en el texto genérico.
 *
 * Fase 220.1 D-06: el punto de quien regala se lee "Por regalar Aura" y su
 * retiro "Regalo anulado" (sin la causa: a quien regaló no se le explica), sin
 * usar los datos del regalo, que son de quien recibió.
 *
 * Fase 219 D-17: la fuente `encuentro` es el Aura de anotarse con "Quiero ir" (+n) y su
 * retiro al darse de baja (−n). El quinto parámetro es el título del encuentro
 * (UNA consulta por página, `encuentroLabelTitles`); sin título, "Encuentro".
 * Textos tomados del UI-SPEC.
 *
 * 2026-12-08: el sexto parámetro es el `description` del ledger. Lo usa el Aura
 * que da el gimnasio (`aura_grant` y su anulación), que lleva el nombre del
 * gimnasio y el motivo escrito por el staff, y (fase 223) el Aura por compartir
 * (`share_piece`), que lleva "Compartiste tu ...".
 */
export function auraMovementLabel(
  sourceType: string,
  referenceType: string | null,
  referenceId: number | null,
  gift?: GiftLabelInput | null,
  encuentroTitle?: string | null,
  description?: string | null,
): string {
  if (
    sourceType === "onboarding_completion" &&
    referenceType === CAMINO_FIRST_STEP_AURA_REFERENCE
  ) {
    return "Completaste tu primer paso";
  }
  if (sourceType === "comienzo") {
    const camino = caminoComienzoLabel(referenceType, referenceId, description);
    if (camino !== null) return camino;
  }
  if (sourceType === "encuentro") {
    const title = encuentroTitle?.trim() || ENCUENTRO_FALLBACK_TITLE;
    return referenceType === ENCUENTRO_AURA_REFERENCE.baja
      ? `Te diste de baja: ${title}`
      : `En lista: ${title}`;
  }

  if (sourceType === "social") {
    if (referenceType === GIFT_REFERENCE.giver) return GIFT_GIVER_LABEL;
    if (referenceType === GIFT_REFERENCE.giverVoid) return GIFT_VOID_LABEL;
    return referenceType === GIFT_REFERENCE.void
      ? giftVoidLabel(gift?.voidCause ?? null)
      : giftMovementLabel(gift ?? null);
  }

  if (sourceType === "manual_adjustment") {
    if (referenceType === ATTENDANCE_REVERSAL_REFERENCE) {
      return "Asistencia anulada";
    }
    // Aura que da el gimnasio: el texto del ledger ya lleva el nombre del
    // gimnasio y el motivo ("El Templo te dio Aura · Motivo"), nunca al staff.
    if (referenceType === GRANT_REFERENCE.grant) {
      return description?.trim() || "Aura de tu gimnasio";
    }
    if (referenceType === GRANT_REFERENCE.void) {
      return description?.trim() || "Se anuló Aura";
    }
    // Aura por compartir (fase 223): el texto del ledger ya dice qué pieza
    // ("Compartiste tu semana").
    if (referenceType === SHARE_REFERENCE) {
      return description?.trim() || SHARE_LEDGER_FALLBACK_LABEL;
    }
    return "Ajuste de Aura";
  }

  if (sourceType === "tenure_milestone") {
    const months = positiveRef(referenceId);
    return months === null
      ? "Antigüedad en El Templo"
      : `${formatMilestoneLabel(months)} en El Templo`;
  }

  if (sourceType === "streak_bonus") {
    const sessions = positiveRef(referenceId);
    return sessions === null
      ? "Días seguidos entrenando en la app"
      : `${sessions} días seguidos entrenando en la app`;
  }

  return FIXED_LABELS.get(sourceType) ?? "Movimiento de Aura";
}
