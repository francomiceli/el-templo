// Module: referrals — service (fase 157, milestone v5.5).
//
// El corazón "de la plata" del sistema de referidos. Cinco piezas puras que los
// planes 03 (atribución) y 04 (cobro) consumen sin reimplementar nada:
//   1. generateReferralCode — código legible único. Fase 223 (D-26): los adultos
//      con nombre y apellido usan NOMBRE-APELLIDO (-2, -3 ante homónimos) y el
//      renombre es perezoso (la primera vez que se pide el código). El formato
//      viejo PREFIJO-XXXX queda para menores y alumnos sin apellido. Unicidad
//      por constraint DB + retry, NO por entropía (Security V6). Idempotente y
//      lazy (D-16/D-17/D-25).
//   2. resolveReferralCode — code → userId del dueño, o null. Fase 223 (D-28):
//      también resuelve el alias `referral_code_legacy` (el vigente gana).
//   3. getReferralConfig — % por vínculo (aura_config) + tope (system_settings)
//      con fallback 10/40 (D-12/AURA-02).
//   4. computeReferralDiscountPercent — descuento simétrico condicional topeado.
//      "Activo" = deriveCoveredUntil de la contraparte, NUNCA el estado
//      derivado por cron del usuario (D-09/D-24).
//   5. qualifyFirstPayment / recordReferralCredit — flip idempotente del vínculo
//      y anotación auditable en referral_credits + aura_transactions amount=0 SIN
//      inflar el saldo gastable (AURA-01/D-06/D-18).
//
// Constructor DI (db, log) clonado de settings/service.ts:26-30.

import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  like,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import type * as schema from "../../db/schema";
import {
  users,
  branches,
  referralPartners,
  referrals,
  referralCredits,
  referralCtaClicks,
  subscriptions,
  auraTransactions,
} from "../../db/schema";
import { deriveMembershipCoveredUntilBatch } from "../subscriptions/coverage";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { isMinor } from "../scheduling/community-visibility";
import { todayInTz } from "../shared/date-utils";
import { referralCopyVariant } from "./ab-variant";
import { buildNameCodeBase, nextFreeNameCode } from "./name-code";
import { isDuplicateKeyError } from "./duplicate-key";
import { getReferralConfig } from "./referral-config";
import { getInvitationSettings } from "./invitation-settings";
import {
  InvitationOverview,
  shortCommunityName,
  type ReferralAudience,
} from "./invitation-overview";
import { hiddenCommunityUserIds } from "../scheduling/community-service";
import type {
  ReferralAssignmentResult,
  ReferralConfig,
  ReferralLinkView,
  InvitationDiscountBreakdown,
  InvitationDiscountLink,
  ReferralOverview,
  ReferralAbResults,
  ReferralAbVariantResult,
} from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Un vínculo visto desde un usuario: la contraparte y el % que aporta su lado. */
interface LinkSide {
  counterpartyId: number;
  percent: number;
  /** Lado de la CONTRAPARTE respecto de quien paga. */
  side: InvitationDiscountLink["side"];
}

/** Opciones del cálculo del descuento por invitación (cobro y previews). */
export interface InvitationDiscountOptions {
  simulatePendingQualification?: boolean;
  simulateInvitationLink?: { inviterId: number };
}

/**
 * Un vínculo "vence pronto" (aviso al staff) si la contraparte tiene membresía
 * vigente pero le quedan este número de días o menos. El front no lo hardcodea:
 * lo recibe resuelto en `expiresSoon`.
 */
export const INVITATION_EXPIRES_SOON_DAYS = 7;

/** Días enteros entre dos fechas YYYY-MM-DD (0 = el mismo día). */
function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Reintentos máximos ante colisión del UNIQUE de referral_code (Security V6). */
const MAX_CODE_ATTEMPTS = 10;
/** Alfabeto del sufijo aleatorio (sin ambigüedad O/0 no requerida acá). */
const SUFFIX_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const SUFFIX_LENGTH = 4;
/** Zona del default de `branches.timezone`, para alumnos sin sede. */
const DEFAULT_TIMEZONE = "America/Argentina/Buenos_Aires";

export class ReferralService {
  constructor(
    private readonly db: DbInstance,
    private readonly log: FastifyBaseLogger,
    // Generador del sufijo inyectable para forzar colisiones en tests. En
    // producción usa Math.random (la unicidad la garantiza el UNIQUE + retry,
    // NO la entropía — Security V6, no hace falta crypto RNG).
    private readonly suffixFn: () => string = defaultSuffix,
  ) {}

