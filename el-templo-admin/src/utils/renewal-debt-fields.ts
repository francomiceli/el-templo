import type { DebtPaymentMethod } from 'src/types/transaction';

/**
 * Gestión de la deuda al renovar (pedido de gestión, 2026-12): promesa de pago
 * y modo de pago del saldo, cargados desde el mismo modal de "Renovar
 * suscripción". Esta función decide QUÉ viaja en el body; el resto del modal
 * vive en MemberSubscriptionTab.vue.
 */
export interface RenewalDebtFieldsInput {
  /** El cobro deja saldo pendiente (monto recibido < precio a cobrar). */
  isPartialCharge: boolean;
  /** El rol del usuario puede gestionar deudas (DEUDAS_DETAIL_ROLES). */
  canManageDebt: boolean;
  /** Modo de pago del saldo elegido (null/undefined = sin elegir). */
  debtPaymentMethod: DebtPaymentMethod | null | undefined;
  /** Promesa de pago YYYY-MM-DD (null/undefined/'' = sin fecha). */
  promisedPaymentDate: string | null | undefined;
}

/** Fragmento del body de renovar: solo claves con valor, nunca null ni ''. */
export interface RenewalDebtFields {
  debtPaymentMethod?: DebtPaymentMethod;
  promisedPaymentDate?: string;
}

export function buildRenewalDebtFields(input: RenewalDebtFieldsInput): RenewalDebtFields {
  // Sin saldo pendiente no hay deuda que gestionar, y sin permiso el API
  // respondería 403 y no renovaría: en los dos casos no se manda nada.
  if (!input.isPartialCharge || !input.canManageDebt) return {};

  const fields: RenewalDebtFields = {};
  if (input.debtPaymentMethod) fields.debtPaymentMethod = input.debtPaymentMethod;
  const date = input.promisedPaymentDate?.trim();
  if (date) fields.promisedPaymentDate = date;
  return fields;
}
