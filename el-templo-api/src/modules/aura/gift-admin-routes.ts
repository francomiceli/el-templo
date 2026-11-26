// Module: aura — gift-admin-routes (fase 215, plan 08)
//
// Rutas del staff para el regalo del profe, registradas en el módulo
// `templo-gamification` bajo `/api/admin/aura`:
//   POST /gifts          el profe da Aura a un alumno de su clase (D-15)
//   GET  /gift-settings  valor vigente del regalo del profe (D-11) y umbral del
//                        aviso al profe (D-11/D-12 de la 218)
//   PUT  /gift-settings  cambia el valor y/o el umbral (solo dueño y admin)
//   POST /gifts/:id/void anula un regalo vigente (dueño, admin y admin_sede;
//                        el admin_sede solo en sus sedes, D-20)
//   GET  /gifts          lista de regalos del período y medición de las últimas
//                        4 semanas (dueño, admin y admin_sede; D-20, D-21)
//   GET  /gifts/by-coach regalos vigentes de cada profe en una semana (mismo
//                        alcance que la lista; ajustes de la 215, ME-06)
//
// Roles (cada ruta con su propio chequeo, además del guard de staff):
//   - POST: solo profes (`isCoachLikeRole`). La sede sale de `request.scope`,
//     nunca del body.
//   - GET (settings y lista): dueño, admin y admin_sede. La lista se acota por
//     sede con `requireBranchAccess` (403 si la sede pedida no es del actor) y
//     `enforcedBranchIds` (el admin_sede sin `branchId` ve solo sus sedes).
//   - PUT: dueño y admin.
//
// Las reglas viven en `AuraGiftService` y `gift-settings.ts`; acá solo se
// controla el acceso y se arma la respuesta. Los rechazos del regalo salen por
// `sendGiftError` (conserva el `code`); el resto, por `handleServiceError`.
import { and, eq } from "drizzle-orm";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import * as schema from "../../db/schema";
import {
  enforcedBranchIds,
  requireBranchAccess,
} from "../shared/branch-access";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { attachCountryScope } from "../shared/country-scope";
import { BadRequestError } from "../shared/errors";
import { handleServiceError } from "../shared/error-handler";
import {
  ADMIN_ROLES,
  ADMIN_SEDE_ROLE,
  ALL_STAFF_ROLES,
  isCoachLikeRole,
} from "../shared/permissions";
import {
  assertTenant,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  giftsByCoach,
  listAdminGifts,
  weeklyGiftUsage,
} from "./gift-admin-queries";
import { GiftError, sendGiftError } from "./gift-errors";
import {
  getCoachGiftAmount,
  getCoachGiftWarnAfter,
  setCoachGiftAmount,
  setCoachGiftWarnAfter,
} from "./gift-settings";
import {
  adminGiftsByCoachSchema,
  adminGiftsListSchema,
  type AdminGiftsByCoachQuery,
  coachGiveGiftSchema,
  type AdminGiftsListQuery,
  getGiftSettingsSchema,
  putGiftSettingsSchema,
  type CoachGiveGiftBody,
  voidGiftSchema,
  type GiftSettingsBody,
} from "./gift-schemas";
import { AuraGiftService } from "./gift-service";
import { voidGift } from "./gift-void";

/** 403 con el cuerpo del regalo (`REGALO_SIN_PERMISO`). */
function denyGift(reply: FastifyReply): void {
  const err = new GiftError("REGALO_SIN_PERMISO");
  reply.code(err.statusCode).send({
    error: "Acceso denegado",
    message: err.message,
    code: err.code,
  });
}

const SETTINGS_READ_ROLES: readonly string[] = [
  ...ADMIN_ROLES,
  ADMIN_SEDE_ROLE,
];
const SETTINGS_WRITE_ROLES: readonly string[] = ADMIN_ROLES;
// Anular: dueño, admin y admin_sede (los profes y la recepción, no).
const VOID_ROLES: readonly string[] = [...ADMIN_ROLES, ADMIN_SEDE_ROLE];

