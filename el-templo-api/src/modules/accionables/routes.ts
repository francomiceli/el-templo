/**
 * Accionables del profe (fase 222): rutas de gerencia de los textos.
 *
 * Registrado en `app.ts` con prefix `/api/admin/attendance/accionables`.
 *   GET    /texts            los 5 textos con el original al lado (owner y admin)
 *   PUT    /texts/:groupKey  guarda el texto de un grupo (owner y admin)
 *   DELETE /texts/:groupKey  vuelve al texto original (owner y admin)
 *   PUT    /preference       "Ocultar viñetas" del usuario del token (todo el staff)
 *
 * El hook deja pasar a todo el staff de asistencia (`ATTENDANCE_ROLES`); el chequeo de
 * rol de gerencia (D-13) va por handler. El gimnasio sale del token, nunca del cuerpo.
 */
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { and, eq } from "drizzle-orm";
import { users } from "../../db/schema";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { ADMIN_ROLES, ATTENDANCE_ROLES } from "../shared/permissions";
import { assertTenant, tenantWhere } from "../shared/tenant";
import {
  deleteAccionableTextSchema,
  getAccionableTextsSchema,
  putAccionableTextSchema,
  putAccionablesPreferenceSchema,
} from "./schemas";
import {
  listAccionableTextItems,
  resetAccionableText,
  saveAccionableText,
} from "./settings";
import type { AccionableGroupKey } from "./types";

const MANAGE_ROLES: readonly string[] = ADMIN_ROLES;

function denyManage(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message: "Solo el dueño y el admin editan los textos de los accionables",
  });
}

export const accionablesAdminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    if (!(ATTENDANCE_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de personal requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  // GET /texts — los 5 grupos, con el texto vigente y el original.
  fastify.get(
    "/texts",
    { schema: getAccionableTextsSchema },
    async (request, reply) => {
      try {
        if (!MANAGE_ROLES.includes(request.user.role)) {
          return denyManage(reply);
        }
        const ctx = assertTenant(request.scope, "accionables.texts.get");
        return {
          groups: await listAccionableTextItems(fastify.db, ctx, request.log),
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "accionables.texts.get");
      }
    },
  );

  // PUT /texts/:groupKey — guarda el texto (inválido: 400 sin tocar la base).
  fastify.put<{ Params: { groupKey: AccionableGroupKey }; Body: unknown }>(
    "/texts/:groupKey",
    { schema: putAccionableTextSchema },
    async (request, reply) => {
      try {
        if (!MANAGE_ROLES.includes(request.user.role)) {
          return denyManage(reply);
        }
        const ctx = assertTenant(request.scope, "accionables.texts.put");
        const { groupKey } = request.params;
        await saveAccionableText(fastify.db, ctx, groupKey, request.body);
        const items = await listAccionableTextItems(
          fastify.db,
          ctx,
          request.log,
        );
        return items.find((item) => item.key === groupKey);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "accionables.texts.put");
      }
    },
  );

  // DELETE /texts/:groupKey — vuelve al texto original (borra la fila).
  fastify.delete<{ Params: { groupKey: AccionableGroupKey } }>(
    "/texts/:groupKey",
    { schema: deleteAccionableTextSchema },
    async (request, reply) => {
      try {
        if (!MANAGE_ROLES.includes(request.user.role)) {
          return denyManage(reply);
        }
        const ctx = assertTenant(request.scope, "accionables.texts.delete");
        const { groupKey } = request.params;
        await resetAccionableText(fastify.db, ctx, groupKey);
        const items = await listAccionableTextItems(
          fastify.db,
          ctx,
          request.log,
        );
        return items.find((item) => item.key === groupKey);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "accionables.texts.delete");
      }
    },
  );

  // PUT /preference — "Ocultar viñetas" (D-18, DP-13). Cambia SOLO la preferencia del
  // usuario del token: el id sale de `request.user`, nunca del cuerpo.
  fastify.put<{ Body: { hideBullets: boolean } }>(
    "/preference",
    { schema: putAccionablesPreferenceSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "accionables.preference.put");
        const { hideBullets } = request.body;
        await fastify.db
          .update(users)
          .set({ accionablesHideBullets: hideBullets })
          .where(
            and(tenantWhere(users, ctx), eq(users.id, request.user.userId)),
          );
        return { hideBullets };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "accionables.preference.put",
        );
      }
    },
  );
};
