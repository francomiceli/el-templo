// Module: aura — reglas puras del Aura que da el gimnasio (2026-12-08)
//
// El dueño o un admin elige uno o varios alumnos activos, una cantidad y un
// motivo escrito a mano (Gerencia, Comunidad, pestaña Aura). El alumno la ve
// como dada por el gimnasio ("El Templo te dio Aura"), nunca por quien del
// staff la cargó.
//
// Sin dependencias de la base ni de Fastify: lo usan el servicio, las rutas, las
// etiquetas de movimientos y el Olimpo.

/**
 * `reference_type` del libro de Aura (fuente `manual_adjustment`). El alta lleva
 * como `reference_id` el id de `aura_grants`; la anulación, el mismo id.
 */
export const GRANT_REFERENCE = {
  grant: "aura_grant",
  void: "aura_grant_void",
} as const;

/** Alumnos por entrega. */
export const GRANT_MIN_MEMBERS = 1;
export const GRANT_MAX_MEMBERS = 200;
/** Cantidad por alumno: entero, solo un tope de cordura. */
export const GRANT_MIN_AMOUNT = 1;
export const GRANT_MAX_AMOUNT = 10000;
/** Motivo escrito a mano (se recorta antes de medir). */
export const GRANT_REASON_MIN = 3;
export const GRANT_REASON_MAX = 150;

/** Largo máximo de `aura_transactions.description`. */
const LEDGER_TEXT_MAX = 255;

/** Ruta que abre la app al tocar el aviso (misma que el regalo entre alumnos). */
export { GIFT_ROUTE as GRANT_ROUTE } from "./gift-rules";

/** Recorta y colapsa los espacios del motivo. */
export function normalizeGrantReason(reason: string): string {
  return reason.trim().replace(/\s+/g, " ");
}

/** ¿El motivo (ya normalizado) cumple el largo permitido? */
export function isValidGrantReason(reason: string): boolean {
  return reason.length >= GRANT_REASON_MIN && reason.length <= GRANT_REASON_MAX;
}

/** ¿La cantidad es un entero dentro de los límites? */
export function isValidGrantAmount(amount: number): boolean {
  return (
    Number.isInteger(amount) &&
    amount >= GRANT_MIN_AMOUNT &&
    amount <= GRANT_MAX_AMOUNT
  );
}

/** Quita ids repetidos conservando el orden. */
export function dedupeMemberIds(ids: readonly number[]): number[] {
  return [...new Set(ids)];
}

/** `description` del libro al dar: "El Templo te dio Aura · <motivo>" (máx. 255). */
export function grantLedgerText(gymName: string, reason: string): string {
  return `${gymName} te dio Aura · ${reason}`.slice(0, LEDGER_TEXT_MAX);
}

/** `description` del libro al anular. */
export function grantVoidLedgerText(gymName: string): string {
  return `Se anuló Aura de ${gymName}`.slice(0, LEDGER_TEXT_MAX);
}

/** Título y cuerpo de la push que recibe el alumno. */
export function grantPushText(
  gymName: string,
  amount: number,
  reason: string,
): { title: string; body: string } {
  return {
    title: `${gymName} te dio ${amount} de Aura`,
    body: `Motivo: ${reason}`,
  };
}
