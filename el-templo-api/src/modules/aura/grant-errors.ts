// Module: aura — errores con código del Aura que da el gimnasio (2026-12-08)
//
// `handleServiceError` descarta el `code` de un `AppError`, así que los rechazos
// salen por `sendGrantError`, que lo conserva (misma idea que `sendGiftError`).
// `AURA_GRANT_ALUMNOS_INVALIDOS` suma los ids rechazados para que el admin sepa
// a quién sacar de la lista.

import type { FastifyBaseLogger, FastifyReply } from "fastify";
import { AppError } from "../shared/errors";
import { handleServiceError } from "../shared/error-handler";

export const GRANT_ERROR_CODES = [
  "AURA_GRANT_ALUMNOS_INVALIDOS",
  "AURA_GRANT_NO_ENCONTRADA",
  "AURA_GRANT_YA_ANULADA",
] as const;

export type GrantErrorCode = (typeof GRANT_ERROR_CODES)[number];

const GRANT_ERROR_TABLE: Record<
  GrantErrorCode,
  { statusCode: number; label: string; message: string }
> = {
  AURA_GRANT_ALUMNOS_INVALIDOS: {
    statusCode: 400,
    label: "Solicitud invalida",
    message: "Hay alumnos que no existen o no están activos.",
  },
  AURA_GRANT_NO_ENCONTRADA: {
    statusCode: 404,
    label: "No encontrado",
    message: "No encontramos esa entrega de Aura.",
  },
  AURA_GRANT_YA_ANULADA: {
    statusCode: 409,
    label: "Conflicto",
    message: "Esa Aura ya estaba anulada.",
  },
};

export class GrantError extends AppError {
  declare readonly code: GrantErrorCode;
  /** Ids de los alumnos rechazados (solo `AURA_GRANT_ALUMNOS_INVALIDOS`). */
  readonly memberIds: number[];

  constructor(code: GrantErrorCode, memberIds: number[] = []) {
    super(
      GRANT_ERROR_TABLE[code].message,
      GRANT_ERROR_TABLE[code].statusCode,
      code,
    );
    this.name = "GrantError";
    this.memberIds = memberIds;
    Object.setPrototypeOf(this, GrantError.prototype);
  }
}

/** Responde un error del servicio; el resto va a `handleServiceError`. */
export function sendGrantError(
  err: unknown,
  reply: FastifyReply,
  log: FastifyBaseLogger,
  context: string,
): void {
  if (reply.sent) return;
  if (err instanceof GrantError) {
    reply.code(err.statusCode).send({
      error: GRANT_ERROR_TABLE[err.code].label,
      message: err.message,
      code: err.code,
      ...(err.memberIds.length > 0 ? { memberIds: err.memberIds } : {}),
    });
    return;
  }
  handleServiceError(err, reply, log, context);
}
