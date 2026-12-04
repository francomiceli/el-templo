// Module: comienzo — rutas del alumno (fase 222.1, plan 04)
//
// Registradas bajo `/api/members/comienzo`:
//   GET  /state                       el estado de la tarjeta (7 campos)
//   POST /sections/:section/read      lee la sección pendiente (1 a 7)
//   POST /close                       el alumno vio el cierre
//
// D-03: el servidor decide todo; la app solo dibuja lo que manda `ComienzoState`.
// D-04: una sección por vez, la siguiente se abre con una clase más. D-10: el
// +20 de Aura sale del servidor, una sola vez. DP-13: el avance es del alumno
// del token.
//
// Privacidad y seguridad: ninguna ruta acepta un id de persona. El `userId` y el
// rol salen SIEMPRE de `request.user`; el cuerpo solo admite `skipMusculos` y
// Ajv quita cualquier otro campo. Quien no es alumno (o no es elegible) recibe
// el estado vacío en `GET` y 404 en las escrituras.
//
// Topes: por IP en `config.rateLimit` y por usuario en el `preHandler` (el
// Wi-Fi de la sede es compartido).

import type { FastifyPluginAsync } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import {
  getComienzoStateSchema,
  postComienzoCloseSchema,
  postComienzoReadSchema,
  type ComienzoReadBody,
  type ComienzoReadParams,
} from "./schemas";
import {
  getComienzoState,
  markComienzoClosed,
  markComienzoSectionRead,
} from "./service";

export const comienzoMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  // GET /state — el estado de la tarjeta. No elegible: el estado vacío.
  fastify.get(
    "/state",
    { schema: getComienzoStateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "comienzo.member.state");
        const viewer = {
          userId: request.user.userId,
          role: request.user.role,
        };
        return await getComienzoState(fastify.db, ctx, viewer, request.log);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "comienzo.member.state");
      }
    },
  );

  // POST /sections/:section/read — lee la sección pendiente. 404 no elegible,
  // 409 adelantada o todavía no abierta.
  fastify.post<{
    Params: ComienzoReadParams;
    Body: ComienzoReadBody | undefined;
  }>(
    "/sections/:section/read",
    {
      schema: postComienzoReadSchema,
      config: { rateLimit: RATE_LIMITS.comienzoWrite },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.comienzoWritePerUser,
        "comienzo-write",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "comienzo.member.read");
        const viewer = {
          userId: request.user.userId,
          role: request.user.role,
        };
        return await markComienzoSectionRead(
          fastify.db,
          ctx,
          viewer,
          request.params.section,
          { skipMusculos: request.body?.skipMusculos === true },
          request.log,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "comienzo.member.read");
      }
    },
  );

  // POST /close — el alumno vio el cierre. 404 no elegible, 409 si no terminó.
  fastify.post(
    "/close",
    {
      schema: postComienzoCloseSchema,
      config: { rateLimit: RATE_LIMITS.comienzoWrite },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.comienzoWritePerUser,
        "comienzo-write",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "comienzo.member.close");
        const viewer = {
          userId: request.user.userId,
          role: request.user.role,
        };
        return await markComienzoClosed(fastify.db, ctx, viewer, request.log);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "comienzo.member.close");
      }
    },
  );
};
