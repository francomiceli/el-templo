// Module: aura
//
// JSON Schemas de las rutas del Aura que da el gimnasio (2026-12-08):
//   POST /api/admin/aura/grants                   dar Aura a uno o varios alumnos
//   GET  /api/admin/aura/grants                   historial de entregas
//   POST /api/admin/aura/grants/:batchKey/void    anular (todas o algunos alumnos)
//
// El motivo se recorta y se mide DESPUÉS del schema (en la ruta): acá solo un
// tope de entrada para no recibir cuerpos enormes.
import {
  GRANT_MAX_AMOUNT,
  GRANT_MAX_MEMBERS,
  GRANT_MIN_AMOUNT,
  GRANT_MIN_MEMBERS,
} from "./grant-rules";

export interface CreateGrantBody {
  memberIds: number[];
  amount: number;
  reason: string;
}

export interface GrantsListQuery {
  limit?: number;
}

export interface VoidGrantParams {
  batchKey: string;
}

export interface VoidGrantBody {
  memberIds?: number[];
}

export const createGrantSchema = {
  body: {
    type: "object",
    required: ["memberIds", "amount", "reason"],
    additionalProperties: false,
    properties: {
      memberIds: {
        type: "array",
        minItems: GRANT_MIN_MEMBERS,
        maxItems: GRANT_MAX_MEMBERS,
        items: { type: "integer", minimum: 1 },
      },
      amount: {
        type: "integer",
        minimum: GRANT_MIN_AMOUNT,
        maximum: GRANT_MAX_AMOUNT,
      },
      reason: { type: "string", maxLength: 1000 },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["batchKey", "count", "amount"],
      additionalProperties: false,
      properties: {
        batchKey: { type: "string" },
        count: { type: "integer" },
        amount: { type: "integer" },
      },
    },
  },
} as const;

export const listGrantsSchema = {
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 100 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["items"],
      additionalProperties: false,
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            required: [
              "batchKey",
              "createdAt",
              "amount",
              "reason",
              "grantedBy",
              "recipients",
            ],
            additionalProperties: false,
            properties: {
              batchKey: { type: "string" },
              createdAt: { type: "string" },
              amount: { type: "integer" },
              reason: { type: "string" },
              grantedBy: {
                type: ["object", "null"],
                additionalProperties: false,
                properties: {
                  id: { type: "integer" },
                  name: { type: "string" },
                },
              },
              recipients: {
                type: "array",
                items: {
                  type: "object",
                  required: ["grantId", "userId", "name", "status"],
                  additionalProperties: false,
                  properties: {
                    grantId: { type: "integer" },
                    userId: { type: "integer" },
                    name: { type: "string" },
                    status: { type: "string", enum: ["vigente", "anulado"] },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

export const voidGrantSchema = {
  params: {
    type: "object",
    required: ["batchKey"],
    properties: { batchKey: { type: "string", minLength: 36, maxLength: 36 } },
  },
  body: {
    type: ["object", "null"],
    additionalProperties: false,
    properties: {
      memberIds: {
        type: "array",
        minItems: 1,
        maxItems: GRANT_MAX_MEMBERS,
        items: { type: "integer", minimum: 1 },
      },
    },
  },
} as const;
