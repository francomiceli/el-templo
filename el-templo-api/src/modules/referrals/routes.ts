/**
 * Referrals — member-facing routes (fase 158, milestone v5.5).
 *
 * Superficie de LECTURA del sistema de referidos. Sirve el `getReferralOverview`
 * del servicio (código lazy + descuento con desglose + vínculos con estado
 * derivado) al socio autenticado.
 *
 * IDOR (T-158-01): el userId SIEMPRE se deriva del token (`request.user`), nunca
 * de params/body — un socio solo puede leer sus propios vínculos.
 */

import type { FastifyPluginAsync, onRequestAsyncHookHandler } from "fastify";
import { ReferralService } from "./service";
import { buildInvitationService } from "./invitation-factory";
import {
  INVITATION_ACTIVATE_BODY_KEYS,
  INVITATION_FALLBACK_BODY_KEYS,
  rejectUnknownBodyKeys,
  invitationActivateBodySchema,
  invitationFallbackBodySchema,
  invitationEligibilityQuerySchema,
  type InvitationActivateBody,
  type InvitationFallbackBody,
  type InvitationEligibilityQuery,
} from "./invitation-schemas";
import { sendInvitationError } from "./invitation-errors";
import { recordInvitationFallback } from "./invitation-fallback";
import { normalizeActivationPiece } from "./public-invitation-rules";
import { attachCountryScope } from "../shared/country-scope";
import { assertTenant } from "../shared/tenant";

/**
 * ME-04: la activación del canal app es solo del SOCIO. El `userId` sale del token (no
 * hay IDOR), pero un token de staff (coach, recepción, admin) pasaría por la misma lógica
 * y `applyInviteeData` le reescribiría estado, sede y teléfono. Va en `onRequest`, antes
 * de validar el body.
 */
const requireMemberRole: onRequestAsyncHookHandler = async (request, reply) => {
  if (request.user.role !== "member") {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "Solo los socios pueden activar una invitación",
    });
  }
};

