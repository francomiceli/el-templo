// Módulo: referrals — schemas de las rutas públicas de la invitación (fase 224).
//
// Solo params y body. Sin schema de respuesta: la unión de estados de
// `PublicInvitation` se serializa tal cual y el servicio ya elige columnas
// explícitas (nunca devuelve apellido, id ni cupo).
export const publicInvitationParamsSchema = {
  type: "object",
  required: ["code"],
  additionalProperties: false,
  properties: {
    code: {
      type: "string",
      minLength: 1,
      maxLength: 24,
      pattern: "^[A-Za-z0-9-]+$",
    },
  },
} as const;

export const publicInvitationOpenBodySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    kind: { type: "string", maxLength: 20 },
    ref: { type: "integer" },
  },
} as const;

export interface PublicInvitationParams {
  code: string;
}

export interface PublicInvitationOpenBody {
  kind?: string;
  ref?: number;
}
