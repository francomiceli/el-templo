// Module: encuentros — rutas del alumno (fase 219, plan 05)
//
// Registradas bajo `/api/members/encuentros`:
//   GET    /next           el próximo encuentro (tarjeta de Mi Templo)
//   GET    /unseen-count   cuántos encuentros nuevos de su país no vio (punto de Ágora)
//   POST   /seen           marca que entró a Ágora (apaga el punto)
//   GET    /upcoming       todos los próximos de su país (lista de Ágora)
//   GET    /past           los últimos encuentros que ya pasaron, con cuántos
//   GET    /:id            la página de un encuentro
//   GET    /:id/attendees  quiénes van (solo modo "Asisto")
//   POST   /:id/attend     "Asisto" (con `waitlist: true` pide la lista de espera)
//   DELETE /:id/attend     darse de baja
//
// Privacidad y seguridad (T-219-18): ninguna ruta acepta un id de usuario. El
// `userId` sale SIEMPRE de `request.user.userId`. Las reglas viven en
// `EncuentrosSignupService` y se revalidan en cada pedido; la app no decide nada.
// Los rechazos salen por `sendEncuentroError`, que conserva el `code`.
//
// Topes (DP-42): por IP en `config.rateLimit` y por usuario en el `preHandler`
// (el Wi-Fi de la sede es compartido). Frenan el vaivén de Aura "Asisto" y baja.

import type { FastifyPluginAsync } from "fastify";
import { COMMUNITY_USE } from "../community-usage/events";
import { recordCommunityUse } from "../community-usage/record-use";
import { attachCountryScope } from "../shared/country-scope";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import { listPastEncuentros } from "./agora-past";
import { markAgoraSeen, unseenEncuentroIds } from "./agora-seen";
import { recordEncuentroOpen } from "./encuentro-open";
import { sendEncuentroError } from "./errors";
import { EncuentrosMemberReadService } from "./member-read-service";
import { loadMemberViewer } from "./queries";
import {
  memberAttendSchema,
  memberAttendeesSchema,
  memberDetailSchema,
  memberLeaveSchema,
  memberNextSchema,
  memberPastSchema,
  memberSeenSchema,
  memberUnseenCountSchema,
  memberUpcomingSchema,
  type AdminIdParams,
  type AttendBody,
} from "./schemas";
import { EncuentrosSignupService } from "./signup-service";