export const referralMemberRoutes: FastifyPluginAsync = async (fastify) => {
  const service = new ReferralService(fastify.db, fastify.log);

  // Fase 194 D-06: activación de invitaciones del socio (canal app). El armado
  // (con el `BookingService` como 4.º argumento) es compartido con el canal
  // asistido: ver `invitation-factory.ts`.
  const invitationService = buildInvitationService(fastify.db, fastify.log);

  // GET /api/members/referrals — overview del socio autenticado.
  fastify.get("/", { onRequest: [fastify.authenticate] }, async (request) => {
    // Server-derived: nunca aceptar el userId del cliente (IDOR, T-158-01).
    const { userId } = request.user;
    // T-173-08: `users` es tabla strict — el ctx sale de la propia fila del
    // socio autenticado, nunca del body.
    await attachCountryScope(request, fastify.db);
    const ctx = assertTenant(request.scope, "referrals.overview");
    return service.getReferralOverview(ctx, userId, "member");
  });

  // POST /api/members/referrals/cta-click — A/B copy test: registra el tap en el
  // CTA "Compartir código" de la card. La variante se recomputa server-side desde
  // el token (IDOR, igual que arriba). Best-effort: un fallo del insert NO debe
  // romper la UX del socio, así que se swallowea y se responde 204 igual.
  fastify.post(
    "/cta-click",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { userId } = request.user;
      try {
        // T-175-04: `ctx` de la propia fila del socio autenticado, mismo patrón
        // que el handler GET hermano de arriba (Pattern B, no del body/token).
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(request.scope, "referrals.cta-click");
        await service.recordCtaClick(ctx, userId);
      } catch (err: unknown) {
        request.log.warn(
          { err: err instanceof Error ? err.message : String(err), userId },
          "Referral CTA click tracking failed (graceful degradation)",
        );
      }
      return reply.code(204).send();
    },
  );

  // GET /api/members/referrals/invitations/eligibility?code=X[&branchId=N]
  // Fase 194 D-06: el socio autenticado consulta si puede activar la invitación
  // de ese código (mismas reglas que `activate`). T-194-35: solo autenticado y
  // solo el nombre de pila del invitador; T-194-34: el invitado es SIEMPRE el
  // usuario del token.
  fastify.get<{ Querystring: InvitationEligibilityQuery }>(
    "/invitations/eligibility",
    {
      onRequest: [fastify.authenticate, requireMemberRole],
      schema: { querystring: invitationEligibilityQuerySchema },
    },
    async (request, reply) => {
      const { userId } = request.user;
      try {
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(
          request.scope,
          "referrals.invitation-eligibility",
        );
        const { code, branchId } = request.query;
        return await invitationService.previewActivation(ctx, {
          code,
          invitedUserId: userId,
          branchId,
        });
      } catch (err: unknown) {
        sendInvitationError(
          err,
          reply,
          request.log,
          "GET /members/referrals/invitations/eligibility",
          "invitee",
        );
      }
    },
  );

  // POST /api/members/referrals/invitations/activate
  // Fase 194 D-06 (canal `self_service`): activa SIEMPRE para el usuario del
  // token. El body no admite `invitedUserId`/`inviterId` (additionalProperties:
  // false): el invitador sale del `code`, resuelto en el servidor.
  fastify.post<{ Body: InvitationActivateBody }>(
    "/invitations/activate",
    {
      onRequest: [fastify.authenticate, requireMemberRole],
      // Claves extra => 400 explícito (ajv las descartaría en silencio, T-194-34).
      preValidation: [rejectUnknownBodyKeys(INVITATION_ACTIVATE_BODY_KEYS)],
      schema: { body: invitationActivateBodySchema },
    },
    async (request, reply) => {
      const { userId } = request.user;
      try {
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(
          request.scope,
          "referrals.invitation-activate",
        );
        const { code, branchId, phone, dni, pieceKind, pieceRef } =
          request.body;
        const activated = await invitationService.activate(ctx, {
          code,
          invitedUserId: userId,
          branchId,
          phone,
          dni,
          channel: "self_service",
          createdBy: null,
          // Fase 224 (D-03): una pieza inválida queda en null, nunca falla.
          piece: normalizeActivationPiece(pieceKind, pieceRef),
        });
        return reply.code(201).send(activated);
      } catch (err: unknown) {
        sendInvitationError(
          err,
          reply,
          request.log,
          "POST /members/referrals/invitations/activate",
          "invitee",
        );
      }
    },
  );

  // POST /api/members/referrals/invitations/fallback
  // Fase 224 (D-11, sin puerta cerrada): la app la llama UNA vez cuando le
  // muestra a la persona la oferta de primera sesión porque quien la invitó no
  // tiene cupo o membresía. Anota por quién llegó y el motivo. El invitado es
  // SIEMPRE el token (el body solo trae el código). Idempotente: repetirla no
  // duplica. No toca el cupo ni la elegibilidad.
  fastify.post<{ Body: InvitationFallbackBody }>(
    "/invitations/fallback",
    {
      onRequest: [fastify.authenticate, requireMemberRole],
      preValidation: [rejectUnknownBodyKeys(INVITATION_FALLBACK_BODY_KEYS)],
      schema: { body: invitationFallbackBodySchema },
    },
    async (request, reply) => {
      const { userId } = request.user;
      try {
        await attachCountryScope(request, fastify.db);
        const ctx = assertTenant(
          request.scope,
          "referrals.invitation-fallback",
        );
        const result = await recordInvitationFallback(
          fastify.db,
          request.log,
          ctx,
          { code: request.body.code, inviteeUserId: userId },
        );
        return reply.code(200).send(result);
      } catch (err: unknown) {
        sendInvitationError(
          err,
          reply,
          request.log,
          "POST /members/referrals/invitations/fallback",
          "invitee",
        );
      }
    },
  );
};
