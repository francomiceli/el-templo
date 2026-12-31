// Módulo: exercises-3d — schemas de request/response (revisión de ejercicios 3D).

const reviewSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    exerciseKey: { type: "string" },
    revision: { type: "integer" },
    verdict: { type: "string", enum: ["pass", "fail"] },
    comment: { type: ["string", "null"] },
    reviewerUserId: { type: "integer" },
    reviewerName: { type: "string" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

export const listReviewsSchema = {
  response: {
    200: {
      type: "object",
      properties: {
        reviews: { type: "array", items: reviewSchema },
      },
    },
  },
} as const;

const saveReviewBodySchema = {
  type: "object",
  required: ["exerciseKey", "revision", "verdict"],
  additionalProperties: false,
  properties: {
    // `pattern`: una clave de puros espacios quedaría vacía después del trim.
    exerciseKey: {
      type: "string",
      minLength: 1,
      maxLength: 191,
      pattern: "\\S",
    },
    // El techo es el de la columna INT: más grande sería un 500 de MySQL.
    revision: { type: "integer", minimum: 1, maximum: 2147483647 },
    verdict: { type: "string", enum: ["pass", "fail"] },
    comment: { type: ["string", "null"], maxLength: 1000 },
  },
} as const;

/** Claves aceptadas en el body (el resto se rechaza con 400 en la ruta). */
export const SAVE_REVIEW_BODY_KEYS = Object.keys(
  saveReviewBodySchema.properties,
);

export const saveReviewSchema = {
  body: saveReviewBodySchema,
  response: {
    200: {
      type: "object",
      properties: { review: reviewSchema },
    },
  },
} as const;
