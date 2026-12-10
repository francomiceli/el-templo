// Módulo: referrals — rutas públicas de la invitación (fase 224, plan 05).
//
// Primera superficie SIN sesión de Invitaciones. Sigue el precedente de
// `GET /api/web/site-data` (fase 195): el tenant sale del servidor
// (`DEFAULT_PUBLIC_TENANT_ID`), nunca del pedido, y cada ruta lleva su tope por
// IP (T-224-18, T-224-19).
//
//   GET  /api/public/invitations/:code        qué ve el invitado (D-01, D-02, D-11)
//   POST /api/public/invitations/:code/opens  cuenta la apertura (D-15)
//
// El GET responde 200 también cuando el código no existe (`status: "not_found"`)
// en vez de 404: un código mal tipeado es un caso esperado y no debe ensuciar
// Sentry (T-224-21). Nunca devuelve apellido, id de usuario, cupo ni estado de
// membresía; la respuesta lleva `Cache-Control: no-store` (T-224-22).
import type { FastifyPluginAsync } from "fastify";
import { handleServiceError } from "../shared/error-handler";
import { DEFAULT_PUBLIC_TENANT_ID } from "../shared/modules";
import { RATE_LIMITS } from "../shared/rate-limits";
import { getPublicInvitation, recordInvitationOpen } from "./public-invitation";
import {
  publicInvitationOpenBodySchema,
  publicInvitationParamsSchema,
  type PublicInvitationOpenBody,
  type PublicInvitationParams,
} from "./public-schemas";

export const invitationPublicRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: PublicInvitationParams }>(
    "/:code",
    {
      schema: { params: publicInvitationParamsSchema },
      config: { rateLimit: RATE_LIMITS.publicInvitation },
    },
    async (request, reply) => {
      try {
        const ctx = { tenantId: DEFAULT_PUBLIC_TENANT_ID };
        const result = await getPublicInvitation(
          fastify.db,
          request.log,
          ctx,
          request.params.code,
        );
        reply.header("Cache-Control", "no-store");
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "referrals.public.get");
      }
    },
  );

  fastify.post<{
    Params: PublicInvitationParams;
    Body: PublicInvitationOpenBody;
  }>(
    "/:code/opens",
    {
      schema: {
        params: publicInvitationParamsSchema,
        body: publicInvitationOpenBodySchema,
      },
      config: { rateLimit: RATE_LIMITS.publicInvitationOpen },
    },
    async (request, reply) => {
      try {
        const ctx = { tenantId: DEFAULT_PUBLIC_TENANT_ID };
        await recordInvitationOpen(
          fastify.db,
          request.log,
          ctx,
          request.params.code,
          request.body ?? {},
        );
        return reply.code(204).send();
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "referrals.public.open");
      }
    },
  );
};
