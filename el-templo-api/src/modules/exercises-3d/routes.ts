/**
 * Exercises 3D API Routes
 *
 * Revisión de los ejercicios con cuerpo 3D: cada revisor marca pasa / no pasa,
 * con comentario opcional.
 *   - GET /api/admin/exercises-3d/reviews: las de todos los revisores.
 *   - PUT /api/admin/exercises-3d/reviews: guarda o actualiza la mía.
 *
 * Quién revisa lo decide `canReviewExercises3d` (owner, admin y los profes
 * planificadores), para las dos rutas.
 */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { handleServiceError } from "../shared/error-handler";
import { attachCountryScope } from "../shared/country-scope";
import { canReviewExercises3d } from "../shared/permissions";
import { assertTenant } from "../shared/tenant";
import { rejectUnknownBodyKeys } from "../referrals/invitation-schemas";
import {
  listReviewsSchema,
  saveReviewSchema,
  SAVE_REVIEW_BODY_KEYS,
} from "./schemas";
import { Exercise3dReviewService, type SaveReviewInput } from "./service";

/** Responde 403 y devuelve `true` si el usuario no es revisor. */
function rechazarSiNoRevisa(
  request: FastifyRequest,
  reply: FastifyReply,
): boolean {
  const { role, email } = request.user;
  if (canReviewExercises3d({ role, email })) return false;
  reply.code(403).send({
    error: "Acceso denegado",
    message: "Acceso requerido",
  });
  return true;
}

export const exercises3dRoutes: FastifyPluginAsync = async (fastify) => {
  const service = new Exercise3dReviewService(fastify.db, fastify.log);

  fastify.get(
    "/admin/exercises-3d/reviews",
    { onRequest: [fastify.authenticate], schema: listReviewsSchema },
    async (request, reply) => {
      if (rechazarSiNoRevisa(request, reply)) return reply;

      try {
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(request.scope, "exercises3d.listReviews");
        return { reviews: await service.listReviews(ctx) };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "listExercise3dReviews");
      }
    },
  );

  fastify.put<{ Body: SaveReviewInput }>(
    "/admin/exercises-3d/reviews",
    {
      onRequest: [fastify.authenticate],
      // Ajv (removeAdditional) borraría las claves extra en silencio: acá van 400.
      preValidation: [rejectUnknownBodyKeys(SAVE_REVIEW_BODY_KEYS)],
      schema: saveReviewSchema,
    },
    async (request, reply) => {
      if (rechazarSiNoRevisa(request, reply)) return reply;

      try {
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(request.scope, "exercises3d.saveReview");
        const review = await service.saveReview(
          ctx,
          request.user.userId,
          request.body,
        );
        return { review };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "saveExercise3dReview");
      }
    },
  );
};
