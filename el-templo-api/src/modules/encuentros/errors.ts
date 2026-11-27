// Module: encuentros — errores con código (fase 219, plan 02)
//
// `handleServiceError` descarta el `code` de un `AppError`, así que los rechazos
// del alumno salen por `sendEncuentroError`, que lo conserva en la respuesta
// (misma idea que `sendGiftError` de la 215). La app decide el texto por el
// `code`, no por el `message`.
//
// - Un encuentro ajeno, no convocado a la sede de quien mira o cancelado sin
//   inscripción viva responde 404 `ENCUENTRO_NO_ENCONTRADO`: no revela que existe.
// - Ningún mensaje lleva datos de otras personas.

import type { FastifyBaseLogger, FastifyReply } from "fastify";
import { AppError } from "../shared/errors";
import { handleServiceError } from "../shared/error-handler";

/** Códigos estables que la app reconoce (contrato de la fase 219). */
export const ENCUENTRO_ERROR_CODES = [
  "ENCUENTRO_NO_ENCONTRADO",
  "ENCUENTRO_NO_HABILITADO",
  "ENCUENTRO_EMPEZADO",
  "ENCUENTRO_LLENO",
  "ENCUENTRO_CANCELADO",
  "ENCUENTRO_RESERVABLE",
] as const;

export type EncuentroErrorCode = (typeof ENCUENTRO_ERROR_CODES)[number];

/** Status HTTP, etiqueta y mensaje corto en español de cada código. */
const ENCUENTRO_ERROR_TABLE: Record<
  EncuentroErrorCode,
  { statusCode: number; label: string; message: string }
> = {
  ENCUENTRO_NO_ENCONTRADO: {
    statusCode: 404,
    label: "No encontrado",
    message: "Este encuentro ya no está disponible.",
  },
  ENCUENTRO_NO_HABILITADO: {
    statusCode: 403,
    label: "Acceso denegado",
    message: "Este encuentro es solo para alumnos activos.",
  },
  ENCUENTRO_EMPEZADO: {
    statusCode: 409,
    label: "Conflicto",
    message: "El encuentro ya empezó.",
  },
  ENCUENTRO_LLENO: {
    statusCode: 409,
    label: "Conflicto",
    message: "Se llenó justo. Podés anotarte en la lista de espera.",
  },
  ENCUENTRO_CANCELADO: {
    statusCode: 409,
    label: "Conflicto",
    message: "Este encuentro se canceló.",
  },
  ENCUENTRO_RESERVABLE: {
    statusCode: 409,
    label: "Conflicto",
    message: "Este encuentro se reserva desde Reservas.",
  },
};

export class EncuentroError extends AppError {
  declare readonly code: EncuentroErrorCode;

  constructor(code: EncuentroErrorCode) {
    super(
      ENCUENTRO_ERROR_TABLE[code].message,
      ENCUENTRO_ERROR_TABLE[code].statusCode,
      code,
    );
    this.name = "EncuentroError";
    Object.setPrototypeOf(this, EncuentroError.prototype);
  }
}

/** Cuerpo `{ error, message, code }` de la respuesta de un rechazo. */
export function encuentroErrorBody(err: EncuentroError): {
  error: string;
  message: string;
  code: EncuentroErrorCode;
} {
  return {
    error: ENCUENTRO_ERROR_TABLE[err.code].label,
    message: err.message,
    code: err.code,
  };
}

/**
 * Responde un error del servicio de encuentros. Los `EncuentroError` conservan
 * el `code`; todo lo demás va a `handleServiceError` (que loguea los 500).
 */
export function sendEncuentroError(
  err: unknown,
  reply: FastifyReply,
  log: FastifyBaseLogger,
  action: string,
): void {
  if (reply.sent) return;
  if (err instanceof EncuentroError) {
    reply.code(err.statusCode).send(encuentroErrorBody(err));
    return;
  }
  handleServiceError(err, reply, log, action);
}