export const auraGiftAdminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    if (!(ALL_STAFF_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de personal requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  const service = new AuraGiftService(fastify);

  /**
   * "Hoy" en la zona de la sede única (la filtrada o la única del admin_sede);
   * sin sede única, la del gimnasio por defecto.
   */
  async function resolveTodayLocal(
    ctx: TenantContext,
    branchIds: readonly number[] | undefined,
  ): Promise<string> {
    let timezone = DEFAULT_TENANT_TIMEZONE;
    if (branchIds !== undefined && branchIds.length === 1) {
      const [branch] = await fastify.db
        .select({ timezone: schema.branches.timezone })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx),
            eq(schema.branches.id, branchIds[0]),
          ),
        )
        .limit(1);
      timezone = branch?.timezone ?? DEFAULT_TENANT_TIMEZONE;
    }
    return todayInTz(timezone);
  }

  // POST /gifts — el profe da Aura. Responde 201 con el monto acreditado y
  // los regalos del profe en la sesión (D-12 de la 218).
  fastify.post<{ Body: CoachGiveGiftBody }>(
    "/gifts",
    { schema: coachGiveGiftSchema },
    async (request, reply) => {
      try {
        if (!isCoachLikeRole(request.user.role)) return denyGift(reply);
        const ctx = assertTenant(request.scope, "aura.admin.gift");
        const result = await service.giveCoachGift(
          ctx,
          {
            userId: request.user.userId,
            role: request.user.role,
            branchIds: request.scope.branchIds,
          },
          request.body,
        );
        return reply.code(201).send({
          amount: result.amount,
          giftsInSession: result.giftsInSession,
        });
      } catch (err: unknown) {
        sendGiftError(err, reply, request.log, "aura.admin.gift");
      }
    },
  );

  // POST /gifts/:id/void — anula un regalo vigente y descuenta lo recibido.
  // Fuera de las sedes del admin_sede responde 404 (no revela el regalo).
  fastify.post<{ Params: { id: number } }>(
    "/gifts/:id/void",
    { schema: voidGiftSchema },
    async (request, reply) => {
      try {
        if (!VOID_ROLES.includes(request.user.role)) return denyGift(reply);
        const ctx = assertTenant(request.scope, "aura.admin.gift.void");
        await voidGift(fastify.db, ctx, {
          giftId: request.params.id,
          voidedBy: request.user.userId,
          cause: "staff",
          allowedBranchIds: enforcedBranchIds(request.scope),
          log: request.log,
        });
        return reply.code(204).send();
      } catch (err: unknown) {
        sendGiftError(err, reply, request.log, "aura.admin.gift.void");
      }
    },
  );

  // GET /gifts — regalos del período y medición de las últimas 4 semanas.
  // "Hoy" y las semanas se miden con la zona de la sede filtrada (o la única
  // sede del actor); sin sede, con la del gimnasio por defecto.
  fastify.get<{ Querystring: AdminGiftsListQuery }>(
    "/gifts",
    {
      schema: adminGiftsListSchema,
      preHandler: requireBranchAccess({
        from: "query.branchId",
        optional: true,
      }),
    },
    async (request, reply) => {
      try {
        if (!SETTINGS_READ_ROLES.includes(request.user.role)) {
          return denyGift(reply);
        }
        const ctx = assertTenant(request.scope, "aura.admin.gift.list");
        const { branchId, days, includeVoided } = request.query;
        const branchIds =
          branchId !== undefined
            ? [branchId]
            : (enforcedBranchIds(request.scope) ?? undefined);

        const todayLocal = await resolveTodayLocal(ctx, branchIds);

        const [list, weeks] = await Promise.all([
          listAdminGifts(fastify.db, ctx, {
            branchIds,
            days,
            includeVoided,
            todayLocal,
          }),
          weeklyGiftUsage(fastify.db, ctx, { branchIds, todayLocal }),
        ]);
        return { items: list.items, truncated: list.truncated, weeks };
      } catch (err: unknown) {
        sendGiftError(err, reply, request.log, "aura.admin.gift.list");
      }
    },
  );

  // GET /gifts/by-coach — regalos vigentes de cada profe en una semana (ME-06).
  // Mismo alcance que la lista: dueño, admin y admin_sede; el admin_sede solo ve
  // sus sedes. `weeksBack` navega a las semanas anteriores (0 = la actual).
  fastify.get<{ Querystring: AdminGiftsByCoachQuery }>(
    "/gifts/by-coach",
    {
      schema: adminGiftsByCoachSchema,
      preHandler: requireBranchAccess({
        from: "query.branchId",
        optional: true,
      }),
    },
    async (request, reply) => {
      try {
        if (!SETTINGS_READ_ROLES.includes(request.user.role)) {
          return denyGift(reply);
        }
        const ctx = assertTenant(request.scope, "aura.admin.gift.byCoach");
        const { branchId, weeksBack } = request.query;
        const branchIds =
          branchId !== undefined
            ? [branchId]
            : (enforcedBranchIds(request.scope) ?? undefined);
        const todayLocal = await resolveTodayLocal(ctx, branchIds);
        // D-13 de la 218: el umbral vigente marca las sesiones con más regalos.
        const warnAfter = await getCoachGiftWarnAfter(
          fastify.db,
          ctx,
          request.log,
        );
        return await giftsByCoach(fastify.db, ctx, {
          branchIds,
          todayLocal,
          weeksBack,
          warnAfter,
        });
      } catch (err: unknown) {
        sendGiftError(err, reply, request.log, "aura.admin.gift.byCoach");
      }
    },
  );

  // GET /gift-settings — valor vigente del regalo del profe y umbral del aviso.
  fastify.get(
    "/gift-settings",
    { schema: getGiftSettingsSchema },
    async (request, reply) => {
      try {
        if (!SETTINGS_READ_ROLES.includes(request.user.role)) {
          return denyGift(reply);
        }
        const ctx = assertTenant(request.scope, "aura.admin.settings.get");
        const [coachGiftAmount, coachGiftWarnAfter] = await Promise.all([
          getCoachGiftAmount(fastify.db, ctx, request.log),
          getCoachGiftWarnAfter(fastify.db, ctx, request.log),
        ]);
        return { coachGiftAmount, coachGiftWarnAfter };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "aura.admin.settings.get");
      }
    },
  );

  // PUT /gift-settings — cambia el valor (1 a 10) y/o el umbral del aviso (1 a 50).
  fastify.put<{ Body: GiftSettingsBody }>(
    "/gift-settings",
    { schema: putGiftSettingsSchema },
    async (request, reply) => {
      try {
        if (!SETTINGS_WRITE_ROLES.includes(request.user.role)) {
          return denyGift(reply);
        }
        const ctx = assertTenant(request.scope, "aura.admin.settings.put");
        const { coachGiftAmount, coachGiftWarnAfter } = request.body;
        if (coachGiftAmount === undefined && coachGiftWarnAfter === undefined) {
          throw new BadRequestError(
            "Mandá coachGiftAmount o coachGiftWarnAfter.",
          );
        }
        if (coachGiftAmount !== undefined) {
          await setCoachGiftAmount(fastify.db, ctx, coachGiftAmount);
        }
        if (coachGiftWarnAfter !== undefined) {
          await setCoachGiftWarnAfter(fastify.db, ctx, coachGiftWarnAfter);
        }
        const [savedAmount, savedWarnAfter] = await Promise.all([
          getCoachGiftAmount(fastify.db, ctx, request.log),
          getCoachGiftWarnAfter(fastify.db, ctx, request.log),
        ]);
        return {
          coachGiftAmount: savedAmount,
          coachGiftWarnAfter: savedWarnAfter,
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "aura.admin.settings.put");
      }
    },
  );
};

export default auraGiftAdminRoutes;