  /**
   * Genera (o devuelve, si ya existe) el referralCode legible del socio.
   *
   * Fase 223 (D-26): un adulto con nombre y apellido usa `NOMBRE-APELLIDO`
   * (`name-code.ts`), con `-2`, `-3` ante homónimos del mismo gimnasio. El
   * renombre es PEREZOSO: cada alumno pasa al código nuevo la primera vez que
   * se pide su código, no hay UPDATE masivo. El código que tenía queda en
   * `referral_code_legacy` y sigue resolviendo (D-28), así las invitaciones ya
   * activadas (atadas por id) y los links ya enviados no cambian de dueño (D-27).
   *
   * Menores de 18 (con la fecha local de la sede) y alumnos sin apellido usable
   * conservan el formato `PREFIJO-XXXX` (primeras 4 letras del firstName + sufijo
   * alfanumérico), que se guarda también en `referral_code_legacy` como marca de
   * "pendiente": cuando cumpla 18 o tenga apellido, el siguiente pedido lo renombra.
   *
   * La unicidad la impone el UNIQUE `(tenant_id, referral_code)` con reintento,
   * más un chequeo de las dos columnas al elegir candidato (el UNIQUE no cubre el
   * alias) y de los códigos de partner del gimnasio (sin contar guiones).
   * Idempotente. Tras agotar los reintentos del formato viejo lanza: la política
   * de fallo del alta la decide el llamador (best-effort), no este método.
   *
   * T-175-04: `users` es tabla strict — `ctx` PRIMERO (D-01/D-02). Sus
   * llamadores (`auth/routes.ts`, `members/service.ts`, `getReferralOverview`,
   * `scripts/backfill-referral-codes.ts`) ya resuelven `ctx` real.
   */
  async generateReferralCode(
    ctx: TenantContext,
    userId: number,
  ): Promise<string> {
    const [row] = await this.db
      .select({
        code: users.referralCode,
        legacy: users.referralCodeLegacy,
        firstName: users.firstName,
        lastName: users.lastName,
        dateOfBirth: users.dateOfBirth,
        timezone: branches.timezone,
      })
      .from(users)
      .leftJoin(
        branches,
        and(eq(branches.id, users.branchId), tenantWhere(branches, ctx)),
      )
      .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
      .limit(1);

    if (!row) {
      throw new Error(`referral: user ${userId} not found`);
    }

    const minor = isMinor(
      row.dateOfBirth,
      todayInTz(row.timezone ?? DEFAULT_TIMEZONE),
    );
    // null = no le toca código por nombre (menor, o sin nombre/apellido usable).
    const base = minor ? null : buildNameCodeBase(row.firstName, row.lastName);
    // Un código igual a su alias es de formato viejo, pendiente de renombre.
    const hasNameCode = row.code !== null && row.code !== row.legacy;

    // Caso 1: ya tiene código por nombre (idempotente, sin tocar la base).
    // Caso 4: adulto que se quedó sin apellido usable, conserva el que tiene.
    if (hasNameCode && !minor) {
      return row.code as string;
    }

    // Caso 2: le toca código por nombre.
    if (base !== null) {
      const assigned = await this.assignNameCode(ctx, userId, base);
      if (assigned !== null) return assigned;
      // Más de 99 homónimos o reintentos agotados: cae al formato viejo (caso 5).
    }

    // Caso 3: menor al que se le cargó la fecha de nacimiento DESPUÉS de recibir
    // un código por nombre. Vuelve al formato viejo para que su nombre completo
    // no viaje en un link. El código por nombre deja de resolver: privacidad
    // antes que continuidad.
    if (hasNameCode && minor) {
      if (row.legacy !== null) {
        const reverted = await this.revertToLegacyCode(
          ctx,
          userId,
          row.code as string,
          row.legacy,
        );
        if (reverted) return row.legacy;
      }
      return this.generateLegacyFormatCode(
        ctx,
        userId,
        row.firstName,
        row.code,
      );
    }

    // Caso 5: formato viejo (sin código, o ya tiene uno viejo pendiente).
    if (row.code !== null) return row.code;
    return this.generateLegacyFormatCode(ctx, userId, row.firstName, null);
  }