export const encuentrosMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  const signup = new EncuentrosSignupService(fastify);
  const reader = new EncuentrosMemberReadService(fastify);

  // GET /next — el próximo encuentro (o `{ encuentro: null }`). Va ANTES de
  // `/:id` para que "next" no se lea como un id.
  fastify.get("/next", { schema: memberNextSchema }, async (request, reply) => {
    try {
      const ctx = assertTenant(request.scope, "encuentros.member.next");
      return await reader.getNext(ctx, request.user.userId);
    } catch (err: unknown) {
      sendEncuentroError(err, reply, request.log, "encuentros.member.next");
    }
  });

  // GET /unseen-count — cuántos encuentros nuevos del país no vio (221 D-24). Va
  // ANTES de `/:id`. Del equipo (no es alumno): 0. Sin nombres ni fotos.
  fastify.get(
    "/unseen-count",
    { schema: memberUnseenCountSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "encuentros.member.unseenCount",
        );
        const viewer = await loadMemberViewer(
          fastify.db,
          ctx,
          request.user.userId,
        );
        const ids = await unseenEncuentroIds(fastify.db, ctx, viewer);
        return { count: ids.size };
      } catch (err: unknown) {
        sendEncuentroError(
          err,
          reply,
          request.log,
          "encuentros.member.unseenCount",
        );
      }
    },
  );

  // POST /seen — el alumno entró a Ágora con la lista cargada: apaga el punto.
  // Sin cuerpo ni id: el usuario sale del token. Si no es alumno, no escribe.
  fastify.post(
    "/seen",
    {
      schema: memberSeenSchema,
      config: { rateLimit: RATE_LIMITS.encuentroAttend },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.encuentroAttendPerUser,
        "encuentro-seen",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.seen");
        const viewer = await loadMemberViewer(
          fastify.db,
          ctx,
          request.user.userId,
        );
        if (viewer) {
          await markAgoraSeen(fastify.db, ctx, viewer.userId);
        }
        return reply.code(204).send();
      } catch (err: unknown) {
        sendEncuentroError(err, reply, request.log, "encuentros.member.seen");
      }
    },
  );

  // GET /upcoming — todos los próximos encuentros del país de quien mira, cada
  // uno con el mismo objeto que `GET /:id` y si es nuevo (221 D-21, D-24). Va
  // ANTES de `/:id`. Lleva caras de varias personas: mismos topes que la lista de
  // quiénes van (por IP y por usuario). Del equipo: lista vacía.
  fastify.get(
    "/upcoming",
    {
      schema: memberUpcomingSchema,
      config: { rateLimit: RATE_LIMITS.attendees },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.attendeesPerUser,
        "encuentro-upcoming",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.upcoming");
        const upcoming = await reader.listUpcoming(ctx, request.user.userId);
        // Solo tras responder bien: entrar a Ágora (fase 230). No lanza.
        await recordCommunityUse(
          fastify.db,
          ctx,
          request.log,
          request.user.userId,
          { event: COMMUNITY_USE.agoraOpen },
        );
        return upcoming;
      } catch (err: unknown) {
        sendEncuentroError(
          err,
          reply,
          request.log,
          "encuentros.member.upcoming",
        );
      }
    },
  );

  // GET /past — los últimos encuentros que ya pasaron, con cuántos fueron o se
  // anotaron (221 D-25). Va ANTES de `/:id`. Solo números, ninguna persona. Del
  // equipo: lista vacía.
  fastify.get("/past", { schema: memberPastSchema }, async (request, reply) => {
    try {
      const ctx = assertTenant(request.scope, "encuentros.member.past");
      const viewer = await loadMemberViewer(
        fastify.db,
        ctx,
        request.user.userId,
      );
      return await listPastEncuentros(fastify.db, ctx, viewer);
    } catch (err: unknown) {
      sendEncuentroError(err, reply, request.log, "encuentros.member.past");
    }
  });

  // GET /:id — la página de un encuentro.
  fastify.get<{ Params: AdminIdParams }>(
    "/:id",
    { schema: memberDetailSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.detail");
        const detail = await reader.getDetail(
          ctx,
          request.user.userId,
          request.params.id,
        );
        // Solo tras responder bien: abrir el encuentro (fase 230). No lanza.
        await recordEncuentroOpen(
          fastify.db,
          ctx,
          request.log,
          request.user.userId,
          request.params.id,
        );
        return detail;
      } catch (err: unknown) {
        sendEncuentroError(err, reply, request.log, "encuentros.member.detail");
      }
    },
  );

  // GET /:id/attendees — quiénes van. Mismos topes que la lista de Reservas
  // (T-219-27): por IP y por usuario.
  fastify.get<{ Params: AdminIdParams }>(
    "/:id/attendees",
    {
      schema: memberAttendeesSchema,
      config: { rateLimit: RATE_LIMITS.attendees },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.attendeesPerUser,
        "encuentro-attendees",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.attendees");
        return await reader.getAttendees(
          ctx,
          request.user.userId,
          request.params.id,
        );
      } catch (err: unknown) {
        sendEncuentroError(
          err,
          reply,
          request.log,
          "encuentros.member.attendees",
        );
      }
    },
  );

  // POST /:id/attend — "Asisto". Idempotente.
  fastify.post<{ Params: AdminIdParams; Body: AttendBody | undefined }>(
    "/:id/attend",
    {
      schema: memberAttendSchema,
      config: { rateLimit: RATE_LIMITS.encuentroAttend },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.encuentroAttendPerUser,
        "encuentro-attend",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.attend");
        return await signup.attend(
          ctx,
          request.user.userId,
          request.params.id,
          { waitlist: request.body?.waitlist === true },
        );
      } catch (err: unknown) {
        sendEncuentroError(err, reply, request.log, "encuentros.member.attend");
      }
    },
  );

  // DELETE /:id/attend — darse de baja. Idempotente.
  fastify.delete<{ Params: AdminIdParams }>(
    "/:id/attend",
    {
      schema: memberLeaveSchema,
      config: { rateLimit: RATE_LIMITS.encuentroAttend },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.encuentroAttendPerUser,
        "encuentro-attend",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "encuentros.member.leave");
        return await signup.leave(ctx, request.user.userId, request.params.id);
      } catch (err: unknown) {
        sendEncuentroError(err, reply, request.log, "encuentros.member.leave");
      }
    },
  );
};

export default encuentrosMemberRoutes;
