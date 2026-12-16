import type { FastifyBaseLogger, FastifyPluginAsync } from "fastify";
import { and, eq, isNull, sql } from "drizzle-orm";
import argon2 from "argon2";
import { users } from "../../db/schema/users";
import { branches } from "../../db/schema/branches";
import { memberProfiles } from "../../db/schema/member-profiles";
import { promoPlans } from "../../db/schema/promo-plans";
import { referralPartners } from "../../db/schema/referral-partners";
import { ReferralService } from "../referrals/service";
import {
  PartnerReferralService,
  normalizeCode,
} from "../referral-partners/service";
import { resolveSignupCode } from "../referral-partners/code-resolver";
import type {
  PartnerBenefitType,
  PartnerSignupResult,
} from "../referral-partners/types";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./schemas";
import {
  PasswordResetService,
  PASSWORD_RESET_CODE_TTL_MS,
} from "./password-reset-service";
import { EmailService } from "../email";
import { appBranchName } from "../shared/app-branch-name";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import {
  consentFacts,
  getConsentCutoff,
} from "../scheduling/community-consent";
import {
  COMMUNITY_CONSENT_CURRENT_VERSION,
  COMMUNITY_CONSENT_EQUIVALENT_VERSIONS,
} from "../scheduling/community-consent-text";
import {
  consentRequired,
  resolveCommunityVisibility,
} from "../scheduling/community-visibility";
import { SegmentationService } from "../segmentation/service";
import { readCaminoCapability, withCaminoTimeout } from "../camino/capability";
import { resolveCaminoAuthInfo } from "../camino/service";
import { SubscriptionService } from "../subscriptions/service";
import {
  TransactionService,
  BalanceService,
  CashRegisterService,
} from "../finance";
import { EnrollmentService } from "../programs/enrollment-service";
import { normalizePhone } from "../shared";
import {
  assertTenant,
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { attachCountryScope } from "../shared/country-scope";
import {
  accountBlockReason,
  ACCOUNT_BLOCK_MESSAGES,
} from "../shared/account-gate";
import {
  RefreshTokenService,
  RefreshTokenError,
} from "./refresh-token-service";
import { enabledModulesFor } from "../shared/module-flags";
import { auraAwardedForReference, earnedAuraForUser } from "../aura/earned";
import { canGiveCoachGift } from "../aura/coach-gift-givers";
import {
  getOwnPhotoState,
  removeCommunityPhoto,
  type OwnPhotoState,
} from "../members/profile-photo-service";
import { recordRegisterAttribution } from "../marketing/attribution-service";
import type { SignupAttributionBody } from "../marketing/attribution-service";
import { RATE_LIMITS } from "../shared/rate-limits";
import { reportUnexpectedError } from "../shared/error-handler";

interface RegisterBody {
  email: string;
  password: string;
  branchId?: number;
  firstName: string;
  lastName: string;
  dni?: string;
  phone?: string;
  gender: "male" | "female" | "other" | "unspecified";
  promoCode?: string;
  // Phase 157-03 (REF-02, D-08): self-service referral code from ?ref=CODE.
  ref?: string;
  // Phase 179-04 (D-02/D-03): campo MANUAL unificado del registro — acepta
  // los 3 espacios de nombres (partner/promo/socio), resuelto server-side por
  // `resolveSignupCode`. `ref`/`promoCode` se CONSERVAN: las builds nativas
  // publicadas los siguen mandando por meses (Pitfall 9) y este campo es
  // aditivo, no un reemplazo forzado.
  code?: string;
  // Fase 195-07 (D-18): origen del alta, best-effort.
  attribution?: SignupAttributionBody;
}

interface LoginBody {
  email: string;
  password: string;
  /** Fase 228 (T-03): la app nueva se anuncia con `camino: "2"`. La vieja no lo manda. */
  camino?: "2";
}

/** Motivo de un 401 de /login. El cliente ve siempre el mismo mensaje genérico. */
export type LoginRejectReason =
  | "unknown_email"
  | "deleted"
  | "bad_password"
  | "disabled";

export const LOGIN_REJECTED_MSG = "Login rechazado";

/**
 * Deja rastro de cada login rechazado (2026-11-13: dos profes no podían entrar
 * y no había forma de saber si erraban el email, la clave o si la cuenta
 * estaba bloqueada). Solo motivo + userId: nunca el email ni la clave tipeada
 * (un usuario puede pegar la clave en el campo del email).
 */
function logLoginRejected(
  log: FastifyBaseLogger,
  reason: LoginRejectReason,
  userId: number | null,
): void {
  log.warn({ reason, userId }, LOGIN_REJECTED_MSG);
}

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /register
  fastify.post<{ Body: RegisterBody }>(
    "/register",
    { schema: registerSchema, config: { rateLimit: RATE_LIMITS.register } },
    async (request, reply) => {
      const {
        email,
        password,
        branchId: requestedBranchId,
        firstName,
        lastName,
        dni,
        phone,
        gender,
        promoCode,
        ref,
        code,
      } = request.body;

      // Reject if email already exists
      //
      // T-173-15: esta ruta todavía NO resolvió ningún gimnasio (la sede se
      // resuelve más abajo) y el chequeo de duplicado es deliberadamente
      // CROSS-TENANT hoy — `/login` busca por email de la misma forma, sin
      // selector de gimnasio, así que dos cuentas con el mismo email en dos
      // gimnasios distintos serían indistinguibles para ese camino. Es deuda
      // pre-existente (fase 168, CON-01, dejó `uq_users_tenant_email` POR
      // gimnasio) que esta ruta y `/login` no explotan todavía: documentada en
      // el SUMMARY de este plan, no la resuelve.
      //
      // T-173-22 (deferred-items.md, hallazgo 173-21): este comentario TS
      // exime al LINT (ancla por AST al statement), pero el SENTINEL solo lee
      // el SQL de runtime — Drizzle nunca emite un comentario TS en el texto
      // que llega al pool. Por eso la MISMA exención se repite EMBEBIDA en el
      // SQL del `where`, el único canal que el sentinel puede leer (D-17).
      /* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — ver comentario arriba (deuda pre-existente fase 168) */
      const [existingByEmail] = await fastify.db
        .select({ id: users.id })
        .from(users)
        .where(
          sql`/* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — ver comentario arriba (deuda pre-existente fase 168) */ ${eq(users.email, email)}`,
        )
        .limit(1);

      if (existingByEmail) {
        return reply.code(409).send({
          error: "Email en uso",
          message:
            "Ya existe una cuenta con este email. Intentá iniciar sesión.",
        });
      }

      // Reject if DNI already exists
      if (dni) {
        // T-173-22: idem nota de arriba — el tag va embebido en el SQL además
        // del comentario TS, porque el sentinel no lee comentarios de fuente.
        /* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — mismo motivo que el email arriba */
        const [existingByDni] = await fastify.db
          .select({ id: users.id })
          .from(users)
          .where(
            sql`/* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — mismo motivo que el email arriba */ ${eq(users.dni, dni)}`,
          )
          .limit(1);

        if (existingByDni) {
          return reply.code(409).send({
            error: "DNI en uso",
            message:
              "Ya existe una cuenta con este DNI. Intentá iniciar sesión.",
          });
        }
      }

      // Phase 111 Plan 04 (REQ-5, D-08): block autorregistro when the
      // submitted phone matches any non-deleted user (virtual or
      // presencial). Phone is normalized via the shared helper before the
      // SQL expression strips formatting from the stored value (last-10
      // digits — AR mobile convention). Structured 4xx body per Phase 110
      // D-05; logged at warn level (Phase 110 D-06) with normalized last-10
      // (NOT raw phone — PII minimization, T-111-22 mitigation).
      if (phone) {
        const normalized = normalizePhone(phone);
        if (normalized.length > 0) {
          // T-173-22: idem nota de arriba — el tag va embebido en el propio
          // fragmento `sql` de abajo (no hace falta un `sql` extra: este
          // statement ya arma su predicado con uno), además del comentario TS
          // que exime al lint.
          /* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — mismo motivo que el email arriba */
          const [existingByPhone] = await fastify.db
            .select({ id: users.id })
            .from(users)
            .where(
              and(
                sql`/* tenant-safe: chequeo de duplicado deliberadamente cross-tenant — mismo motivo que el email arriba */ RIGHT(REGEXP_REPLACE(${users.phone}, '[^0-9]', ''), 10) = ${normalized}`,
                isNull(users.deletedAt),
              ),
            )
            .limit(1);
          if (existingByPhone) {
            request.log.warn(
              {
                phoneNormalized: normalized,
                existingUserId: existingByPhone.id,
              },
              "PHONE_ALREADY_REGISTERED",
            );
            return reply.code(409).send({
              error: "Conflict",
              message:
                "Esta persona ya tiene cuenta. Iniciá sesión o contactanos.",
              code: "PHONE_ALREADY_REGISTERED",
            });
          }
        }
      }

      // Resolve branch: use provided branchId or default to ONLINE.
      //
      // Fase 172 (ADO-01 / T-172-07-01) + Fase 173 (D-12/WR-01, T-173-15-01):
      // las DOS ramas proyectan también `tenantId`. Esta ruta es PÚBLICA — no
      // hay JWT, no hay `request.user` y por lo tanto NO hay `request.scope`,
      // así que `assertTenant` no aplica y no existe una quinta fuente de
      // tenant que inventar. El gimnasio se deriva SERVER-SIDE de la fila de
      // `branches` que la propia ruta ya lee: el cliente elige una SEDE, y la
      // sede —no el cliente— dice de qué gimnasio es. El `insert(users)` de
      // más abajo YA estampa ese valor (`tenantValues(ctx, ...)`, con
      // `ctx.tenantId = branchTenantId`) — este es el precedente que ya copian
      // los demás caminos sin JWT (webhook de Wellhub, fase 173 plan 15;
      // QR de asistencia, fases siguientes).
      //
      // Además el id de la sede pedida se toma de la FILA leída y ya no del
      // número del body: antes se validaba la existencia y después se usaba
      // `requestedBranchId` igual, lo cual funcionaba pero dejaba al payload
      // como fuente del dato que ahora decide el tenant.
      let branchId: number;
      let branchTenantId: number;
      if (requestedBranchId) {
        const branch = await fastify.db
          .select({ id: branches.id, tenantId: branches.tenantId })
          .from(branches)
          .where(eq(branches.id, requestedBranchId))
          .limit(1);

        if (branch.length === 0) {
          return reply.code(400).send({
            error: "Solicitud invalida",
            message: "Sucursal invalida",
          });
        }
        branchId = branch[0].id;
        branchTenantId = branch[0].tenantId;
      } else {
        const defaultBranch = await fastify.db
          .select({ id: branches.id, tenantId: branches.tenantId })
          .from(branches)
          .where(eq(branches.code, "ONLINE"))
          .limit(1);

        if (defaultBranch.length === 0) {
          reportUnexpectedError(
            new Error("Sucursal ONLINE predeterminada no configurada"),
            "auth register",
          );
          return reply.code(500).send({
            error: "Error del servidor",
            message: "Sucursal predeterminada no configurada",
          });
        }
        branchId = defaultBranch[0].id;
        branchTenantId = defaultBranch[0].tenantId;
      }

      // Fail-closed. `branches.tenant_id` es NOT NULL con FK a `tenants`
      // (`tenant-column.ts`), así que en una base sana esto no dispara nunca —
      // es defensa en profundidad contra drift de schema, no una rama esperada.
      // Se corta con el MISMO 500 de "sede no configurada" a propósito: un
      // gimnasio no resoluble es DENY, nunca un default numérico al tenant 1
      // (`country-scope.ts:33-37`).
      if (!Number.isInteger(branchTenantId)) {
        request.log.error(
          { branchId },
          "Sucursal sin gimnasio resoluble en el autorregistro",
        );
        reportUnexpectedError(
          new Error("Sucursal sin gimnasio resoluble en el autorregistro"),
          "auth register",
        );
        return reply.code(500).send({
          error: "Error del servidor",
          message: "Sucursal predeterminada no configurada",
        });
      }

      // Fase 173 (D-12/WR-01, T-173-15-01): el gimnasio ya está resuelto y
      // validado fail-closed arriba — este es el ÚNICO `ctx` de todo el
      // handler, reusado por el insert de `users`, la actualización de
      // `referredBy` y el `assignPlan` del promo (antes se construía dos
      // veces el mismo objeto literal más abajo).
      const ctx: TenantContext = { tenantId: branchTenantId };

      // Phase 179-04 (D-02/D-03): resuelve UNA sola vez el campo unificado
      // `code` (si vino) y deriva las variables efectivas que alimentan los
      // bloques siguientes — SIN cambiar la lógica interna de esos bloques,
      // solo de qué variable se alimentan. Sin `code` en el body,
      // comportamiento intacto: `effectivePromoCode`/`effectiveRef` quedan
      // igual a `promoCode`/`ref` del body (back-compat total con las builds
      // nativas viejas, Pitfall 9).
      //
      // Fase 194 D-26b: esta resolución se movió ANTES de crear la cuenta para
      // poder exigir el teléfono cuando el código es de socio (400 sin crear
      // nada). El resto del orden (email, DNI y teléfono duplicados → 409) no
      // cambia.
      let effectivePromoCode = promoCode;
      let effectiveRef = ref;
      let partnerAttributionInput: {
        partnerId: number;
        tenantId: number;
        benefitType: PartnerBenefitType;
        benefitValue: number;
      } | null = null;

      if (code) {
        const resolved = await resolveSignupCode(
          fastify.db,
          request.log,
          code,
          {
            branchId,
          },
        );
        // `code` es el campo unificado: cuando viene, GANA sobre `promoCode`/
        // `ref` sueltos del body para ese código (D-03, los 3 espacios son
        // disjuntos por construcción — createPartner valida la unicidad
        // cruzada). `kind === "unknown"` degrada a "ningún bloque corre para
        // este código", igual que hoy un `?ref`/`promoCode` inválido.
        effectivePromoCode = undefined;
        effectiveRef = undefined;
        if (resolved.kind === "promo") {
          effectivePromoCode = normalizeCode(code);
        } else if (resolved.kind === "member") {
          effectiveRef = code.trim().toUpperCase();
        } else if (resolved.kind === "partner") {
          partnerAttributionInput = {
            partnerId: resolved.partnerId,
            tenantId: resolved.tenantId,
            benefitType: resolved.benefitType,
            benefitValue: resolved.benefitValue,
          };
        }
      }

      // Fase 194 D-26b: el vínculo de descuento nace al comprar (D-05); un
      // código de socio (`code` o `?ref` viejo) solo es una pista para llevar a
      // "Activar invitación". Se confirma server-side que el código es de un
      // socio del gimnasio (best-effort: un código inexistente se ignora igual
      // que antes) y, si lo es, el teléfono pasa a ser obligatorio (T-194-38:
      // identidad para el dedupe de la activación). Sin código de socio el
      // teléfono sigue opcional (App Store 5.1.1(v)).
      const referralService = new ReferralService(fastify.db, request.log);
      let invitationCode: string | null = null;
      if (effectiveRef) {
        try {
          const inviterId = await referralService.resolveReferralCode(
            ctx,
            effectiveRef,
          );
          if (inviterId !== null) {
            invitationCode = effectiveRef.trim().toUpperCase();
          }
        } catch (err: unknown) {
          request.log.warn(
            {
              err: err instanceof Error ? err.message : String(err),
              ref: effectiveRef,
            },
            "Invitation code resolution failed (graceful degradation)",
          );
        }
      }
      if (invitationCode && normalizePhone(phone ?? "").length === 0) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "El teléfono es obligatorio para activar una invitación",
        });
      }

      // Hash password and create user
      const passwordHash = await argon2.hash(password);

      // Phase 111 Plan 04 (REQ-9, D-26): trim firstName/lastName at the
      // service entry point before persistence. Mirrors the createMember /
      // updateMember trim from Plan 01 — closes the Soledad Mailland
      // trailing-space bug class for the autorregistro path.
      const firstNameTrimmed = firstName.trim();
      const lastNameTrimmed = lastName.trim();

      const result = await fastify.db.insert(users).values(
        tenantValues(ctx, {
          email,
          passwordHash,
          branchId,
          // Recategorización (0185): el registro fija la sede elegida → 'manual'
          // para que el cron mensual respete la ventana de protección.
          branchUpdatedAt: new Date(),
          branchSource: "manual" as const,
          firstName: firstNameTrimmed,
          lastName: lastNameTrimmed,
          dni,
          phone,
          gender,
          role: "member",
          // Phase 130 (KAIROS-04, D-01): new self-registered members are born
          // kairos. Server-assigned — never read from the request body, so a
          // member cannot self-promote (T-130-01).
          level: "kairos",
          // Phase 103-03 (R7, D-12, D-13): online self-register starts as freemium.
          // If a valid promoCode follows, assignPlan → recomputeUserStatus flips
          // it to 'activo' inside the same transaction (Plan 02 wiring).
          status: "freemium" as const,
        }),
      );

      const userId = Number(result[0].insertId);

      // Promo code auto-assignment (per D-09, D-10)
      let promoApplied = false;
      if (effectivePromoCode) {
        try {
          // Look up promo plan
          // T-175-06 (bug post-168): promo_code es UNIQUE compuesto con
          // tenant_id — el mismo codigo puede existir en dos gimnasios. Sin
          // tenantWhere esto podia resolver la promo de OTRO gimnasio. Reusa
          // el ctx unico del handler (linea de arriba).
          const [promo] = await fastify.db
            .select()
            .from(promoPlans)
            .where(
              and(
                tenantWhere(promoPlans, ctx),
                eq(promoPlans.promoCode, effectivePromoCode),
              ),
            )
            .limit(1);

          if (promo && promo.isActive) {
            const now = new Date();
            // Check validity window
            if (now >= promo.startDate && now <= promo.expiryDate) {
              // Auto-assign the subscription plan linked to this promo
              // NOTE: Cross-module service instantiation is consistent with existing
              // pattern in this file (SegmentationService is already instantiated
              // the same way in /me). All three services export their classes.
              const balanceService = new BalanceService(
                fastify.db,
                fastify.log,
              );
              const cashRegisterService = new CashRegisterService(
                fastify.db,
                fastify.log,
              );
              const transactionService = new TransactionService(
                fastify.db,
                fastify.log,
                balanceService,
                cashRegisterService,
              );
              const enrollmentService = new EnrollmentService(
                fastify.db,
                fastify.log,
              );
              const subscriptionService = new SubscriptionService(
                fastify.db,
                request.log,
                transactionService,
                enrollmentService,
              );

              const today = new Date().toISOString().split("T")[0];
              // Fase 172/173: reusa el `ctx` único del handler (sale de la
              // fila de sede leída arriba, no de `request.scope` — no existe
              // en una ruta pública — ni del body).
              await subscriptionService.assignPlan(
                ctx,
                userId,
                {
                  planId: promo.subscriptionPlanId,
                  branchId,
                  startDate: today,
                  priceTypeApplied: "zero",
                  paymentMethod: "cash", // neutral value; pricePaid=0 skips payment recording
                },
                userId, // self-assignment
              );

              // Increment redemption count
              await fastify.db
                .update(promoPlans)
                .set({
                  redemptionCount: sql`${promoPlans.redemptionCount} + 1`,
                })
                .where(
                  and(
                    tenantWhere(promoPlans, ctx),
                    eq(promoPlans.id, promo.id),
                  ),
                );

              promoApplied = true;
            }
          }
        } catch (err: unknown) {
          // Graceful degradation: registration succeeds even if promo fails
          request.log.error(
            {
              err: err instanceof Error ? err.message : String(err),
              promoCode: effectivePromoCode,
            },
            "Promo code assignment failed (graceful degradation)",
          );
        }
      }

      // Phase 157-03 (milestone v5.5): referral attribution + eager code.
      // Best-effort blocks — none can block the signup (graceful
      // degradation, T-157-11 / UI-SPEC hard rule).
      //
      // Fase 194 D-26b: el bloque (1) de atribución self-service (que creaba
      // `referred_by` + `referrals` pending) se ELIMINÓ: el vínculo de
      // descuento nace al comprar (D-05, plan 194-15) y `?ref` solo lleva a
      // "Activar invitación" (respuesta `invitation.code`).
      //
      // (3) Partner attribution (D-02/D-03/D-07/D-12, fase 179-04). Cuarto
      // bloque best-effort, calcado en forma del bloque (1): try/catch propio,
      // log.warn con {err, code, userId} y CERO re-throw — la atribución de
      // partner NUNCA puede bloquear el alta (T-179-17). El vínculo nace
      // pending con vencimiento a PARTNER_BENEFIT_TTL_DAYS (D-07); D-12
      // (exclusividad de origen) y la carrera del UNIQUE se resuelven adentro
      // del service (degradación silenciosa: `attributePartnerAtSignup`
      // devuelve `null`, nunca lanza para esos casos de negocio).
      let partnerBenefit: PartnerSignupResult = null;
      if (partnerAttributionInput) {
        try {
          const attribution = await new PartnerReferralService(
            fastify.db,
            request.log,
          ).attributePartnerAtSignup({
            partnerId: partnerAttributionInput.partnerId,
            tenantId: partnerAttributionInput.tenantId,
            referredId: userId,
            benefitType: partnerAttributionInput.benefitType,
            benefitValue: partnerAttributionInput.benefitValue,
          });
          if (attribution) {
            // `tenantWhere` con el tenant YA derivado de la fila del partner
            // (resolveSignupCode) — no un default ni el body (CON-06/lint de
            // tenancy). Solo lectura del nombre para el shape de respuesta.
            const [partnerRow] = await fastify.db
              .select({ name: referralPartners.name })
              .from(referralPartners)
              .where(
                and(
                  tenantWhere(referralPartners, {
                    tenantId: partnerAttributionInput.tenantId,
                  }),
                  eq(referralPartners.id, partnerAttributionInput.partnerId),
                ),
              )
              .limit(1);
            partnerBenefit = {
              partnerName: partnerRow?.name ?? "",
              benefitType: attribution.benefitType,
              benefitValue: attribution.benefitValue,
            };
          }
        } catch (err: unknown) {
          request.log.warn(
            {
              err: err instanceof Error ? err.message : String(err),
              code,
              userId,
            },
            "Partner attribution failed (graceful degradation)",
          );
        }
      }

      // (2) Eager generation of the new member's OWN referral code (REF-01,
      // D-25) so they can share from minute zero — independent of ?ref. An
      // irrecoverable UNIQUE collision after retries leaves referral_code NULL
      // (the backfill covers it) and NEVER blocks the signup.
      try {
        await referralService.generateReferralCode(ctx, userId);
      } catch (err: unknown) {
        request.log.warn(
          { err: err instanceof Error ? err.message : String(err), userId },
          "Eager referral code generation failed (graceful degradation)",
        );
      }

      // Fase 195-07 (D-18): origen del alta (best-effort, nunca bloquea).
      await recordRegisterAttribution(fastify.db, request, ctx, {
        userId,
        branchId,
        promoCode: effectivePromoCode,
        refCode: effectiveRef,
      });

      // Get branch info for response
      /* tenant-safe: branchId es el MISMO id ya resuelto arriba (el bootstrap que deriva ctx.tenantId), releer por PK para el response no expone otro gimnasio (D4) */
      const [branchRow] = await fastify.db
        .select({
          name: branches.name,
          isVirtual: branches.isVirtual,
          country: branches.country,
          timezone: branches.timezone,
        })
        .from(branches)
        .where(
          sql`/* tenant-safe: branchId es el MISMO id ya resuelto arriba (el bootstrap que deriva ctx.tenantId), releer por PK para el response no expone otro gimnasio (D4) */ ${eq(branches.id, branchId)}`,
        )
        .limit(1);

      // Sign JWT (legacy 7d token kept for backwards-compat — Req 7)
      const payload = { userId, email, role: "member" };
      const token = fastify.jwt.sign(payload);
      // New short-lived access (30m) + opaque refresh (30d sliding)
      const accessToken = fastify.jwt.sign(payload, {
        expiresIn: fastify.accessTokenExpiresIn,
      });
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );
      const refreshToken = await refreshTokenService.issue(userId);

      return {
        token,
        accessToken,
        refreshToken,
        user: {
          id: userId,
          email,
          firstName: firstNameTrimmed,
          lastName: lastNameTrimmed,
          role: "member",
          // Phase 130 (KAIROS-04, D-01): echo must match the row written above.
          level: "kairos",
          branchId,
          // Compat app: reconstruye "El Templo X" para que el regex baked del
          // front muestre "Sede X" sin build (registro es member-only).
          branchName: appBranchName(branchRow?.name ?? "", branchTenantId),
          branchIsVirtual: branchRow?.isVirtual ?? false,
          branchCountry: branchRow?.country ?? "AR",
          // Fase 199 (D-04): siempre presente; la app arma el perfil con setProfile desde esta respuesta (zona de la sede).
          branchTimezone: branchRow?.timezone ?? DEFAULT_TENANT_TIMEZONE,
        },
        promoApplied,
        partnerBenefit,
        // Fase 194 D-26b: pista para que la app lleve a "Activar invitación"
        // (solo si el código resolvió a un socio del gimnasio).
        ...(invitationCode ? { invitation: { code: invitationCode } } : {}),
      };
    },
  );

  // POST /login
  fastify.post<{ Body: LoginBody }>(
    "/login",
    { schema: loginSchema, config: { rateLimit: RATE_LIMITS.login } },
    async (request, reply) => {
      const { email, password } = request.body;

      // Find user by email
      //
      // T-173-15: mismo caso que el chequeo de duplicado de `/register` — el
      // login no recibe ningún selector de gimnasio, así que busca a propósito
      // en TODOS los gimnasios (deuda pre-existente de la fase 168/CON-01,
      // documentada en el SUMMARY de este plan). El `ctx` de este handler nace
      // RECIÉN DESPUÉS, de la fila encontrada (`user.tenantId`).
      //
      // T-173-22: el comentario TS de arriba exime al LINT, no al SENTINEL
      // (que solo lee el SQL de runtime) — la misma exención se repite
      // embebida en el SQL del `where` de abajo.
      /* tenant-safe: login sin selector de gimnasio, busca a propósito cross-tenant — ver comentario arriba (deuda pre-existente fase 168) */
      const userResults = await fastify.db
        .select({
          id: users.id,
          email: users.email,
          passwordHash: users.passwordHash,
          firstName: users.firstName,
          lastName: users.lastName,
          role: users.role,
          level: users.level,
          branchId: users.branchId,
          tenantId: users.tenantId,
          gender: users.gender,
          dateOfBirth: users.dateOfBirth,
          deletedAt: users.deletedAt,
          // Phase 103 R12: needed for the staff_disabled login gate below.
          // Intentionally NOT projected by /me (no consumer there) to avoid
          // dead surface area in the auth response payload.
          staffDisabled: users.staffDisabled,
        })
        .from(users)
        .where(
          sql`/* tenant-safe: login sin selector de gimnasio, busca a propósito cross-tenant — ver comentario arriba (deuda pre-existente fase 168) */ ${eq(users.email, email)}`,
        )
        .limit(1);

      if (userResults.length === 0) {
        logLoginRejected(request.log, "unknown_email", null);
        return reply
          .code(401)
          .send({ error: "No autorizado", message: "Credenciales invalidas" });
      }

      const user = userResults[0];

      // T-173-15: ÚNICO `ctx` del handler, derivado de la FILA ya encontrada
      // (D-06 — el mismo patrón que usa `attachScope` antes de que exista un
      // `TenantContext`), reusado por la lectura de `member_profiles` de abajo.
      const ctx: TenantContext = { tenantId: user.tenantId };

      if (user.deletedAt) {
        logLoginRejected(request.log, "deleted", user.id);
        return reply.code(401).send({
          error: "No autorizado",
          message: "Esta cuenta fue eliminada",
        });
      }

      // Verify password
      const validPassword = await argon2.verify(user.passwordHash, password);
      if (!validPassword) {
        logLoginRejected(request.log, "bad_password", user.id);
        return reply
          .code(401)
          .send({ error: "No autorizado", message: "Credenciales invalidas" });
      }

      // NEW gate (Phase 103 R12): closes pre-existing loophole where staff with
      // the legacy is_active=false could still log in (the column existed but
      // login never enforced it). After the staff_disabled split, only
      // non-member roles are subject to this disable check; members use
      // status/deleted_at instead.
      if (user.role !== "member" && user.staffDisabled === true) {
        logLoginRejected(request.log, "disabled", user.id);
        return reply.code(401).send({
          error: "No autorizado",
          message: "Cuenta desactivada",
        });
      }

      // Get branch name and virtual status
      /* tenant-safe: branches joineado por FK (user.branchId) a una fila de users ya resuelta arriba, no expone otro gimnasio (D4) */
      const branchResults = await fastify.db
        .select({
          name: branches.name,
          isVirtual: branches.isVirtual,
          country: branches.country,
          timezone: branches.timezone,
        })
        .from(branches)
        .where(
          sql`/* tenant-safe: branches joineado por FK (user.branchId) a una fila de users ya resuelta arriba, no expone otro gimnasio (D4) */ ${eq(branches.id, user.branchId)}`,
        )
        .limit(1);

      const branchName = branchResults[0]?.name || null;
      const branchIsVirtual = branchResults[0]?.isVirtual ?? false;
      const branchCountry = branchResults[0]?.country ?? "AR";
      // Fase 199 (D-04): siempre presente; la app arma el perfil con setProfile desde esta respuesta (zona de la sede).
      const branchTimezone =
        branchResults[0]?.timezone ?? DEFAULT_TENANT_TIMEZONE;

      // Check onboarding status
      const profileRows = await fastify.db
        .select({
          completedAt: memberProfiles.onboardingCompletedAt,
        })
        .from(memberProfiles)
        .where(
          and(
            tenantWhere(memberProfiles, ctx),
            eq(memberProfiles.userId, user.id),
          ),
        )
        .limit(1);
      const onboardingCompleted =
        profileRows.length > 0 && profileRows[0].completedAt !== null;

      // Fase 228 (T-03, T-04): solo si la app se anuncia con `camino: "2"`.
      // Sin la capacidad no se hace ninguna consulta nueva (REQ-05). El
      // alumno sale de la credencial validada arriba, nunca del cuerpo. Si la
      // lectura falla o tarda, la respuesta sale igual sin el campo.
      const caminoInfo = readCaminoCapability(request.body).camino
        ? await withCaminoTimeout(
            resolveCaminoAuthInfo(
              fastify.db,
              ctx,
              { id: user.id, role: user.role },
              { stamp: true },
              request.log,
            ),
            request.log,
          )
        : null;

      // Sign JWT (legacy 7d token kept for backwards-compat — Req 7)
      const payload = {
        userId: user.id,
        email: user.email,
        role: user.role,
      };
      const token = fastify.jwt.sign(payload);
      // New short-lived access (30m) + opaque refresh (30d sliding)
      const accessToken = fastify.jwt.sign(payload, {
        expiresIn: fastify.accessTokenExpiresIn,
      });
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );
      const refreshToken = await refreshTokenService.issue(user.id);

      return {
        token,
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          level: user.level,
          branchId: user.branchId,
          // Compat app: solo para socios de El Templo (login es compartido con
          // el admin y multi-tenant).
          branchName:
            user.role === "member"
              ? appBranchName(branchName, user.tenantId)
              : branchName,
          branchIsVirtual,
          branchCountry,
          branchTimezone,
          gender: user.gender,
          dateOfBirth: user.dateOfBirth,
          onboardingCompleted,
          ...(caminoInfo ? { camino: caminoInfo } : {}),
        },
      };
    },
  );

  // POST /refresh (public, body-based — D-04)
  // Canjea un refresh token valido por un par nuevo (access JWT 30m +
  // refresh rotado). rotate() revoca el viejo y, en caso de reuse, revoca la
  // familia completa del user devolviendo 401 (delegado al servicio).
  fastify.post<{ Body: { refreshToken: string } }>(
    "/refresh",
    {
      schema: {
        body: {
          type: "object",
          required: ["refreshToken"],
          properties: {
            refreshToken: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const { refreshToken } = request.body;
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );

      let rotated: { newToken: string; userId: number };
      try {
        rotated = await refreshTokenService.rotate(refreshToken);
      } catch (err: unknown) {
        if (err instanceof RefreshTokenError) {
          request.log.warn(
            { code: err.code },
            "Refresh fallido: token invalido/revocado/reusado",
          );
          return reply
            .code(401)
            .send({ error: "No autorizado", message: "Refresh invalido" });
        }
        throw err;
      }

      // rotate() solo devuelve userId. Consultamos users para armar el payload
      // del access JWT (mismo patron que GET /me).
      //
      // T-173-15: `rotated.userId` NO sale del body ni de ningún dato que el
      // cliente controle — sale de resolver el refresh token OPACO contra su
      // propia tabla (`refresh_token_service.ts`), que ya validó firma/estado.
      // No hay ningún `ctx` previo posible en este punto (ruta pública,
      // body-based) y el filtro por `id` ya es una fila única: no hay sede
      // ajena que pueda "ganar" acá, a diferencia del `branchId` del body de
      // `/register`. Mismo criterio que la lectura interna de `attachScope`.
      //
      // T-173-22: el comentario TS de arriba exime al LINT, no al SENTINEL —
      // la misma exención se repite embebida en el SQL del `where` de abajo.
      /* tenant-safe: userId server-resuelto desde el refresh token opaco, no hay ctx previo posible — ver comentario arriba */
      const [u] = await fastify.db
        .select({
          id: users.id,
          email: users.email,
          role: users.role,
          deletedAt: users.deletedAt,
          staffDisabled: users.staffDisabled,
        })
        .from(users)
        .where(
          sql`/* tenant-safe: userId server-resuelto desde el refresh token opaco, no hay ctx previo posible — ver comentario arriba */ ${eq(users.id, rotated.userId)}`,
        )
        .limit(1);

      // Caso defensivo: refresh huerfano (user inexistente). No deberia
      // ocurrir por el FK CASCADE, pero si pasa respondemos 401 + warn.
      if (!u) {
        request.log.warn(
          { userId: rotated.userId },
          "Refresh con userId sin user asociado (huerfano)",
        );
        return reply
          .code(401)
          .send({ error: "No autorizado", message: "Refresh invalido" });
      }

      // Mismos gates que /login (cuenta borrada / staff deshabilitado). Se
      // revocan TODAS las sesiones del usuario, incluido el token que acaba de
      // emitir rotate(): sin esto una baja no cortaba la sesión hasta 30 días.
      const blockReason = accountBlockReason(u);
      if (blockReason) {
        await refreshTokenService.revokeAllForUser(u.id);
        request.log.warn(
          { userId: u.id, reason: blockReason },
          "Refresh rechazado: cuenta bloqueada, sesiones revocadas",
        );
        return reply.code(401).send({
          error: "No autorizado",
          message: ACCOUNT_BLOCK_MESSAGES[blockReason],
        });
      }

      const accessToken = fastify.jwt.sign(
        { userId: u.id, email: u.email, role: u.role },
        { expiresIn: fastify.accessTokenExpiresIn },
      );

      return { accessToken, refreshToken: rotated.newToken };
    },
  );

  // POST /logout (public, body-based, idempotente — D-04)
  // Revoca el refresh del body. Siempre 200 aunque el token ya este
  // revocado/inexistente (no leak de si existia o no).
  fastify.post<{ Body: { refreshToken: string } }>(
    "/logout",
    {
      schema: {
        body: {
          type: "object",
          required: ["refreshToken"],
          properties: {
            refreshToken: { type: "string" },
          },
        },
      },
    },
    async (request) => {
      const { refreshToken } = request.body;
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );
      await refreshTokenService.revoke(refreshToken);
      return { message: "Sesion cerrada" };
    },
  );

  // GET /me
  fastify.get(
    "/me",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { userId } = request.user;
      const segmentationService = new SegmentationService(
        fastify.db,
        request.log,
      );
      // Fase 228 (T-03, T-16): capacidad `camino=2` y datos de la app, leídos
      // de la query sin schema (un valor raro se ignora, nunca da 400).
      const cap = readCaminoCapability(request.query);

      // T-173-15: `users` es tabla strict (D-01). El ctx sale de la propia
      // fila del socio autenticado (attachCountryScope + assertTenant), mismo
      // patrón que `bar-challenge/routes.ts` (T-173-09-01) — D-09: esta ruta
      // member-facing NO recibe su caso de aislamiento en esta fase.
      await attachCountryScope(request, fastify.db);
      const ctx = assertTenant(request.scope, "auth.me");

      // Get user from database
      const userResults = await fastify.db
        .select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          role: users.role,
          level: users.level,
          branchId: users.branchId,
          gender: users.gender,
          dateOfBirth: users.dateOfBirth,
          // Phase 115 (R1, D-15): bar challenge attempt fields. Always
          // returned (null if user did not participate), independent of the
          // event window. Frontend reads userStore.profile to decide
          // BarChallengeCard state.
          barChallengeCompleted: users.barChallengeCompleted,
          barChallengeSeconds: users.barChallengeSeconds,
          barChallengeAttemptedAt: users.barChallengeAttemptedAt,
          createdAt: users.createdAt,
          // Dirección del socio (calle y altura): la carga él mismo desde el
          // pop-up / Perfil (PUT /me/address) o recepción desde el admin.
          address: users.address,
          canGiveAura: users.canGiveAura,
          // Fase 222 (D-18): preferencia "Ocultar viñetas" de los accionables.
          accionablesHideBullets: users.accionablesHideBullets,
        })
        .from(users)
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
        .limit(1);

      if (userResults.length === 0) {
        return reply
          .code(404)
          .send({ error: "No encontrado", message: "Usuario no encontrado" });
      }

      const user = userResults[0];

      // Get branch name and virtual status
      /* tenant-safe: branches joineado por FK (user.branchId) a una fila de users ya resuelta arriba, no expone otro gimnasio (D4) */
      const branchResults = await fastify.db
        .select({
          name: branches.name,
          isVirtual: branches.isVirtual,
          country: branches.country,
          timezone: branches.timezone,
          locality: branches.locality,
        })
        .from(branches)
        .where(
          sql`/* tenant-safe: branches joineado por FK (user.branchId) a una fila de users ya resuelta arriba, no expone otro gimnasio (D4) */ ${eq(branches.id, user.branchId)}`,
        )
        .limit(1);

      const branchName = branchResults[0]?.name || null;
      const branchIsVirtual = branchResults[0]?.isVirtual ?? false;
      const branchCountry = branchResults[0]?.country ?? "AR";
      // Fase 199 (D-04): siempre presente; la app arma el perfil con setProfile desde esta respuesta (zona de la sede).
      const branchTimezone =
        branchResults[0]?.timezone ?? DEFAULT_TENANT_TIMEZONE;
      // Ciudad de la sede (`branches.locality`, ej. "Mar del Plata"). La app
      // la usa para pedir la dirección solo a socios de sedes de Mar del
      // Plata. null si la sede no la tiene cargada (Online, Chapadmalal).
      const branchLocality = branchResults[0]?.locality ?? null;

      // Segment calculation + login tracking for members only (per D-05)
      let segment: string | null = null;
      if (user.role === "member") {
        // Fire-and-forget: record login + recalculate segment (graceful degradation)
        try {
          await Promise.all([
            segmentationService.recordLogin(userId, {
              appVersion: cap.appVersion,
              platform: cap.platform,
            }),
            segmentationService.calculateAndUpdate(userId),
          ]);
        } catch (err: unknown) {
          request.log.error(
            { err: err instanceof Error ? err.message : String(err) },
            "Segment calculation/login tracking failed (graceful degradation)",
          );
        }

        // Fetch current segment and onboarding status from member_profiles
        const [profile] = await fastify.db
          .select({
            segment: memberProfiles.segment,
            onboardingCompletedAt: memberProfiles.onboardingCompletedAt,
          })
          .from(memberProfiles)
          .where(
            and(
              tenantWhere(memberProfiles, ctx),
              eq(memberProfiles.userId, userId),
            ),
          )
          .limit(1);

        segment = profile?.segment ?? null;
      }

      // Check onboarding status
      // SPEC "Empezá acá" B: se suman las 3 columnas de intro-stories a esta
      // MISMA lectura (ya trae la fila de member_profiles del socio) en vez
      // de una query aparte.
      const profileRows = await fastify.db
        .select({
          completedAt: memberProfiles.onboardingCompletedAt,
          introStoriesSeenAt: memberProfiles.introStoriesSeenAt,
          introStoriesCompletedAt: memberProfiles.introStoriesCompletedAt,
          introStoriesLastSlide: memberProfiles.introStoriesLastSlide,
          communityVisible: memberProfiles.communityVisible,
          communityGeneral: memberProfiles.communityGeneral,
          communityOlimpo: memberProfiles.communityOlimpo,
          communityNoticeSeenAt: memberProfiles.communityNoticeSeenAt,
          communityConsent: memberProfiles.communityConsent,
          communityConsentVersion: memberProfiles.communityConsentVersion,
          communityPriorShown: memberProfiles.communityPriorShown,
        })
        .from(memberProfiles)
        .where(
          and(
            tenantWhere(memberProfiles, ctx),
            eq(memberProfiles.userId, userId),
          ),
        )
        .limit(1);
      const onboardingCompleted =
        profileRows.length > 0 && profileRows[0].completedAt !== null;
      const introStoriesSeenAt =
        profileRows[0]?.introStoriesSeenAt?.toISOString() ?? null;
      const introStoriesCompletedAt =
        profileRows[0]?.introStoriesCompletedAt?.toISOString() ?? null;
      const introStoriesLastSlide =
        profileRows[0]?.introStoriesLastSlide ?? null;

      // Fase 214 (D-05, D-06, D-47): visibilidad efectiva en la lista de
      // anotados (preferencia guardada o regla por defecto a la fecha local de
      // la sede) y si ya vio el aviso. Sale de la lectura de arriba. Fase 218
      // (D-01, D-02, D-09): el estado de las tres piezas (general, quiénes van
      // y Olimpo) sale de la misma regla pura. Fase 219.1: la regla suma el
      // consentimiento, la foto previa y la fecha de corte (una consulta a
      // `tenant_settings`, DP-35) y oculta a los menores (D-13).
      const consentCutoff = await getConsentCutoff(fastify.db, ctx);
      const todayLocal = todayInTz(branchTimezone);
      const communityVisibility = resolveCommunityVisibility({
        general: profileRows[0]?.communityGeneral ?? null,
        attendees: profileRows[0]?.communityVisible ?? null,
        olimpo: profileRows[0]?.communityOlimpo ?? null,
        dateOfBirth: user.dateOfBirth,
        branchCountry,
        todayLocal,
        ...consentFacts(
          {
            consent: profileRows[0]?.communityConsent ?? null,
            priorShown: profileRows[0]?.communityPriorShown ?? null,
          },
          consentCutoff,
        ),
      });
      const communityVisible = communityVisibility.inAttendees;
      const communityNoticeSeen =
        (profileRows[0]?.communityNoticeSeenAt ?? null) !== null;

      // Fase 176 (D-08, MOD-01/MOD-02): campo aditivo, ordenado
      // alfabéticamente para que la respuesta sea determinística (el `Set`
      // que devuelve `enabledModulesFor` no garantiza orden). Nadie lo
      // consume todavía en los frontends — ver D-08 en el plan 176-11.
      const enabledModules = Array.from(
        await enabledModulesFor(ctx.tenantId, fastify.db),
      ).sort();

      // Fase 214 (D-02, D-12): Aura ganada del propio usuario (por JWT, nunca
      // de otro). Sin distinción por rol: D-15 revocada por Franco el
      // 2026-11-17. null si el módulo está apagado o la lectura falla: la
      // lectura del Aura nunca rompe /me.
      let auraEarned: number | null = null;
      if (enabledModules.includes("templo-gamification")) {
        try {
          auraEarned = await earnedAuraForUser(fastify.db, ctx, userId);
        } catch (err: unknown) {
          request.log.warn({ err, userId }, "No se pudo leer el Aura ganada");
        }
      }

      // Fase 220.1 (D-13, DP-13): la app muestra un "+5" en la zona de la foto
      // solo a quien todavía puede cobrar ese Aura. Va fuera de `photo` porque
      // la app reemplaza ese objeto al subir o quitar una foto. Si la lectura
      // falla, false: nunca se promete.
      let profilePhotoAuraAvailable = false;
      if (enabledModules.includes("templo-gamification")) {
        try {
          profilePhotoAuraAvailable =
            (await auraAwardedForReference(
              fastify.db,
              ctx,
              userId,
              "profile_photo",
              "profile_photo",
              userId,
            )) === 0;
        } catch (err: unknown) {
          request.log.warn(
            { err, userId },
            "No se pudo leer si el Aura de la foto sigue disponible",
          );
        }
      }

      // Fase 214 (D-32, D-43): la foto propia y su estado. Siempre URL firmada
      // del bucket privado (la URL pública de la ficha nunca sale por acá). Si
      // la lectura falla, sin foto: nunca rompe /me.
      let photo: OwnPhotoState = {
        url: null,
        status: "none",
        pendingUrl: null,
        rejectionReason: null,
        source: null,
        shared: false,
      };
      try {
        photo = await getOwnPhotoState(fastify, ctx, userId);
      } catch (err: unknown) {
        request.log.warn({ err, userId }, "No se pudo leer la foto de perfil");
      }

      // Fase 228 (T-03, T-04): solo con `camino=2`. El alumno sale del token.
      // Para un rol que no es socio devuelve `viejo` y no estampa. Si la
      // lectura falla o tarda, la respuesta sale igual sin el campo.
      const caminoInfo = cap.camino
        ? await withCaminoTimeout(
            resolveCaminoAuthInfo(
              fastify.db,
              ctx,
              { id: user.id, role: user.role },
              { stamp: true },
              request.log,
            ),
            request.log,
          )
        : null;

      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        level: user.level,
        branchId: user.branchId,
        // Compat app: solo para socios de El Templo (me es compartido con el
        // admin y multi-tenant).
        branchName:
          user.role === "member"
            ? appBranchName(branchName, ctx.tenantId)
            : branchName,
        branchIsVirtual,
        branchCountry,
        branchTimezone,
        branchLocality,
        // null = el socio todavía no la cargó (la app decide si muestra el
        // pop-up de dirección). Siempre presente en la respuesta.
        address: user.address,
        gender: user.gender,
        dateOfBirth: user.dateOfBirth,
        segment,
        onboardingCompleted,
        ...(caminoInfo ? { camino: caminoInfo } : {}),
        // SPEC "Empezá acá" B: null hasta la primera apertura de las
        // historias. El front usa `introStoriesSeenAt` para decidir si las
        // abre solas (MainLayout.vue) — ver POST /me/intro-stories abajo.
        introStoriesSeenAt,
        introStoriesCompletedAt,
        introStoriesLastSlide,
        // Fase 214 (D-05, D-06): visibilidad efectiva y aviso visto.
        communityVisible,
        communityNoticeSeen,
        // Fase 218 (D-01, D-02, D-09): interruptor general y partes.
        // communityVisible sigue siendo "aparezco en quiénes van" para la app
        // 1.9.x publicada.
        communityGeneral: communityVisibility.general,
        communityAttendees: communityVisibility.attendees,
        communityOlimpo: communityVisibility.olimpo,
        communityOlimpoAllowed: communityVisibility.olimpoAllowed,
        // Fase 219.1 (D-12, D-13, D-20): la regla de quién tiene que responder
        // la decide el servidor; la app no la recalcula.
        communityAllowed: communityVisibility.allowed,
        communityConsent: {
          required: consentRequired({
            isMember: user.role === "member",
            dateOfBirth: user.dateOfBirth,
            todayLocal,
            answeredVersion: profileRows[0]?.communityConsentVersion ?? null,
            currentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
            equivalentVersions: COMMUNITY_CONSENT_EQUIVALENT_VERSIONS,
          }),
          answer: profileRows[0]?.communityConsent ?? null,
        },
        // Phase 115 (R1, D-15): bar challenge attempt fields. Always present
        // in the response — null for users who haven't participated.
        barChallengeCompleted: user.barChallengeCompleted,
        barChallengeSeconds: user.barChallengeSeconds,
        barChallengeAttemptedAt: user.barChallengeAttemptedAt,
        // Fecha de alta del socio — alimenta el sello de veterano (1+ año) en
        // el app. Para importados legacy es la fecha de import, igual que en
        // analytics (los legacy cuentan por createdAt).
        memberSince: user.createdAt.toISOString(),
        enabledModules,
        auraEarned,
        profilePhotoAuraAvailable,
        // 2026-11-27: ¿da el regalo de Aura del profe? (por rol o por el
        // permiso por persona). El admin lo usa para el aviso del panel de
        // asistencia. La sede la controla la API en cada clase.
        canGiveCoachGift: canGiveCoachGift(user.role, user.canGiveAura),
        // Fase 222 (D-18): el admin la usa para "Ocultar viñetas" de los accionables,
        // así la preferencia sigue entre el celular y la compu.
        accionablesHideBullets: user.accionablesHideBullets,
        // Fase 214 (D-32, D-43): foto propia firmada y su estado.
        photoUrl: photo.url,
        photo,
      };
    },
  );

  // PUT /me/address — el socio carga, cambia o borra su dirección (calle y
  // altura, sin piso ni depto). La pide el pop-up único de Mi Templo y el
  // Perfil de la app. Finalidad declarada en eltemplo.org/privacidad:
  // conocer desde dónde vienen a entrenar para planificar sedes y horarios.
  // Es opcional y `null` la borra (Ley 25.326: el titular puede rectificar y
  // suprimir). Pre-scope por diseño, MISMO criterio T-175-03 que sus hermanas
  // de /me (userId sale SIEMPRE de `request.user`, el JWT — ver
  // test/tenancy/iso-03-auth.test.ts). La dirección es PII: no se loguea.
  fastify.put<{ Body: { address: string | null } }>(
    "/me/address",
    {
      onRequest: [fastify.authenticate],
      schema: {
        body: {
          type: "object",
          required: ["address"],
          properties: {
            address: { type: ["string", "null"], maxLength: 500 },
          },
          additionalProperties: false,
        },
      },
    },
    async (request, reply) => {
      const { userId } = request.user;

      await attachCountryScope(request, fastify.db);
      const ctx = assertTenant(request.scope, "auth.me-address");

      // Espacios colapsados: "  Av.  Colón   2450 " → "Av. Colón 2450".
      // Un string que queda vacío no es "borrar" (eso es null explícito):
      // es un error del cliente.
      const raw = request.body.address;
      const address = raw === null ? null : raw.trim().replace(/\s+/g, " ");
      if (address === "") {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "La dirección no puede estar vacía",
        });
      }

      const [existing] = await fastify.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            tenantWhere(users, ctx),
            eq(users.id, userId),
            isNull(users.deletedAt),
          ),
        )
        .limit(1);
      if (!existing) {
        return reply
          .code(404)
          .send({ error: "No encontrado", message: "Usuario no encontrado" });
      }

      await fastify.db
        .update(users)
        .set({ address })
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)));

      request.log.info(
        { userId, cleared: address === null },
        "Member address updated",
      );
      return { address };
    },
  );

  // POST /forgot-password — paso 1 de "olvidé mi contraseña" (código de 6
  // dígitos por mail, 2026-09-15). Responde SIEMPRE 200 con el mismo mensaje,
  // exista o no el email (anti-enumeración). Rate limit por IP: un tercero
  // no puede usar esta ruta para llenarle la casilla a alguien ni para
  // barrer emails. El cooldown por usuario vive en el servicio.
  fastify.post<{ Body: { email: string } }>(
    "/forgot-password",
    {
      schema: forgotPasswordSchema,
      config: { rateLimit: RATE_LIMITS.forgotPassword },
    },
    async (request) => {
      const service = new PasswordResetService(fastify.db, request.log);
      const issued = await service.requestCode(request.body.email);

      if (issued) {
        // Si Resend falla, esto lanza → 500. Preferimos que el socio vea un
        // error y reintente antes que un 200 sin mail (el 500 revela que el
        // email existe, pero solo mientras el proveedor está caído).
        await new EmailService(request.log).sendPasswordResetEmail(
          issued.user.email,
          issued.user.firstName,
          issued.code,
          PASSWORD_RESET_CODE_TTL_MS / 60_000,
        );
      }

      return {
        message:
          "Si el email está registrado, te enviamos un código para recuperar tu contraseña",
      };
    },
  );

  // POST /reset-password — paso 2: canjea el código por una contraseña
  // nueva. Cualquier fallo (email desconocido, código incorrecto, vencido o
  // agotado) devuelve el MISMO 400 genérico. No emite sesión: los frontends
  // hacen el login normal con la contraseña nueva acto seguido.
  fastify.post<{ Body: { email: string; code: string; newPassword: string } }>(
    "/reset-password",
    {
      schema: resetPasswordSchema,
      config: { rateLimit: RATE_LIMITS.resetPassword },
    },
    async (request, reply) => {
      const { email, code, newPassword } = request.body;
      const service = new PasswordResetService(fastify.db, request.log);
      const outcome = await service.resetPassword(email, code, newPassword);

      if (outcome !== "ok") {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "Código inválido o vencido",
        });
      }

      return { message: "Contraseña actualizada" };
    },
  );

  // POST /me/change-password
  fastify.post<{ Body: { currentPassword: string; newPassword: string } }>(
    "/me/change-password",
    {
      onRequest: [fastify.authenticate],
      schema: {
        body: {
          type: "object",
          required: ["currentPassword", "newPassword"],
          properties: {
            currentPassword: { type: "string" },
            newPassword: { type: "string", minLength: 6 },
          },
        },
      },
    },
    async (request, reply) => {
      const { userId } = request.user;

      // T-173-15: mismo patrón que GET /me — ctx propio del socio autenticado.
      await attachCountryScope(request, fastify.db);
      const ctx = assertTenant(request.scope, "auth.change-password");

      const userResults = await fastify.db
        .select({
          email: users.email,
          passwordHash: users.passwordHash,
          role: users.role,
        })
        .from(users)
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
        .limit(1);

      if (userResults.length === 0) {
        return reply
          .code(404)
          .send({ error: "No encontrado", message: "Usuario no encontrado" });
      }

      const valid = await argon2.verify(
        userResults[0].passwordHash,
        request.body.currentPassword,
      );
      if (!valid) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "Contraseña actual incorrecta",
        });
      }

      const newHash = await argon2.hash(request.body.newPassword);
      await fastify.db
        .update(users)
        .set({ passwordHash: newHash })
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)));

      // D-01: revocar TODOS los refresh del user (desloguea otros devices) y
      // emitir un par nuevo (access 30m + refresh) para el device actual, que
      // lo recibe en el response y queda logueado.
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );
      await refreshTokenService.revokeAllForUser(userId);
      const accessToken = fastify.jwt.sign(
        {
          userId,
          email: userResults[0].email,
          role: userResults[0].role,
        },
        { expiresIn: fastify.accessTokenExpiresIn },
      );
      const refreshToken = await refreshTokenService.issue(userId);

      return { message: "Contraseña actualizada", accessToken, refreshToken };
    },
  );

  // POST /me/intro-stories — SPEC "Empezá acá" B (persistencia y métrica).
  // Registra que el socio abrió ("seen") o terminó ("completed") las
  // historias de bienvenida, junto con el slide donde quedó. Pre-scope por
  // diseño, MISMO criterio T-175-03 que /me/change-password y
  // /me/delete-account (userId sale SIEMPRE de `request.user`, el JWT — ver
  // test/tenancy/iso-03-auth.test.ts).
  fastify.post<{ Body: { event: "seen" | "completed"; lastSlide: number } }>(
    "/me/intro-stories",
    {
      onRequest: [fastify.authenticate],
      schema: {
        body: {
          type: "object",
          required: ["event", "lastSlide"],
          properties: {
            event: { type: "string", enum: ["seen", "completed"] },
            lastSlide: { type: "integer", minimum: 0 },
          },
          additionalProperties: false,
        },
      },
    },
    async (request, reply) => {
      const { userId } = request.user;
      const { event, lastSlide } = request.body;

      // T-173-15: mismo patrón que GET /me — ctx propio del socio autenticado.
      await attachCountryScope(request, fastify.db);
      const ctx = assertTenant(request.scope, "auth.intro-stories");

      const readStories = async () => {
        const [row] = await fastify.db
          .select({
            seenAt: memberProfiles.introStoriesSeenAt,
            completedAt: memberProfiles.introStoriesCompletedAt,
          })
          .from(memberProfiles)
          .where(
            and(
              tenantWhere(memberProfiles, ctx),
              eq(memberProfiles.userId, userId),
            ),
          )
          .limit(1);
        return row;
      };
      const existing = await readStories();

      // Redondeado al segundo: `member_profiles.intro_stories_*` son TIMESTAMP
      // sin fracción de segundo — MySQL REDONDEA (no trunca) al persistir un
      // valor con milisegundos. Si acá quedara el `Date.now()` crudo, la
      // respuesta de ESTA request (que nunca vuelve a leer la fila) podría
      // diferir en ±0.5s de lo que después lee una request posterior desde la
      // DB. Redondear acá hace que ambos coincidan siempre.
      const now = new Date(Math.round(Date.now() / 1000) * 1000);

      // Un socio freemium (D-21 de la fase 180) llega a la app SIN pasar por
      // el onboarding que crea la fila member_profiles — igual puede abrir
      // "Empezá acá" desde la Guía o el menú de perfil. En vez de 404,
      // creamos la fila acá (mismo patrón que un onboarding tardío la
      // crearía, solo que con los campos de intro-stories poblados).
      if (!existing) {
        // NODE-6K (2026-10-29): si entre el SELECT y acá otra request creó la
        // fila (el onboarding, o una doble apertura), un INSERT pelado chocaba
        // con el UNIQUE de user_id → 500. El upsert aplica en el mismo SQL la
        // regla idempotente de abajo (un timestamp ya estampado no se pisa) y
        // la respuesta sale de releer la fila. No se mira `affectedRows`: mysql2
        // conecta con FOUND_ROWS y un ON DUPLICATE sin cambios también da 1.
        await fastify.db
          .insert(memberProfiles)
          .values(
            tenantValues(ctx, {
              userId,
              introStoriesSeenAt: event === "seen" ? now : null,
              introStoriesCompletedAt: event === "completed" ? now : null,
              introStoriesLastSlide: lastSlide,
            }),
          )
          .onDuplicateKeyUpdate({
            set: {
              introStoriesSeenAt: sql`COALESCE(intro_stories_seen_at, VALUES(intro_stories_seen_at))`,
              introStoriesCompletedAt: sql`COALESCE(intro_stories_completed_at, VALUES(intro_stories_completed_at))`,
              introStoriesLastSlide: sql`VALUES(intro_stories_last_slide)`,
            },
          });

        const row = await readStories();
        return {
          introStoriesSeenAt: row?.seenAt?.toISOString() ?? null,
          introStoriesCompletedAt: row?.completedAt?.toISOString() ?? null,
          introStoriesLastSlide: lastSlide,
        };
      }

      const updates: {
        introStoriesLastSlide: number;
        introStoriesSeenAt?: Date;
        introStoriesCompletedAt?: Date;
      } = { introStoriesLastSlide: lastSlide };
      // Idempotente: una vez estampado, un evento repetido (reintento de red,
      // doble apertura) no lo pisa — solo el slide "último visto" se
      // actualiza siempre, para que la métrica refleje el progreso real.
      if (event === "seen" && !existing.seenAt) {
        updates.introStoriesSeenAt = now;
      }
      if (event === "completed" && !existing.completedAt) {
        updates.introStoriesCompletedAt = now;
      }

      await fastify.db
        .update(memberProfiles)
        .set(updates)
        .where(
          and(
            tenantWhere(memberProfiles, ctx),
            eq(memberProfiles.userId, userId),
          ),
        );

      return {
        introStoriesSeenAt:
          (updates.introStoriesSeenAt ?? existing.seenAt)?.toISOString() ??
          null,
        introStoriesCompletedAt:
          (
            updates.introStoriesCompletedAt ?? existing.completedAt
          )?.toISOString() ?? null,
        introStoriesLastSlide: lastSlide,
      };
    },
  );

  // POST /me/delete-account
  fastify.post<{ Body: { password: string } }>(
    "/me/delete-account",
    {
      onRequest: [fastify.authenticate],
      schema: {
        body: {
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const { userId } = request.user;

      // T-173-15: mismo patrón que GET /me — ctx propio del socio autenticado.
      await attachCountryScope(request, fastify.db);
      const ctx = assertTenant(request.scope, "auth.delete-account");

      // Fetch current user
      const [user] = await fastify.db
        .select({
          passwordHash: users.passwordHash,
          deletedAt: users.deletedAt,
        })
        .from(users)
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
        .limit(1);

      if (!user) {
        return reply
          .code(404)
          .send({ error: "No encontrado", message: "Usuario no encontrado" });
      }

      if (user.deletedAt) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "Cuenta ya eliminada",
        });
      }

      // Verify password
      const valid = await argon2.verify(
        user.passwordHash,
        request.body.password,
      );
      if (!valid) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: "Contraseña incorrecta",
        });
      }

      // Fase 214 (T-214-15-07): quitar las fotos de la comunidad (propias y de
      // ficha) y borrar sus objetos, incluido el público. VA ANTES del update de
      // abajo: `removeCommunityPhoto` necesita leer `photo_url` para saber cuál
      // es el objeto público de la ficha. Best-effort: si R2 falta o falla, el
      // borrado de la cuenta sigue.
      try {
        await removeCommunityPhoto(fastify, ctx, userId, null);
      } catch (err: unknown) {
        request.log.warn(
          { err, userId },
          "No se pudieron quitar las fotos al borrar la cuenta",
        );
      }

      // Anonymize PII and mark as deleted
      const now = new Date();
      const anonymizedId = `deleted_${userId}_${now.getTime()}`;
      await fastify.db
        .update(users)
        .set({
          email: `${anonymizedId}@deleted.local`,
          firstName: "Eliminado",
          lastName: "Eliminado",
          dni: null,
          phone: null,
          address: null,
          dateOfBirth: null,
          gender: "unspecified",
          emergencyContactName: null,
          emergencyContactPhone: null,
          emergencyContactRelationship: null,
          photoUrl: null,
          passwordHash: "DELETED",
          deletedAt: now,
        })
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)));

      // D-05: delete-account es soft-delete/anonimizacion, NO borra la fila,
      // asi que el FK ON DELETE CASCADE no se dispara. Revocacion explicita de
      // todos los refresh tokens del user para cerrar todas las sesiones.
      const refreshTokenService = new RefreshTokenService(
        fastify.db,
        request.log,
      );
      await refreshTokenService.revokeAllForUser(userId);

      request.log.info({ userId }, "Account deleted and anonymized");

      return { message: "Cuenta eliminada exitosamente" };
    },
  );
};
