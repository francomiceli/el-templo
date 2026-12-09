// Module: share — rutas del alumno (fase 223, plan 06)
//
// Registradas bajo `/api/members/share`:
//   GET  /context   lo que la app necesita para armar una pieza
//   POST /events    se presentó, se abrió, tocó Compartir, a qué app fue
//
// El servidor decide todo (D-20 menores fuera, D-22/D-31 Aura una vez por pieza,
// D-32 el link). Ninguna ruta acepta un id de persona ni un monto: el alumno y el
// rol salen SIEMPRE de `request.user`.
//
// Topes: por IP en `config.rateLimit` y, en los eventos, por usuario en el
// `preHandler` (el Wi-Fi de la sede es compartido).

import type { FastifyPluginAsync } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { BadRequestError } from "../shared/errors";
import { handleServiceError } from "../shared/error-handler";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import {
  getShareContextSchema,
  postShareEventSchema,
  type ShareContextQuery,
  type ShareEventBody,
} from "./schemas";
import { getShareContext, recordShareEvent } from "./service";

export const shareMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  // GET /context — sin pieza (ni kind ni ref) o con la pieza completa.
  fastify.get<{ Querystring: ShareContextQuery }>(
    "/context",
    {
      schema: getShareContextSchema,
      config: { rateLimit: RATE_LIMITS.shareContext },
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "share.member.context");
        const { kind, ref } = request.query;
        if ((kind === undefined) !== (ref === undefined)) {
          throw new BadRequestError("Indicá el tipo y la referencia juntos");
        }
        const viewer = {
          userId: request.user.userId,
          role: request.user.role,
        };
        const piece =
          kind !== undefined && ref !== undefined ? { kind, ref } : null;
        return await getShareContext(
          fastify.db,
          request.log,
          ctx,
          viewer,
          piece,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.member.context");
      }
    },
  );

  // POST /events — 403 si no es un alumno adulto, 400 si la pieza no existe.
  fastify.post<{ Body: ShareEventBody }>(
    "/events",
    {
      schema: postShareEventSchema,
      config: { rateLimit: RATE_LIMITS.shareEvents },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.shareEventsPerUser,
        "share-events",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "share.member.events");
        const viewer = {
          userId: request.user.userId,
          role: request.user.role,
        };
        const { kind, ref, event, target } = request.body;
        return await recordShareEvent(fastify.db, request.log, ctx, viewer, {
          kind,
          ref,
          event,
          target,
        });
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.member.events");
      }
    },
  );
};
