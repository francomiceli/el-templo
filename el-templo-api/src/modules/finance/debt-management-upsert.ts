// Module: finance — gestión de deudas
//
// Escritura única sobre `debt_management` (UNIQUE por `balance_id`). La
// comparten dos caminos, para que la regla de valores sea una sola:
//   - PATCH de la pantalla Deudas (`ReportsService.updateDebtManagement`).
//   - Renovar suscripción con promesa de pago / modo de pago del saldo
//     (`SubscriptionService.renewSubscription`, dentro de su transacción).
//
// El helper NO valida alcance (sede/país) ni rol: eso lo hace cada caller
// antes de llamarlo, porque difiere (el PATCH direcciona por balanceId; la
// renovación crea la deuda en el mismo acto).
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import type { DebtPaymentMethod } from "../../db/schema/debt-management";
import { tenantValues, type TenantContext } from "../shared/tenant";
import type { TxHandle } from "./balance-service";

/** Conexión o transacción: el PATCH usa `this.db`, la renovación su `tx`. */
export type DebtManagementExecutor = MySql2Database<typeof schema> | TxHandle;

/** Campos escribibles — todos opcionales, `undefined` = no tocar. */
export interface DebtManagementWriteFields {
  status?: "activa" | "cobrada" | "incobrable";
  /** null borra la promesa. */
  promisedPaymentDate?: string | null;
  /** null vuelve a "sin elegir". */
  paymentMethod?: DebtPaymentMethod | null;
  /** null borra las observaciones. */
  notes?: string | null;
}

/**
 * Upsert atómico vía UNIQUE(balance_id): el INSERT siembra defaults y el
 * ON DUPLICATE KEY UPDATE pisa SOLO los campos provistos (PATCH parcial).
 * `updatedBy` queda como autor de la última escritura.
 */
export async function upsertDebtManagement(
  ctx: TenantContext,
  executor: DebtManagementExecutor,
  balanceId: number,
  input: DebtManagementWriteFields,
  updatedBy: number,
): Promise<void> {
  await executor
    .insert(schema.debtManagement)
    // tenantValues estampa el gimnasio DESPUÉS del objeto, así que el tenant
    // sale del servidor aunque un día alguien spreadee el body acá adentro
    // (mitigación de mass-assignment, 169-01).
    .values(
      tenantValues(ctx, {
        balanceId,
        status: input.status ?? "activa",
        promisedPaymentDate: input.promisedPaymentDate ?? null,
        paymentMethod: input.paymentMethod ?? null,
        notes: input.notes ?? null,
        updatedBy,
      }),
    )
    .onDuplicateKeyUpdate({
      set: {
        updatedBy,
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.promisedPaymentDate !== undefined
          ? { promisedPaymentDate: input.promisedPaymentDate }
          : {}),
        ...(input.paymentMethod !== undefined
          ? { paymentMethod: input.paymentMethod }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
}
