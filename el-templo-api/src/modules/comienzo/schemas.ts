/**
 * El comienzo (fase 222.1, plan 04): schemas JSON de las rutas del alumno.
 *
 * Fastify descarta de la respuesta todo campo no declarado: el estado que ve la
 * app tiene que estar entero acá (los 7 campos de `ComienzoState`, sin ids). El
 * cuerpo de la lectura solo acepta `skipMusculos`: con `additionalProperties:
 * false` Ajv quita cualquier otro campo (un `userId` no llega al handler).
 */
import { COMIENZO_SECTION_COUNT } from "./rules";

/** Los 7 campos de `ComienzoState`, todos requeridos. */
export const comienzoStateSchema = {
  type: "object",
  required: [
    "eligible",
    "readCount",
    "current",
    "currentReady",
    "completed",
    "closed",
    "auraAmount",
  ],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    readCount: { type: "integer", minimum: 0, maximum: COMIENZO_SECTION_COUNT },
    current: { type: ["integer", "null"] },
    currentReady: { type: "boolean" },
    completed: { type: "boolean" },
    closed: { type: "boolean" },
    auraAmount: { type: ["integer", "null"] },
  },
} as const;

/** `GET /state`. */
export const getComienzoStateSchema = {
  response: { 200: comienzoStateSchema },
} as const;

/** `POST /sections/:section/read`: la sección sale de la URL (entero de 1 a 7). */
export const postComienzoReadSchema = {
  params: {
    type: "object",
    required: ["section"],
    additionalProperties: false,
    properties: {
      section: {
        type: "integer",
        minimum: 1,
        maximum: COMIENZO_SECTION_COUNT,
      },
    },
  },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      skipMusculos: { type: "boolean" },
    },
  },
  response: { 200: comienzoStateSchema },
} as const;

/** `POST /close`: sin cuerpo. */
export const postComienzoCloseSchema = {
  response: { 200: comienzoStateSchema },
} as const;

export interface ComienzoReadParams {
  section: number;
}

export interface ComienzoReadBody {
  skipMusculos?: boolean;
}
