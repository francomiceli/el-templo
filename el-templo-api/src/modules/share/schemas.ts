/**
 * La función de compartir (fase 223, plan 06): schemas JSON de las rutas del alumno.
 *
 * Fastify descarta de la respuesta todo campo no declarado: el contexto que ve la
 * app tiene que estar entero acá (las seis claves). Ninguna entrada acepta un id
 * de persona ni un monto de Aura: con `additionalProperties: false` Ajv quita
 * cualquier otro campo del cuerpo y de la query. El canal (`target`) es opcional y
 * solo admite caracteres de un identificador de app.
 */
import { PIECE_KINDS, type PieceKind } from "./types";
import { SHARE_EVENTS, type ShareEventName } from "./service";

const PIECE_REF_MAX = 99999999;

const kindProperty = { type: "string", enum: [...PIECE_KINDS] } as const;
const refProperty = {
  type: "integer",
  minimum: 0,
  maximum: PIECE_REF_MAX,
} as const;

/** Las seis claves del contexto, todas requeridas. */
export const shareContextResponseSchema = {
  type: "object",
  required: [
    "eligible",
    "code",
    "shareUrl",
    "instagramHandle",
    "accessesPerInvitation",
    "auraOffer",
  ],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    code: { type: ["string", "null"] },
    shareUrl: { type: ["string", "null"] },
    instagramHandle: { type: ["string", "null"] },
    accessesPerInvitation: { type: ["integer", "null"] },
    auraOffer: { type: ["integer", "null"] },
  },
} as const;

/** `GET /context`: `kind` y `ref` juntos o ninguno (lo comprueba la ruta). */
export const getShareContextSchema = {
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: { kind: kindProperty, ref: refProperty },
  },
  response: { 200: shareContextResponseSchema },
} as const;

/** `POST /events`. */
export const postShareEventSchema = {
  body: {
    type: "object",
    required: ["kind", "ref", "event"],
    additionalProperties: false,
    properties: {
      kind: kindProperty,
      ref: refProperty,
      event: { type: "string", enum: [...SHARE_EVENTS] },
      target: {
        type: "string",
        maxLength: 100,
        pattern: "^[A-Za-z0-9._:-]+$",
      },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["auraAwarded"],
      additionalProperties: false,
      properties: { auraAwarded: { type: "integer" } },
    },
  },
} as const;

export interface ShareContextQuery {
  kind?: PieceKind;
  ref?: number;
}

export interface ShareEventBody {
  kind: PieceKind;
  ref: number;
  event: ShareEventName;
  target?: string;
}
