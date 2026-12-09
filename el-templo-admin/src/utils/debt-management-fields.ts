import type { DebtPaymentMethod } from 'src/types/transaction';
import type { AdminRole } from 'src/types/admin';
import { DEUDAS_DETAIL_ROLES } from 'src/config/templo-config';

/**
 * Gestión de la deuda al cobrar un plan (pedido de gestión, 2026-12): promesa
 * de pago y modo de pago del saldo, cargados en el mismo acto que deja la
 * deuda. La usan el modal "Renovar suscripción" (MemberSubscriptionTab.vue) y
 * el de "Cargar plan" / "Cambiar plan" (AssignPlanDialog.vue). Los campos en
 * pantalla viven en DebtManagementOnChargeFields.vue; esta función decide QUÉ
 * viaja en el body.
 */
export interface DebtManagementFieldsInput {
  /** El cobro deja saldo pendiente (monto recibido < precio a cobrar). */
  isPartialCharge: boolean;
  /** El rol del usuario puede gestionar deudas (ver canManageDebtOnCharge). */
  canManageDebt: boolean;
  /** Modo de pago del saldo elegido (null/undefined = sin elegir). */
  debtPaymentMethod: DebtPaymentMethod | null | undefined;
  /** Promesa de pago YYYY-MM-DD (null/undefined/'' = sin fecha). */
  promisedPaymentDate: string | null | undefined;
}

/** Fragmento del body: solo claves con valor, nunca null ni ''. */
export interface DebtManagementFields {
  debtPaymentMethod?: DebtPaymentMethod;
  promisedPaymentDate?: string;
}

/**
 * Mismo criterio de rol que la pantalla Deudas: coach y recepción cobran sin
 * estos campos (el API les respondería 403 si viajaran).
 */
export function canManageDebtOnCharge(role: AdminRole | undefined): boolean {
  return role !== undefined && DEUDAS_DETAIL_ROLES.includes(role);
}

export function buildDebtManagementFields(input: DebtManagementFieldsInput): DebtManagementFields {
  // Sin saldo pendiente no hay deuda que gestionar, y sin permiso el API
  // respondería 403 y no haría la operación: en los dos casos no se manda nada.
  if (!input.isPartialCharge || !input.canManageDebt) return {};

  const fields: DebtManagementFields = {};
  if (input.debtPaymentMethod) fields.debtPaymentMethod = input.debtPaymentMethod;
  const date = input.promisedPaymentDate?.trim();
  if (date) fields.promisedPaymentDate = date;
  return fields;
}
