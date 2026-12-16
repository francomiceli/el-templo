// Module: camino — rutas del alumno de Tu camino nuevo (fase 228, plan 07)
//
// Registradas bajo `/api/members/camino`:
//   GET  /state                  el estado de la tarjeta (`CaminoState`)
//   POST /steps/:step/complete   completa el ping pong 1 a 7 (objetivo en el 1, dolor en el 3)
//   POST /steps/:step/skip       saltea el ping pong (no frena el siguiente)
//   POST /splash/shown           el alumno vio el splash (se marca una sola vez)
//   POST /events                 registro por pantalla, en lotes de hasta 20
//   GET  /catalog                rutas y formatos de El método del gimnasio (solo lectura, plan 26)
//
// El servidor decide todo (reglas en `rules.ts`, servicio en `service.ts`): la app solo dibuja
// lo que manda. Códigos: 404 si el alumno no tiene el camino, 409 si el paso todavía no está
// habilitado, 400 por parámetros o cuerpo inválidos.
//
// Privacidad y seguridad: ninguna ruta acepta un id de persona ni de gimnasio. El `userId` y el
// rol salen SIEMPRE de `request.user` y el gimnasio del `scope`; Ajv quita del cuerpo cualquier
// campo que el schema no declare.
//
// Eventos: el registro nunca debe frenar a la app. Un cuerpo inválido da 400 (lo corta el schema),
// pero un error al guardar se registra en el log y se responde 204 igual.
//
// Topes: por IP en `config.rateLimit` y por usuario en el `preHandler` (el Wi-Fi de la sede es
// compartido).

import type { FastifyPluginAsync } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import { getCaminoCatalog } from "./catalog-service";
import { recordCaminoEvents } from "./events-service";
import {
  getCaminoCatalogSchema,
  getCaminoStateSchema,
  postCaminoCompleteSchema,
  postCaminoEventsSchema,
  postCaminoSkipSchema,
  postCaminoSplashShownSchema,
  type CaminoCompleteBody,
  type CaminoEventsBody,
  type CaminoStepParams,
} from "./schemas";
import {
  completeCaminoStep,
  getCaminoState,
  markCaminoSplashShown,
  skipCaminoStep,
} from "./service";

export const caminoMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  /** El alumno del token: nunca del cuerpo ni de la URL. */
  const viewerOf = (request: { user: { userId: number; role: string } }) => ({
    userId: request.user.userId,
    role: request.user.role,
  });

  const writeLimits = (name: string) => ({
    config: { rateLimit: RATE_LIMITS.caminoWrite },
    preHandler: perUserRateLimit(fastify, RATE_LIMITS.caminoWritePerUser, name),
  });

  // GET /state — el estado de la tarjeta. No elegible: los 7 pasos bloqueados.
  fastify.get(
    "/state",
    { schema: getCaminoStateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.state");
        return await getCaminoState(
          fastify.db,
          ctx,
          viewerOf(request),
          request.log,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "camino.member.state");
      }
    },
  );

  // GET /catalog — rutas y formatos de El método. Solo lectura, no depende del encendido.
  fastify.get(
    "/catalog",
    { schema: getCaminoCatalogSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.catalog");
        return await getCaminoCatalog(fastify.db, ctx);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "camino.member.catalog");
      }
    },
  );

  // POST /steps/:step/complete — 404 sin el camino, 409 si el paso no está habilitado.
  fastify.post<{
    Params: CaminoStepParams;
    Body: CaminoCompleteBody | undefined;
  }>(
    "/steps/:step/complete",
    { schema: postCaminoCompleteSchema, ...writeLimits("camino-write") },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.complete");
        return await completeCaminoStep(
          fastify.db,
          ctx,
          viewerOf(request),
          request.params.step,
          request.body ?? {},
          request.log,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "camino.member.complete");
      }
    },
  );

  // POST /steps/:step/skip — saltear no frena el siguiente paso (F-02).
  fastify.post<{ Params: CaminoStepParams }>(
    "/steps/:step/skip",
    { schema: postCaminoSkipSchema, ...writeLimits("camino-write") },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.skip");
        return await skipCaminoStep(
          fastify.db,
          ctx,
          viewerOf(request),
          request.params.step,
          new Date(),
          request.log,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "camino.member.skip");
      }
    },
  );

  // POST /splash/shown — el splash se ofrece una sola vez (T-10). 404 si no está en el camino nuevo.
  fastify.post(
    "/splash/shown",
    { schema: postCaminoSplashShownSchema, ...writeLimits("camino-write") },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.splash");
        return await markCaminoSplashShown(
          fastify.db,
          ctx,
          viewerOf(request),
          new Date(),
          request.log,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "camino.member.splash");
      }
    },
  );

  // POST /events — lote de hasta 20 eventos. 204 siempre que el cuerpo sea válido.
  fastify.post<{ Body: CaminoEventsBody }>(
    "/events",
    {
      schema: postCaminoEventsSchema,
      config: { rateLimit: RATE_LIMITS.caminoEvents },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.caminoEventsPerUser,
        "camino-events",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "camino.member.events");
        await recordCaminoEvents(
          fastify.db,
          ctx,
          viewerOf(request).userId,
          request.body.events,
        );
      } catch (err: unknown) {
        // El registro nunca frena a la app: se anota y se responde igual.
        request.log.warn({ err }, "camino.member.events: no se pudo guardar");
      }
      return reply.status(204).send();
    },
  );
};
