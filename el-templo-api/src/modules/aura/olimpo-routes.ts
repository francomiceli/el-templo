// Module: aura — olimpo-routes (fase 221, plan 04, COM-01 a COM-05)
//
// `GET /api/members/aura/olimpo`: la tabla del Olimpo ya ordenada, con su puesto,
// el corte y el puesto propio de quien pide.
//
// Privacidad: la ruta NO acepta ningún id de usuario. El `userId` sale SIEMPRE del
// token. Quién ve el Olimpo y qué sedes puede elegir lo decide el servidor
// (`OlimpoService`): quien no puede verlo no recibe ningún nombre.
//
// `GET /api/members/aura/olimpo/desglose` (2026-12-08): de dónde salió el Aura de
// la fila que se tocó, agrupada por tipo. La fila se nombra con la clave opaca
// que vino en la lista (`ref`), nunca con un id. La respuesta trae solo números y
// textos de grupo: ni quién regaló ni el motivo de un regalo entre personas.
//
// Topes: por IP (`config.rateLimit`, Wi-Fi compartido en la sede) y por usuario
// (`preHandler`), porque la respuesta trae nombres y fotos de varias personas.
import type { FastifyPluginAsync } from "fastify";
import { COMMUNITY_USE } from "../community-usage/events";
import { recordCommunityUse } from "../community-usage/record-use";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import { isOlimpoCoverRequest } from "./olimpo-cover";
import { OlimpoService } from "./olimpo-service";
import {
  olimpoBreakdownSchema,
  olimpoSchema,
  type OlimpoBreakdownQuery,
  type OlimpoQuery,
} from "./olimpo-schemas";

export const auraOlimpoRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  const service = new OlimpoService(fastify);

  fastify.get<{ Querystring: OlimpoQuery }>(
    "/olimpo",
    {
      schema: olimpoSchema,
      config: { rateLimit: RATE_LIMITS.olimpo },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.olimpoPerUser,
        "aura-olimpo",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "aura.member.olimpo");
        const isCover = isOlimpoCoverRequest(request.query);
        const board = await service.getBoard(
          ctx,
          request.user.userId,
          request.query,
        );
        // Solo tras responder bien y fuera de la portada (fase 230). No lanza.
        if (!isCover) {
          await recordCommunityUse(
            fastify.db,
            ctx,
            request.log,
            request.user.userId,
            { event: COMMUNITY_USE.olimpoDetail },
          );
        }
        return board;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "aura.member.olimpo");
      }
    },
  );

  fastify.get<{ Querystring: OlimpoBreakdownQuery }>(
    "/olimpo/desglose",
    {
      schema: olimpoBreakdownSchema,
      config: { rateLimit: RATE_LIMITS.olimpo },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.olimpoPerUser,
        "aura-olimpo-desglose",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "aura.member.olimpo.desglose");
        const breakdown = await service.getBreakdown(
          ctx,
          request.user.userId,
          request.query,
        );
        // Solo tras responder bien: tocar una fila (fase 230). No lanza.
        await recordCommunityUse(
          fastify.db,
          ctx,
          request.log,
          request.user.userId,
          { event: COMMUNITY_USE.olimpoBreakdown },
        );
        return breakdown;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "aura.member.olimpo.desglose",
        );
      }
    },
  );
};

export default auraOlimpoRoutes;
