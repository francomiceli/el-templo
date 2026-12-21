// Module: shared — phase 111, migrado a tenancy en la 173-04 (D-01/T-173-04-01)
//
// Audit log helper. The atomicity contract (D-14) is owned here:
//
//   - `tx` is REQUIRED (not optional) — every Phase 111 call site already
//     wraps in db.transaction(...). Forcing the caller to pass `tx` makes
//     it impossible to write an audit row outside a transaction.
//
//   - The helper does NOT open its own transaction. If the caller's
//     surrounding transaction rolls back, the audit row vanishes too
//     (T-111-09 mitigation).
//
//   - The helper is write-only by design. There is no update / delete
//     surface. Tampering mitigation T-111-05 (REVOKE UPDATE/DELETE at
//     the SQL level) is deferred to a future phase.
//
// Repudiation mitigation T-111-07: actorId is sourced from the
// authenticated principal (request.user.userId) at the route layer. This
// helper does NOT infer the actor — it must be passed explicitly.
//
// Fase 173-04 (D-01, T-173-04-01): `ctx: TenantContext` es el PRIMER
// parámetro, ANTES de `tx`. `audit_log` va a entrar a `TENANT_STRICT_MODULES`
// en el switch de esta fase (users, plan del switch) y esta función es su
// única entrada de escritura — un call site viejo con los argumentos
// corridos NO COMPILA, en vez de escribir una auditoría sin gimnasio en
// silencio. El insert pasa por
// `tenantValues(ctx, {...})` con el tenant estampado DESPUÉS del spread, así
// que un `tenantId` que viniera dentro del payload no puede ganar
// (mitigación de mass-assignment a nivel de tipo y de runtime). `tenant_id`
// jamás sale de payload ni de JWT — ver `shared/tenant.ts`.
import { auditLog as auditLogTable } from "../../db/schema/audit-log";
import type { TxHandle } from "../finance/balance-service";
import { tenantValues, type TenantContext } from "./tenant";

export type AuditAction =
  | "subscription_cancelled"
  | "transaction_voided"
  | "plan_assigned"
  // Renovación manual de una suscripción (hotfix seguridad tanda 2): mismo
  // rastro forense que plan_assigned, sobre la sub NUEVA del período.
  | "subscription_renewed"
  | "reconciliation"
  | "days_compensated"
  // Phase 137 (D-08): validation state machine transitions reuse audit-log
  // instead of a dedicated validation_events table. targetKind 'transaction'
  // already exists below — no change there.
  | "transaction_validated"
  | "transaction_observed"
  | "transaction_corrected"
  // Módulo de Renovaciones (2026-09-24): cualquier cambio manual sobre un
  // renewal_followup (mensaje, no_renovo+motivo, volver a en_proceso).
  | "renewal_followup_updated"
  // Seguimiento de invitados (Invitaciones): mismo registro `renewal_followups` sobre la
  // sub de accesos de la invitación, con acción propia para distinguirlo de Renovaciones.
  // `audit_log.action` es varchar(50): sin migración.
  | "invitation_followup_updated"
  // Ausentes del tab Inactivos (mig 0390): contador de mensajes por episodio.
  | "absence_followup_updated"
  // Cadencia de mensajes en Sesiones de Prueba (brief Nacho, 2026-09-26):
  // cualquier cambio manual sobre un trial_followup (marcar/desmarcar
  // M1/M2/M3, Respondió, Perdida+motivo).
  | "trial_followup_updated"
  // SP pendiente resuelta al cargar la primera membresía (2026-10-01): pasa a
  // reserva normal del plan o se cancela. La reserva pierde `is_trial`, así
  // que este registro es el rastro de que fue una Sesión de Prueba.
  | "trial_booking_converted"
  | "trial_booking_cancelled"
  // Fase 194 (LO-06): al activar una invitación el teléfono tipeado reemplazó a otro
  // distinto ya guardado en la ficha. Guarda el anterior para poder recuperarlo.
  | "invitation_phone_replaced"
  // Cierre forzado de una jornada del staff por owner/admin (2026-10-08).
  | "staff_shift_forced_checkout"
  // Fase 204 (D-21): un duplicado Wellhub puro se unió con un alumno existente.
  // El payload guarda el id/mail absorbido, el gympass_id y cuánto se movió.
  | "wellhub_member_merged"
  // Fase 209 (DI-09): Egresos. action es varchar(50) en DB, sin migración.
  | "expense_record_created"
  | "expense_record_update"
  | "expense_record_voided"
  | "expense_payment_registered"
  | "expense_payment_voided"
  // 2026-12-21: regenerar la plani borra sesiones con hard delete y la cascada
  // se lleva su registro de ediciones. Esta fila es el único rastro de quién
  // regeneró, con qué alcance y qué había (ver admin/regenerate-impact.ts).
  | "sessions_regenerated";

export type AuditTargetKind =
  | "subscription"
  | "transaction"
  | "member"
  | "renewal_followup"
  | "absence_followup"
  | "trial_followup"
  | "booking"
  | "staff_shift"
  // Fase 208 (DI-06): arqueo de apertura de Caja central / Tesoro. audit_log.target_kind
  // es varchar(30), no enum de DB: no requiere migracion.
  | "cash_register"
  // Fase 209 (DI-09): gasto de Egresos. Los eventos de sus pagos también usan
  // este targetKind con targetId = id del gasto (el id del pago va en el
  // payload), así el historial del gasto se lee con una sola condición.
  // target_kind es varchar(30): sin migración.
  | "expense_record"
  // target_id = número de semana de la plani (no hay tabla de "semana").
  | "session_week";

export interface AuditWriteParams {
  actorId: number;
  action: AuditAction;
  targetKind: AuditTargetKind;
  targetId: number;
  payload: Record<string, unknown>;
  reason?: string | null;
}

/**
 * Write a single audit_log row inside the caller's transaction.
 *
 * Per CONTEXT D-14: helper does NOT open its own transaction — atomicity
 * is the caller's responsibility (the audit row must rollback together
 * with the main action it records).
 *
 * Fase 173-04 (D-01): `ctx` PRIMERO, antes de `tx`. Un call site que todavía
 * pase `(tx, params)` queda con los argumentos corridos y no compila.
 */
export const auditLog = {
  async write(
    ctx: TenantContext,
    tx: TxHandle,
    params: AuditWriteParams,
  ): Promise<void> {
    await tx.insert(auditLogTable).values(
      tenantValues(ctx, {
        actorId: params.actorId,
        action: params.action,
        targetKind: params.targetKind,
        targetId: params.targetId,
        payloadJson: params.payload,
        reason: params.reason ?? null,
      }),
    );
  },
};
