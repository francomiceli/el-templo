// Module: aura — clave opaca de una fila del Olimpo (desglose, 2026-12-08)
/**
 * El Olimpo nunca manda ids de usuario. Para pedir el desglose de la fila que se
 * tocó, cada fila lleva una clave opaca: un HMAC del alumno atado al gimnasio, a
 * la tabla y al primer día del período.
 *
 * - No se puede revertir ni fabricar: sin el secreto del servidor, de la clave no
 *   sale un id, y nadie puede armar la de una persona que el servidor no le mostró.
 * - No es un identificador estable: cambia con la tabla y con el período. La
 *   misma persona tiene otra clave la semana siguiente.
 * - El servidor no la "abre": vuelve a armar la lista de ese período y busca la
 *   fila cuya clave coincide. Quien ya no figura (se ocultó, quedó sin plan) no
 *   tiene desglose, aunque la clave sea vieja y válida.
 *
 * Mismo secreto que `shared/qr-token.ts` (`JWT_SECRET`), con un prefijo propio
 * para que la firma no sirva en otro contexto.
 */
import { createHmac, timingSafeEqual } from "crypto";

/** 16 bytes en base64url. */
const REF_BYTES = 16;
export const OLIMPO_ROW_REF_PATTERN = "^[A-Za-z0-9_-]{22}$";

export interface OlimpoRowRefInput {
  tenantId: number;
  userId: number;
  /** Clave de la tabla (`semana`, `mes`, …). */
  tableKey: string;
  /** Primer día del período, "YYYY-MM-DD". */
  periodStart: string;
}

export function olimpoRowRef(input: OlimpoRowRefInput): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is required for Olimpo row refs");
  }
  return createHmac("sha256", secret)
    .update(
      `olimpo-row|${input.tenantId}|${input.userId}|${input.tableKey}|${input.periodStart}`,
    )
    .digest()
    .subarray(0, REF_BYTES)
    .toString("base64url");
}

/** Comparación en tiempo constante (`timingSafeEqual` exige el mismo largo). */
export function olimpoRowRefMatches(
  input: OlimpoRowRefInput,
  provided: string,
): boolean {
  const expected = Buffer.from(olimpoRowRef(input));
  const given = Buffer.from(provided);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