  /**
   * Caso 2: asigna `NOMBRE-APELLIDO[-N]`. Devuelve null si no queda sufijo libre
   * o se agotan los reintentos (el llamador cae al formato viejo).
   */
  private async assignNameCode(
    ctx: TenantContext,
    userId: number,
    base: string,
  ): Promise<string | null> {
    // Códigos del gimnasio que empiezan con la base en CUALQUIERA de las dos
    // columnas: el UNIQUE solo cubre la vigente, el alias lo cubre este Set.
    const others = await this.db
      .select({ code: users.referralCode, legacy: users.referralCodeLegacy })
      .from(users)
      .where(
        and(
          tenantWhere(users, ctx),
          ne(users.id, userId),
          or(
            like(users.referralCode, `${base}%`),
            like(users.referralCodeLegacy, `${base}%`),
          ),
        ),
      );
    const taken = new Set<string>();
    for (const other of others) {
      if (other.code) taken.add(other.code);
      if (other.legacy) taken.add(other.legacy);
    }

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const candidate = nextFreeNameCode(base, taken);
      if (candidate === null) return null;
      if (await this.collidesWithPartner(ctx, candidate)) {
        taken.add(candidate);
        continue;
      }
      try {
        // Solo pisa si sigue sin código por nombre (no pisa una carrera).
        await this.db
          .update(users)
          .set({ referralCode: candidate })
          .where(
            and(
              tenantWhere(users, ctx),
              eq(users.id, userId),
              or(
                isNull(users.referralCode),
                eq(users.referralCode, users.referralCodeLegacy),
              ),
            ),
          );
      } catch (err: unknown) {
        if (isDuplicateKeyError(err)) {
          this.log.warn(
            { userId, code: candidate },
            "referral name code collision, trying the next one",
          );
          taken.add(candidate);
          continue;
        }
        throw err;
      }
      // mysql2 cuenta filas encontradas, no cambiadas: se relee lo guardado.
      const [saved] = await this.db
        .select({ code: users.referralCode, legacy: users.referralCodeLegacy })
        .from(users)
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
        .limit(1);
      if (saved?.code && saved.code !== saved.legacy) return saved.code;
    }
    return null;
  }

  /**
   * Caso 3 (con alias): vuelve al código de formato viejo guardado en
   * `referral_code_legacy`. Devuelve false si ese valor ya lo tiene otro como
   * vigente (UNIQUE) y hay que generar uno nuevo.
   */
  private async revertToLegacyCode(
    ctx: TenantContext,
    userId: number,
    currentCode: string,
    legacy: string,
  ): Promise<boolean> {
    try {
      await this.db
        .update(users)
        .set({ referralCode: legacy })
        .where(
          and(
            tenantWhere(users, ctx),
            eq(users.id, userId),
            eq(users.referralCode, currentCode),
          ),
        );
      return true;
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) return false;
      throw err;
    }
  }

  /**
   * Casos 3 y 5: genera `PREFIJO-XXXX` y lo guarda en `referralCode` y en
   * `referralCodeLegacy` con el MISMO valor (marca de pendiente). `currentCode`
   * es el vigente que se reemplaza (null si no tiene). Descarta el candidato que
   * ya usa OTRO alumno del gimnasio en cualquiera de las dos columnas, o que
   * coincide con un partner: el UNIQUE no cubre el alias y un código nuevo no
   * puede quedarse con los links ya enviados de otro.
   */
  private async generateLegacyFormatCode(
    ctx: TenantContext,
    userId: number,
    firstName: string | null,
    currentCode: string | null,
  ): Promise<string> {
    const prefix = derivePrefix(firstName);
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const code = `${prefix}-${this.suffixFn()}`;
      const [taken] = await this.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            tenantWhere(users, ctx),
            ne(users.id, userId),
            or(
              eq(users.referralCode, code),
              eq(users.referralCodeLegacy, code),
            ),
          ),
        )
        .limit(1);
      if (taken || (await this.collidesWithPartner(ctx, code))) {
        this.log.warn(
          { userId, code },
          "referral code collision, retrying with a new suffix",
        );
        continue;
      }
      try {
        await this.db
          .update(users)
          .set({ referralCode: code, referralCodeLegacy: code })
          .where(
            and(
              tenantWhere(users, ctx),
              eq(users.id, userId),
              currentCode === null
                ? isNull(users.referralCode)
                : eq(users.referralCode, currentCode),
            ),
          );
      } catch (err: unknown) {
        if (isDuplicateKeyError(err)) {
          this.log.warn(
            { userId, code },
            "referral code collision, retrying with a new suffix",
          );
          continue;
        }
        throw err;
      }
      const [saved] = await this.db
        .select({ code: users.referralCode })
        .from(users)
        .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
        .limit(1);
      if (saved?.code) return saved.code;
    }

    throw new Error(
      `referral: could not generate a unique code for user ${userId} after ${MAX_CODE_ATTEMPTS} attempts`,
    );
  }

  /**
   * Un código de partner es solo `[A-Z0-9]` (`normalizeCode`) y el resolver del
   * registro le quita los guiones a lo que se escribe. Un código de alumno con
   * guion cuyo texto sin guiones coincide con un partner del gimnasio es
   * ambiguo para quien lo teclea: no se asigna.
   */
  private async collidesWithPartner(
    ctx: TenantContext,
    candidate: string,
  ): Promise<boolean> {
    const [partner] = await this.db
      .select({ id: referralPartners.id })
      .from(referralPartners)
      .where(
        and(
          tenantWhere(referralPartners, ctx),
          eq(referralPartners.code, candidate.replace(/[^A-Z0-9]/g, "")),
        ),
      )
      .limit(1);
    return partner !== undefined;
  }

  /**
   * Devuelve el userId dueño del code, o null si no existe. Acepta el código
   * vigente y el alias `referral_code_legacy` (fase 223, D-28: los links viejos
   * siguen llevando al mismo alumno; reemplaza la prohibición de tocar este
   * método que dejó la fase 179). Ante un empate gana el vigente.
   *
   * T-173-08: `referral_code` es UNIQUE COMPUESTO `(tenant_id, referral_code)` y
   * el alias no es único — el mismo código puede existir en DOS gimnasios. Sin
   * `tenantWhere` acá, un code que colisione entre gimnasios podría resolver al
   * socio del gimnasio EQUIVOCADO (bug de atribución real). Los llamadores
   * (autorregistro público, resolver del registro, invitaciones) resuelven
   * `ctx` de la sede elegida o del scope, nunca del body.
   */
  async resolveReferralCode(
    ctx: TenantContext,
    code: string,
  ): Promise<number | null> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          tenantWhere(users, ctx),
          or(eq(users.referralCode, code), eq(users.referralCodeLegacy, code)),
        ),
      )
      .orderBy(desc(sql`${users.referralCode} <=> ${code}`))
      .limit(1);
    return row?.id ?? null;
  }

  /**
   * Lee la calibración con fallback (D-12/AURA-02): % por vínculo desde
   * aura_config['referral'].default_amount (fallback 10), tope desde
   * system_settings['referral.max_percent_cap'] (fallback 40). Ambos ajustables
   * sin deploy.
   */
  async getReferralConfig(): Promise<ReferralConfig> {
    return getReferralConfig(this.db);
  }

  /**
   * Descuento simétrico condicional topeado (DESC-02/03/04). Suma percentPerLink
   * por cada vínculo `qualified` (en cualquiera de las dos direcciones) cuya
   * CONTRAPARTE esté cubierta hoy — "activo" se determina SOLO con
   * deriveCoveredUntil (D-09/D-24), nunca con el estado del socio. Topeado a
   * maxPercentCap. Cero vínculos activos → 0.
   *
   * `simulatePendingQualification`: cuenta también el vínculo `pending` del que
   * userId es el REFERIDO (a lo sumo uno, referredId UNIQUE — D-14), como si su
   * primer pago ya lo hubiera cualificado. Es el mismo vínculo que
   * qualifyFirstPayment flippea dentro del cobro real, así el preview muestra el
   * precio que efectivamente se va a cobrar. Solo para previews — las
   * charge-paths NUNCA pasan esta opción (el flip real sigue siendo del cobro).
   *
   * Fase 194 D-10e: el mismo descuento simétrico, con el % separado por LADO
   * del vínculo. Como INVITADO (`referred`) suma `inviteePercent` (setting
   * `invitations.invitee_percent`); como INVITADOR (`referrer`) suma
   * `percentPerLink` (aura_config['referral']) por cada invitado activo. Tope
   * `maxPercentCap` (D-09). Con 10/10 el resultado es idéntico al de la 157.
   *
   * `simulateInvitationLink` (D-05): el pagador todavía no tiene fila en
   * `referrals` pero tiene una invitación vigente (la fila nace al comprar):
   * cuenta ese vínculo como si ya existiera, del lado invitado, SOLO si el
   * invitador tiene cobertura de membresía hoy. Se ignora si el usuario ya
   * tiene un vínculo como invitado (referred_id es UNIQUE: nunca se suma dos
   * veces).
   */
  async computeInvitationDiscountPercent(
    ctx: TenantContext,
    userId: number,
    opts?: InvitationDiscountOptions,
  ): Promise<number> {
    // Sin nombres: los caminos de cobro real no hacen la query de `users`.
    return (await this.buildInvitationBreakdown(ctx, userId, opts, false))
      .percent;
  }

  /**
   * Desglose del MISMO cálculo que `computeInvitationDiscountPercent` (que es un
   * envoltorio de esta implementación): el % final y, por vínculo considerado,
   * la contraparte, su lado, hasta cuándo tiene membresía y si cuenta hoy. Sirve
   * para EXPLICAR el descuento al staff en los previews de cobro; trae nombre y
   * vencimiento de otra persona, así que no debe salir por endpoints del socio.
   * Mismas opciones y mismo `today`/criterio de cobertura que el cobro.
   */
  async computeInvitationDiscountBreakdown(
    ctx: TenantContext,
    userId: number,
    opts?: InvitationDiscountOptions,
  ): Promise<InvitationDiscountBreakdown> {
    return this.buildInvitationBreakdown(ctx, userId, opts, true);
  }

  /** Única implementación del cálculo; `withNames` agrega la query de nombres. */
  private async buildInvitationBreakdown(
    ctx: TenantContext,
    userId: number,
    opts: InvitationDiscountOptions | undefined,
    withNames: boolean,
  ): Promise<InvitationDiscountBreakdown> {
    const invitationSettings = await getInvitationSettings(
      this.db,
      ctx,
      this.log,
    );
    const { inviteePercent, perLinkPercent, maxPercentCap } =
      invitationSettings;

    const qualifiedFilter = eq(referrals.status, "qualified");
    const statusFilter = opts?.simulatePendingQualification
      ? or(
          qualifiedFilter,
          and(
            eq(referrals.status, "pending"),
            eq(referrals.referredId, userId),
          ),
        )
      : qualifiedFilter;

    const links = await this.db
      .select({
        referrerId: referrals.referrerId,
        referredId: referrals.referredId,
      })
      .from(referrals)
      .where(
        and(
          tenantWhere(referrals, ctx),
          statusFilter,
          or(
            eq(referrals.referrerId, userId),
            eq(referrals.referredId, userId),
          ),
        ),
      );

    const sides: LinkSide[] = links.map((link) =>
      link.referredId === userId
        ? {
            counterpartyId: link.referrerId,
            percent: inviteePercent,
            side: "invitador",
          }
        : {
            counterpartyId: link.referredId,
            percent: perLinkPercent,
            side: "invitado",
          },
    );
    const simulated = opts?.simulateInvitationLink;
    if (simulated && !links.some((link) => link.referredId === userId)) {
      sides.push({
        counterpartyId: simulated.inviterId,
        percent: inviteePercent,
        side: "invitador",
      });
    }

    const today = new Date().toISOString().split("T")[0];
    // Batch: la cobertura de todas las contrapartes en UNA query (evita N+1).
    // `ctx` obligatorio: subscriptions es strict (reconciliación tren v6.0).
    // Fase 194 D-10d: cobertura de MEMBRESÍA (excluye planes `is_trial`): una
    // contraparte con solo accesos de invitación NO genera descuento.
    const counterpartyIds = sides.map((side) => side.counterpartyId);
    const coveredMap = await deriveMembershipCoveredUntilBatch(
      this.db,
      counterpartyIds,
      ctx,
    );
    const nameMap = withNames
      ? await this.fullNamesById(ctx, counterpartyIds)
      : new Map<number, string>();

    let total = 0;
    const detail: InvitationDiscountLink[] = [];
    for (const side of sides) {
      const coveredUntil = coveredMap.get(side.counterpartyId) ?? null;
      const active = coveredUntil !== null && coveredUntil >= today;
      if (active) {
        total += side.percent;
      }
      const daysLeft =
        active && coveredUntil !== null
          ? daysBetween(today, coveredUntil)
          : null;
      detail.push({
        userId: side.counterpartyId,
        name: nameMap.get(side.counterpartyId) ?? "",
        side: side.side,
        percent: active ? side.percent : 0,
        coveredUntil,
        active,
        daysLeft,
        expiresSoon:
          active &&
          daysLeft !== null &&
          daysLeft <= INVITATION_EXPIRES_SOON_DAYS,
      });
    }

    return { percent: Math.min(total, maxPercentCap), links: detail };
  }

  /** Nombre completo por userId, en UNA query (`users` es strict: con `tenantWhere`). */
  private async fullNamesById(
    ctx: TenantContext,
    userIds: number[],
  ): Promise<Map<number, string>> {
    const nameMap = new Map<number, string>();
    if (userIds.length === 0) return nameMap;
    const rows = await this.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(and(tenantWhere(users, ctx), inArray(users.id, userIds)));
    for (const row of rows) {
      nameMap.set(
        row.id,
        [row.firstName, row.lastName].filter(Boolean).join(" ").trim(),
      );
    }
    return nameMap;
  }

  /**
   * Fase 219.1 (VIS-07, DP-20): nombre por userId para el ALUMNO, en dos queries
   * (una de nombres y una de `hiddenCommunityUserIds`): los ocultos van con
   * nombre vacío y el resto como "Nombre I.".
   */
  private async communityNamesById(
    ctx: TenantContext,
    userIds: number[],
  ): Promise<Map<number, string>> {
    const nameMap = new Map<number, string>();
    if (userIds.length === 0) return nameMap;
    const hidden = await hiddenCommunityUserIds(this.db, ctx, userIds);
    const rows = await this.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(and(tenantWhere(users, ctx), inArray(users.id, userIds)));
    for (const row of rows) {
      nameMap.set(
        row.id,
        hidden.has(row.id)
          ? ""
          : shortCommunityName(row.firstName, row.lastName),
      );
    }
    return nameMap;
  }

  /**
   * Fuente de datos de las pantallas de visibilidad (fase 158, VIS-01/VIS-03):
   * compone en un shape único el código (lazy), el descuento vigente con
   * desglose y ambos lados del vínculo con estado derivado. LEE, no altera la
   * mecánica de 157.
   *
   * Reuso obligatorio (D-30): `discount.percent` se obtiene LLAMANDO a
   * `computeReferralDiscountPercent` — cero drift posible con el cómputo del
   * cobro. El loop propio existe SOLO para derivar el `state` por vínculo
   * (`ReferralLinkView`), con el MISMO criterio que ese cómputo
   * (`deriveCoveredUntil` de la contraparte vs today, D-09/D-24/D-28), NUNCA
   * `users.status`. Los vínculos `revoked` se excluyen.
   */
  // T-173-08: `ctx` PRIMERO (D-01/D-02) - el nombre de la contraparte sale de
  // `users`, tabla strict; sin filtro, la ficha de un socio podria mostrar el
  // nombre de un homonimo de OTRO gimnasio si `referrals` (no strict todavia)
  // alguna vez enlazara ids cruzados.
  //
  // Fase 219.1 (VIS-07, DP-20): `audience` es OBLIGATORIO. Con "member" (la ruta
  // del alumno) se aplica la regla de la comunidad a los nombres de las
  // contrapartes (ocultos = vacío, el resto "Nombre I."); con "staff" (la ficha
  // del admin) nada cambia: nombres completos (DP-39).
  async getReferralOverview(
    ctx: TenantContext,
    userId: number,
    audience: ReferralAudience,
  ): Promise<ReferralOverview> {
    const referralCode = await this.generateReferralCode(ctx, userId);

    // Vínculos no-revoked en cualquiera de las dos direcciones.
    const links = await this.db
      .select({
        referrerId: referrals.referrerId,
        referredId: referrals.referredId,
        status: referrals.status,
      })
      .from(referrals)
      .where(
        and(
          tenantWhere(referrals, ctx),
          ne(referrals.status, "revoked"),
          or(
            eq(referrals.referrerId, userId),
            eq(referrals.referredId, userId),
          ),
        ),
      );

    // Fase 194 D-10e: el % de cada LADO sale de los settings del programa
    // (invitado: `invitations.invitee_percent`; invitador: aura_config['referral']).
    const invitationSettings = await getInvitationSettings(
      this.db,
      ctx,
      this.log,
    );
    const { inviteePercent, perLinkPercent, maxPercentCap } =
      invitationSettings;
    const today = new Date().toISOString().split("T")[0];

    const referred: ReferralLinkView[] = [];
    let referredBy: ReferralLinkView | null = null;
    let activeCount = 0;
    let activeAsInviter = 0;
    let activeAsInvitee = 0;

    // Batch de cobertura y nombres de TODAS las contrapartes en 2 queries (evita
    // el N+1 que reventaba el gateway timeout con un referidor prolífico).
    const counterpartyIds = links.map((link) =>
      link.referrerId === userId ? link.referredId : link.referrerId,
    );
    // Fase 194 D-10d: estado del vínculo con cobertura de MEMBRESÍA (no cuenta
    // los accesos `is_trial` de invitación).
    const coveredMap = await deriveMembershipCoveredUntilBatch(
      this.db,
      counterpartyIds,
      ctx,
    );
    const nameMap =
      audience === "member"
        ? await this.communityNamesById(ctx, counterpartyIds)
        : await this.fullNamesById(ctx, counterpartyIds);

    for (const link of links) {
      const isReferrer = link.referrerId === userId;
      const counterpartyId = isReferrer ? link.referredId : link.referrerId;

      let state: ReferralLinkView["state"];
      if (link.status === "pending") {
        state = "pending";
      } else {
        // qualified: activo si la contraparte está cubierta hoy (mismo criterio
        // que computeReferralDiscountPercent) — sino suspendido (se reactiva si
        // la contraparte vuelve, D-10).
        const coveredUntil = coveredMap.get(counterpartyId) ?? null;
        state =
          coveredUntil !== null && coveredUntil >= today
            ? "active"
            : "suspended";
      }
      if (state === "active") {
        activeCount++;
        if (isReferrer) {
          activeAsInviter++;
        } else {
          activeAsInvitee++;
        }
      }

      const view: ReferralLinkView = {
        userId: counterpartyId,
        fullName: nameMap.get(counterpartyId) ?? "",
        state,
      };
      if (isReferrer) {
        referred.push(view);
      } else {
        // referredId es UNIQUE (D-14): a lo sumo un vínculo "me trajo".
        referredBy = view;
      }
    }

    // Reuso D-30: el % vigente es EXACTAMENTE el del cobro, no una reimplementación.
    const percent = await this.computeInvitationDiscountPercent(ctx, userId);

    // Fase 194-19: cupo, link, invitados con estado derivado e "invitado por".
    // Vive en su propio archivo (regla de 194-32); acá solo se le pasan los
    // vínculos y el % ya cargados para no repetir queries.
    const { invitations, invitedBy } = await new InvitationOverview(
      this.db,
      this.log,
    ).build(ctx, userId, {
      audience,
      referralCode,
      links,
      percent,
      settings: invitationSettings,
    });

    return {
      referralCode,
      discount: {
        percent,
        activeCount,
        perLinkPercent,
        capPercent: maxPercentCap,
        bySide: {
          inviter: {
            perLinkPercent,
            activeCount: activeAsInviter,
            percent: perLinkPercent * activeAsInviter,
          },
          invitee: {
            perLinkPercent: inviteePercent,
            activeCount: activeAsInvitee,
            percent: inviteePercent * activeAsInvitee,
          },
        },
      },
      referred,
      referredBy,
      invitations,
      invitedBy,
    };
  }

  /**
   * Marca `qualified` el vínculo `pending` del que el payer es referido (DESC-01).
   * UPDATE guardado `WHERE referred_id=? AND status='pending'`: idempotente y
   * race-safe (no-op si no hay pending o ya está qualified). El gate de "primer
   * pago con pricePaid>0" lo aplica el llamador (plan 04, D-20); acá solo el flip.
   *
   * Devuelve el vínculo que EFECTIVAMENTE flippeó (`referrerId` + nombre del
   * referido para interpolar la notificación al referidor, VIS-02/D-31), o `null`
   * si no hubo pending que flippear (re-cobro o sin vínculo) — así el hook de
   * notificación dispara UNA sola vez, en el flip real. El SELECT previo NO altera
   * la mecánica del UPDATE (157 congelada): la cláusula del UPDATE es idéntica.
   *
   * T-173-08: `ctx` PRIMERO (D-01/D-02) — `users` es tabla strict, el
   * `tenantWhere` va en el `ON` del `innerJoin` (D-08). El único llamador es
   * `qualifyReferralOnCharge` (subscriptions/service.ts), que YA tiene `ctx`
   * en sus 4 charge-paths (assignPlan/changePlanNow/changePlanAfterCurrent/
   * renewSubscription).
   */
  async qualifyFirstPayment(
    ctx: TenantContext,
    payerUserId: number,
  ): Promise<{ referrerId: number; referredFirstName: string } | null> {
    // T-175.1-01-03 (D-04): `tenantWhere(referrals, ctx)` explícito en las DOS
    // queries — el SELECT ya venía protegido de rebote por el
    // `tenantWhere(users, ctx)` del innerJoin (un `payerUserId` de otro
    // gimnasio no matchea esa fila de `users`), pero el UPDATE de abajo NO
    // tenía NINGÚN filtro de tenant, ni siquiera indirecto. `referrals` es la
    // única tabla del scope de este plan que baja el ratchet con-06 — el fix
    // tiene que ser scope real, no exención.
    //
    // SELECT previo del vínculo pending (con el firstName del payer/referido)
    // ANTES del UPDATE: si no hay pending, no hubo flip → no notificar.
    const [pending] = await this.db
      .select({
        referrerId: referrals.referrerId,
        referredFirstName: users.firstName,
      })
      .from(referrals)
      .innerJoin(
        users,
        and(tenantWhere(users, ctx), eq(users.id, referrals.referredId)),
      )
      .where(
        and(
          tenantWhere(referrals, ctx),
          eq(referrals.referredId, payerUserId),
          eq(referrals.status, "pending"),
        ),
      )
      .limit(1);

    await this.db
      .update(referrals)
      .set({ status: "qualified", qualifiedAt: new Date() })
      .where(
        and(
          tenantWhere(referrals, ctx),
          eq(referrals.referredId, payerUserId),
          eq(referrals.status, "pending"),
        ),
      );

    if (!pending) {
      return null;
    }
    return {
      referrerId: pending.referrerId,
      referredFirstName: pending.referredFirstName ?? "",
    };
  }

  /**
   * Atribución RETROACTIVA de referidor sobre un socio ya creado (fase 173).
   *
   * Es la contraparte del canal asistido de la 157 para el caso que ese canal
   * no cubre: el alta ya ocurrió y el dato de quién lo trajo llegó después. La
   * mecánica de la 157 NO se toca — este método produce exactamente la misma
   * fila que habría producido `createMember` con `referredBy` (canal
   * `assisted`, `copyVariant` derivado del referidor, `createdBy` del admin),
   * de modo que el vínculo es indistinguible aguas abajo: `qualifyFirstPayment`
   * y `computeReferralDiscountPercent` no saben —ni tienen por qué saber— si el
   * vínculo se creó en el alta o tres días después.
   *
   * Reglas, todas heredadas (nada nuevo se inventa acá):
   *  - D-13: nadie se refiere a sí mismo → 400.
   *  - Referidor inexistente o borrado → 404. A diferencia del alta (que degrada
   *    a "sin atribución" para no bloquear el alta, `members/routes.ts`), acá la
   *    atribución ES la operación: fallar en silencio dejaría al admin creyendo
   *    que cargó un vínculo que no existe.
   *  - D-14: `referred_id` es UNIQUE, un socio tiene a lo sumo un referidor →
   *    409. Se chequea antes Y se atrapa el ER_DUP_ENTRY, porque entre el SELECT
   *    y el INSERT hay una ventana de carrera real (dos admins, dos pestañas).
   *  - D-20: el estado inicial usa el MISMO criterio que el cobro
   *    (`pricePaid > 0`), ver {@link ReferralAssignmentResult}.
   *
   * El `qualifiedAt` de un vínculo que nace `qualified` es AHORA, no la fecha
   * del pago viejo: es el momento en que el sistema se enteró del vínculo, y
   * fechar hacia atrás mentiría sobre cuándo empezó a correr el beneficio.
   */
  async assignReferrerToMember(params: {
    referredId: number;
    referrerId: number;
    createdBy: number;
    tenantId: number;
  }): Promise<ReferralAssignmentResult> {
    const { referredId, referrerId, createdBy, tenantId } = params;

    if (referredId === referrerId) {
      throw new BadRequestError(
        "Un socio no puede figurar como su propio invitador",
      );
    }

    // T-173-08: `users` es tabla strict. `tenantWhere` acá es lo que impide
    // que un admin de OTRO gimnasio asigne como referidor a un socio de un
    // gimnasio distinto — sin este filtro, `referrerId` era un id sin dueño
    // (cualquier fila de `users` calificaba).
    const [referrer] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          tenantWhere(users, { tenantId }),
          eq(users.id, referrerId),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    if (!referrer) {
      throw new NotFoundError("El socio que figura como invitador no existe");
    }

    const [existing] = await this.db
      .select({ id: referrals.id })
      .from(referrals)
      .where(
        and(
          tenantWhere(referrals, { tenantId }),
          eq(referrals.referredId, referredId),
        ),
      )
      .limit(1);
    if (existing) {
      throw new ConflictError("Este socio ya tiene un invitador asignado");
    }

    // D-20: ¿ya pagó algún plan? Mismo umbral que qualifyReferralOnCharge
    // (`pricePaid > 0`) — un mes 100% bonificado no cualifica. Acotado al
    // gimnasio del scope (`subscriptions` es gym-owned): un cargo de OTRO
    // gimnasio no puede cualificar un vínculo de este.
    const [paid] = await this.db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(
        and(
          tenantWhere(subscriptions, { tenantId }),
          eq(subscriptions.userId, referredId),
          gt(subscriptions.pricePaid, 0),
        ),
      )
      .limit(1);
    const status = paid ? "qualified" : "pending";

    try {
      await this.db.insert(referrals).values(
        tenantValues(
          { tenantId },
          {
            referrerId,
            referredId,
            status,
            attributionChannel: "assisted" as const,
            createdBy,
            qualifiedAt: status === "qualified" ? new Date() : null,
            copyVariant: referralCopyVariant(referrerId),
          },
        ),
      );
    } catch (err: unknown) {
      // Carrera contra el UNIQUE de referred_id (D-14): otro admin ganó.
      if (isDuplicateKeyError(err)) {
        throw new ConflictError("Este socio ya tiene un invitador asignado");
      }
      throw err;
    }

    // Espejo desnormalizado, igual que las dos vías de la 157. El vínculo
    // canónico vive en `referrals`; esto alimenta los listados.
    await this.db
      .update(users)
      .set({ referredBy: referrerId })
      .where(and(tenantWhere(users, { tenantId }), eq(users.id, referredId)));

    this.log.info(
      { referredId, referrerId, status, createdBy },
      "referral: atribución retroactiva creada desde la ficha",
    );

    return { status, referrerId, referredId };
  }

  /**
   * Registro auditable del descuento aplicado en un cargo (AURA-01/D-06/D-18).
   * INSERT idempotente en referral_credits (UNIQUE por subscriptionId) + INSERT
   * directo en aura_transactions con amount=0, sourceType='referral',
   * referenceType='subscription', referenceId=subscriptionId — anotación de
   * trazabilidad que NO infla el saldo gastable (prohibido AuraService.award/spend).
   * Idempotente por subscriptionId / por el UNIQUE unique_user_source_ref.
   *
   * T-175-04: `ctx` PRIMERO (D-01/D-02) — Pattern B en ambos INSERT. El único
   * llamador (`recordReferralCreditOnCharge`, subscriptions/service.ts) YA tiene
   * ctx en sus 4 charge-paths (mismo motivo que `qualifyFirstPayment` arriba).
   */
  async recordReferralCredit(
    ctx: TenantContext,
    userId: number,
    subscriptionId: number,
    percent: number,
    amount: number,
  ): Promise<void> {
    await this.db
      .insert(referralCredits)
      .values(tenantValues(ctx, { userId, subscriptionId, percent, amount }))
      // Duplicado por re-cobro del mismo cargo → no-op (re-escribe el mismo id).
      .onDuplicateKeyUpdate({ set: { subscriptionId } });

    await this.db
      .insert(auraTransactions)
      .values(
        tenantValues(ctx, {
          userId,
          sourceType: "referral",
          amount: 0,
          referenceType: "subscription",
          referenceId: subscriptionId,
          description: `Descuento por invitación: ${percent}%`,
        }),
      )
      // UNIQUE (userId, sourceType, referenceType, referenceId) → no-op idempotente.
      .onDuplicateKeyUpdate({ set: { amount: 0 } });
  }

  /**
   * A/B copy test — registra un tap en el CTA "Compartir código" de la card.
   * La variante se RECOMPUTA server-side desde el userId (nunca se confía en el
   * cliente, mismo criterio IDOR que el resto del módulo). Es best-effort desde
   * la vista del socio: la card no debe bloquear la navegación si esto falla, así
   * que la ruta swallowea el error — pero acá dejamos el insert crudo.
   *
   * T-175-04: `ctx` PRIMERO (D-01/D-02) — Pattern B. El único llamador
   * (`referrals/routes.ts` POST /cta-click) resuelve `ctx` de la misma fila del
   * socio autenticado que ya usa el handler GET hermano de este mismo archivo.
   */
  async recordCtaClick(ctx: TenantContext, userId: number): Promise<void> {
    await this.db.insert(referralCtaClicks).values(
      tenantValues(ctx, {
        userId,
        variant: referralCopyVariant(userId),
      }),
    );
  }

  /**
   * A/B copy test — resultados agregados por variante para el tab de Analíticas.
   * Tres señales, ninguna requiere event-tracking nuevo salvo el clic:
   *   - expuestos: socios ACTIVOS (status='activo', role='member') por paridad de
   *     id. Es un proxy del denominador (no todos abren la app), pero como el
   *     bucketing es par/impar, ambos grupos tienen la misma tasa de apertura →
   *     la comparación RELATIVA entre variantes es justa.
   *   - clickers únicos / clics totales: de referral_cta_clicks.
   *   - referidos creados / cualificados: de referrals con copy_variant estampado
   *     (los previos al experimento son NULL y quedan fuera).
   * Las tasas (CTR, conversión) se calculan sobre "expuestos".
   */
  async getAbTestResults(ctx: TenantContext): Promise<ReferralAbResults> {
    // T-175.1 (decisión de Franco, 2026-08-18): el A/B test se ACOTA al gimnasio
    // del request. Cada gimnasio ve solo sus propios números por variante —
    // revierte la exención global heredada de 173/175-04 (D-17). El bucketing
    // par/impar del id sigue siendo justo dentro de un mismo tenant. Las tres
    // queries filtran por `tenantWhere` como el resto del módulo.

    // Expuestos por variante: paridad del id del socio activo del gimnasio.
    const exposedRows = await this.db
      .select({
        variant: sql<string>`CASE WHEN ${users.id} % 2 = 0 THEN 'A' ELSE 'B' END`,
        count: sql<number>`COUNT(*)`,
      })
      .from(users)
      .where(
        and(
          tenantWhere(users, ctx),
          eq(users.role, "member"),
          eq(users.status, "activo"),
        ),
      )
      .groupBy(sql`CASE WHEN ${users.id} % 2 = 0 THEN 'A' ELSE 'B' END`);

    // Clics: clickers únicos + clics totales por variante (del gimnasio).
    const clickRows = await this.db
      .select({
        variant: referralCtaClicks.variant,
        uniqueClickers: sql<number>`COUNT(DISTINCT ${referralCtaClicks.userId})`,
        totalClicks: sql<number>`COUNT(*)`,
      })
      .from(referralCtaClicks)
      .where(tenantWhere(referralCtaClicks, ctx))
      .groupBy(referralCtaClicks.variant);

    // Referidos: creados + cualificados por variante (solo los estampados).
    const referralRows = await this.db
      .select({
        variant: referrals.copyVariant,
        created: sql<number>`COUNT(*)`,
        qualified: sql<number>`SUM(CASE WHEN ${referrals.status} = 'qualified' THEN 1 ELSE 0 END)`,
      })
      .from(referrals)
      .where(and(tenantWhere(referrals, ctx), isNotNull(referrals.copyVariant)))
      .groupBy(referrals.copyVariant);

    const buildVariant = (v: "A" | "B"): ReferralAbVariantResult => {
      const exposed = Number(
        exposedRows.find((r) => r.variant === v)?.count ?? 0,
      );
      const click = clickRows.find((r) => r.variant === v);
      const ref = referralRows.find((r) => r.variant === v);
      const uniqueClickers = Number(click?.uniqueClickers ?? 0);
      const totalClicks = Number(click?.totalClicks ?? 0);
      const referralsCreated = Number(ref?.created ?? 0);
      const referralsQualified = Number(ref?.qualified ?? 0);
      return {
        variant: v,
        exposedMembers: exposed,
        uniqueClickers,
        totalClicks,
        referralsCreated,
        referralsQualified,
        // Tasas sobre expuestos (0 si no hay denominador, para no dividir por 0).
        ctr: exposed > 0 ? uniqueClickers / exposed : 0,
        qualifiedRate: exposed > 0 ? referralsQualified / exposed : 0,
      };
    };

    return { variants: [buildVariant("A"), buildVariant("B")] };
  }
}

/** Prefijo legible = hasta 4 letras A-Z del firstName; fallback estable "REF". */
function derivePrefix(firstName: string | null): string {
  const letters = (firstName ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  return letters.slice(0, 4) || "REF";
}

/** Sufijo aleatorio corto A-Z0-9 (Math.random; unicidad por UNIQUE + retry). */
function defaultSuffix(): string {
  let out = "";
  for (let i = 0; i < SUFFIX_LENGTH; i++) {
    out += SUFFIX_ALPHABET[Math.floor(Math.random() * SUFFIX_ALPHABET.length)];
  }
  return out;
}
