// Module: share — rutas del alumno (fase 223, plan 06)
//
// Registradas bajo `/api/members/share`:
//   GET  /context   lo que la app necesita para armar una pieza
//   GET  /year      los hechos del resumen del año (fase 225)
//   GET  /period   la última semana y el último mes cerrados para Ágora (fase 227)
//   GET  /achievements  las cuatro medallitas de «Mis hazañas» (fase 226)
//   POST /events    se presentó, se abrió, tocó Compartir, a qué app fue
//
// El servidor decide todo (D-20 menores fuera, D-22/D-31 Aura una vez por pieza,
// D-32 el link, D-13/D-14 grupo de prueba con la invitación para todos). Ninguna ruta acepta un id de persona ni un monto: el alumno y el
// rol salen SIEMPRE de `request.user`.
//
// Topes: por IP en `config.rateLimit` y, en los eventos, por usuario en el
// `preHandler` (el Wi-Fi de la sede es compartido).

import type { FastifyPluginAsync } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { BadRequestError } from "../shared/errors";
import { handleServiceError } from "../shared/error-handler";
import { isModuleEnabled } from "../shared/module-flags";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { RATE_LIMITS } from "../shared/rate-limits";
import { assertTenant } from "../shared/tenant";
import { withoutSharing } from "./achievement-rules";
import { loadAchievementFacts } from "./achievement-summary";
import { isShareEnabledFor, readShareAccess } from "./access";
import {
  getShareAchievementsSchema,
  getShareContextSchema,
  getSharePeriodSchema,
  getShareYearSchema,
  postShareEventSchema,
  type ShareContextQuery,
  type ShareEventBody,
} from "./schemas";
import { loadSharePeriodView } from "./period-view";
import {
  getShareContext,
  recordShareEvent,
  resolveSharingViewer,
  type ShareEventName,
} from "./service";
import { readYearSharedRefs, withSharedFlag } from "./year-shared";
import { branchToday, loadYearSummary } from "./year-summary";
import {
  COMMUNITY_USE,
  type CommunityPlainEvent,
} from "../community-usage/events";
import { recordCommunityUse } from "../community-usage/record-use";

// Qué paso de compartir se mide como uso de comunidad (fase 230). `shared_result`
// va en null: es el aviso de a qué app fue, llega después de `shared` y contarlo
// duplicaría el mismo compartir.
const SHARE_USE_EVENT: Record<ShareEventName, CommunityPlainEvent | null> = {
  presented: COMMUNITY_USE.sharePresented,
  opened: COMMUNITY_USE.shareOpened,
  shared: COMMUNITY_USE.shareShared,
  shared_result: null,
};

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

  // GET /year — los hechos de «Mi 2026 en El Templo», calculados al vuelo. Quien no es un alumno
  // adulto, o no es de la prueba mientras dura (D-13), recibe `{ eligible: false }` sin ningún dato
  // (D-14 de la 225). Ningún parámetro: el alumno y el rol salen de `request.user`.
  fastify.get(
    "/year",
    {
      schema: getShareYearSchema,
      config: { rateLimit: RATE_LIMITS.shareYear },
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "share.member.year");
        const requester = {
          userId: request.user.userId,
          role: request.user.role,
        };
        const viewer = await resolveSharingViewer(
          fastify.db,
          ctx,
          requester,
          "year",
        );
        if (viewer === null) return { eligible: false };
        const today = await branchToday(fastify.db, ctx, requester.userId);
        const facts = await loadYearSummary(
          fastify.db,
          ctx,
          requester.userId,
          today,
        );
        // Cada tarjeta dice si ya se compartió (la entrada de Mi Templo las pinta doradas). Sin
        // tarjetas (bienvenida) no hay nada que marcar y la consulta no se hace.
        const sharedRefs =
          facts.cards.length > 0
            ? await readYearSharedRefs(fastify.db, ctx, requester.userId)
            : new Set<number>();
        return {
          eligible: true,
          ...facts,
          cards: withSharedFlag(facts.cards, sharedRefs),
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.member.year");
      }
    },
  );

  // GET /period — la última semana cerrada y el último mes cerrado para la tarjeta de Ágora
  // (D-09). El mes sigue viniendo todo el mes siguiente aunque el aviso ya no salte (D-10); un
  // período por debajo del mínimo viene `null` (D-04, D-11) y uno ya compartido sigue viniendo
  // con `shared: true`. Quien no es un alumno adulto, o no es de la prueba mientras dura (D-13),
  // recibe `{ eligible: false }` sin ningún dato. Un error leyendo el acceso propaga (500), como
  // en `/year`: nunca se toma como abierto. Ningún parámetro: el alumno sale de `request.user`.
  fastify.get(
    "/period",
    {
      schema: getSharePeriodSchema,
      config: { rateLimit: RATE_LIMITS.sharePeriod },
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "share.member.period");
        const requester = {
          userId: request.user.userId,
          role: request.user.role,
        };
        const viewer = await resolveSharingViewer(
          fastify.db,
          ctx,
          requester,
          "week",
        );
        if (viewer === null) return { eligible: false };
        const gamification = await isModuleEnabled(
          ctx.tenantId,
          "templo-gamification",
          fastify.db,
        );
        const view = await loadSharePeriodView(
          fastify.db,
          ctx,
          requester.userId,
          gamification,
        );
        return { eligible: true, ...view };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.member.period");
      }
    },
  );

  // GET /achievements — las cuatro medallitas del alumno (antigüedad, sesiones, especiales, podio),
  // ganadas o no, solo con hechos: los textos viven en la app (D-14). Quien no es alumno recibe
  // `{ eligible: false }` sin ningún dato. Un menor SÍ ve sus monedas (D-20) pero sin nada para
  // compartir ni para avisar; lo mismo quien no es de la prueba mientras dura (D-13): ve sus
  // monedas, `canShare: false` y sin `shareRef`. Un error leyendo el acceso se toma como «sin
  // acceso» (sigue viendo las monedas). Ningún parámetro: el alumno y el gimnasio salen del token.
  fastify.get(
    "/achievements",
    {
      schema: getShareAchievementsSchema,
      config: { rateLimit: RATE_LIMITS.shareAchievements },
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "share.member.achievements");
        if (request.user.role !== "member") return { eligible: false };
        const facts = await loadAchievementFacts(
          fastify.db,
          ctx,
          request.user.userId,
        );
        if (facts === null) return { eligible: false };
        let canShare = false;
        if (!facts.minor) {
          try {
            const access = await readShareAccess(fastify.db, ctx);
            canShare = isShareEnabledFor(access, request.user.userId);
          } catch (accessErr: unknown) {
            request.log.warn(
              { err: accessErr },
              "share.member.achievements: no se pudo leer el acceso, se toma como cerrado",
            );
          }
        }
        return {
          eligible: true,
          canShare,
          podiumsEnabled: facts.gamification,
          auraPerShare: facts.auraPerShare,
          today: facts.today,
          medals: canShare ? facts.medals : withoutSharing(facts.medals),
        };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "share.member.achievements",
        );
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
        const { kind, ref, event, target, media, background } = request.body;
        const r = await recordShareEvent(fastify.db, request.log, ctx, viewer, {
          kind,
          ref,
          event,
          target,
          media,
          background,
        });
        // Solo tras responder bien: el paso de compartir (fase 230). No lanza.
        const useEvent = SHARE_USE_EVENT[event];
        if (useEvent !== null) {
          await recordCommunityUse(
            fastify.db,
            ctx,
            request.log,
            request.user.userId,
            { event: useEvent },
          );
        }
        return r;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.member.events");
      }
    },
  );
};
