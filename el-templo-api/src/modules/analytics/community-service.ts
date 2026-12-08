/**
 * Pestaña "Comunidad" de Analíticas: números agregados de la comunidad de los
 * alumnos, armados SOLO con datos que ya se guardan (sin tablas ni eventos
 * nuevos). Devuelve únicamente cantidades y títulos de encuentros: ningún
 * nombre, id de alumno ni motivo de regalo sale de acá.
 *
 * Cuatro bloques:
 *   1. `participation`: de los alumnos activos del alcance, cuántos aparecen en
 *      la comunidad, cuántos están ocultos, cuántos no respondieron el cartel
 *      de consentimiento y cuántos tienen foto aprobada / pendiente. La regla de
 *      quién aparece NO se reescribe: sale de `resolveCommunityVisibility`
 *      (la misma que usan el Olimpo y las listas de anotados).
 *   2. `aura`: por semana del rango, regalos entre alumnos, regalos de profes
 *      (`aura_gifts` vigentes, por `session_date`) y Aura que da El Templo
 *      (`aura_grants` vigentes, por fecha de alta), más alumnos distintos que
 *      dieron y que recibieron.
 *   3. `encuentros`: por encuentro del rango, anotados "en lista", en espera y
 *      bajas. No existe asistencia real ni clics al enlace: no se inventan.
 *   4. `agora`: alumnos activos que entraron a Ágora en los últimos 7 y 30 días
 *      (`agora_seen_at` guarda solo la ÚLTIMA entrada de cada alumno) y alumnos
 *      distintos que abrieron la lista de "quién va a su clase" en el rango.
 *
 * Alcance (sede / país): se acota por la sede del alumno (`users.branch_id`),
 * salvo los regalos (`aura_gifts.branch_id`, la sede de la clase) y los
 * encuentros (ver `encuentros`). "Alumno activo" = rol `member`, no borrado, con
 * una membresía en vigor (`activeMemberExists`, la misma definición del resto de
 * las analíticas); el equipo no cuenta.
 *
 * El rango sigue la convención de `rangeConditions`: `dateFrom` incluido y
 * `dateTo` EXCLUIDO.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { applyScope } from "./scope";
import { rangeConditions } from "./cohorts";
import type { AnalyticsFilters } from "./types";
// Path directo, NUNCA por el barrel `shared/index.ts` (fase 169).
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { activeMemberExists } from "../shared/active-member";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../shared/date-utils";
import { weekStartSql } from "../aura/gift-admin-queries";
import {
  consentColumns,
  consentFacts,
  getConsentCutoff,
} from "../scheduling/community-consent";
import {
  isMinor,
  resolveCommunityVisibility,
} from "../scheduling/community-visibility";

/** Tope de encuentros devueltos (los más recientes primero). */
const MAX_ENCUENTROS = 200;

const AGORA_SHORT_DAYS = 7;
const AGORA_LONG_DAYS = 30;

export interface CommunityParticipation {
  /** Alumnos activos del alcance (= aparecen + ocultos + menores). */
  activeMembers: number;
  /** Aparecen en alguna parte de la comunidad (lista de anotados u Olimpo). */
  appearing: number;
  /** Adultos que NO aparecen en nada (se ocultaron, dijeron "No acepto" o los ocultó la fecha de corte). */
  hidden: number;
  /** Menores de 18: la comunidad es para mayores, no aparecen ni se les pregunta. */
  minors: number;
  /** Adultos sin respuesta al cartel de consentimiento (sin versión guardada). */
  consentPending: number;
  /** Alumnos activos con foto de perfil aprobada. */
  photosApproved: number;
  /** Alumnos activos con una foto esperando revisión del equipo. */
  photosPending: number;
}

export interface CommunityAuraWeek {
  /** Lunes de la semana, "YYYY-MM-DD". */
  weekStart: string;
  studentGifts: number;
  coachGifts: number;
  /** Entregas de Aura de El Templo (una por alumno). */
  grants: number;
  /** Aura total de esas entregas. */
  grantsAura: number;
  /** Alumnos distintos que regalaron esa semana. */
  givers: number;
  /** Personas distintas que recibieron un regalo esa semana. */
  receivers: number;
}

export interface CommunityAuraTotals {
  studentGifts: number;
  coachGifts: number;
  grants: number;
  grantsAura: number;
  /** Alumnos distintos que regalaron en todo el rango. */
  givers: number;
  /** Personas distintas que recibieron un regalo en todo el rango. */
  receivers: number;
}

export interface CommunityEncuentroRow {
  title: string;
  /** "YYYY-MM-DD" */
  date: string;
  cancelled: boolean;
  /** Anotados "en lista". */
  going: number;
  waiting: number;
  left: number;
  capacity: number | null;
}

export interface CommunityAgora {
  /** Alumnos activos que entraron a Ágora en los últimos 7 días. */
  visitedLast7Days: number;
  /** Alumnos activos que entraron en los últimos 30 días. */
  visitedLast30Days: number;
  /** Alumnos distintos que abrieron la lista de "quién va a su clase" en el rango. */
  listOpeners: number;
}

export interface CommunityAnalytics {
  participation: CommunityParticipation;
  aura: { weeks: CommunityAuraWeek[]; totals: CommunityAuraTotals };
  encuentros: CommunityEncuentroRow[];
  agora: CommunityAgora;
}

/** Lunes de una fecha "YYYY-MM-DD" (misma regla que `WEEKDAY` de MySQL). */
export function mondayOf(date: string): string {
  const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(date, -dow);
}

export class CommunityAnalyticsService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
  ) {}

  async getCommunity(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<CommunityAnalytics> {
    const now = new Date();
    const [members, photos, aura, encuentros, listOpeners] = await Promise.all([
      this.memberCounts(ctx, filters, now),
      this.photoCounts(ctx, filters),
      this.auraByWeek(ctx, filters),
      this.encuentrosInRange(ctx, filters),
      this.countListOpeners(ctx, filters),
    ]);
    this.log.debug(
      { encuentros: encuentros.length, weeks: aura.weeks.length },
      "analytics community computed",
    );
    return {
      participation: { ...members.participation, ...photos },
      aura,
      encuentros,
      agora: { ...members.agora, listOpeners },
    };
  }

  /**
   * Participación y entrada a Ágora, en UNA pasada sobre los alumnos activos.
   * La visibilidad se resuelve fila a fila con `resolveCommunityVisibility`
   * (el día local de cada sede, edad, país, consentimiento y fecha de corte).
   */
  private async memberCounts(
    ctx: TenantContext,
    filters: AnalyticsFilters,
    now: Date,
  ): Promise<{
    participation: Omit<
      CommunityParticipation,
      "photosApproved" | "photosPending"
    >;
    agora: Omit<CommunityAgora, "listOpeners">;
  }> {
    const { conditions: scope } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.users.branchId,
    });

    const rows = await this.db
      .select({
        dateOfBirth: schema.users.dateOfBirth,
        branchCountry: schema.branches.country,
        branchTimezone: schema.branches.timezone,
        general: schema.memberProfiles.communityGeneral,
        attendees: schema.memberProfiles.communityVisible,
        olimpo: schema.memberProfiles.communityOlimpo,
        consentVersion: schema.memberProfiles.communityConsentVersion,
        agoraSeenAt: schema.memberProfiles.agoraSeenAt,
        ...consentColumns,
      })
      .from(schema.users)
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .leftJoin(
        schema.memberProfiles,
        and(
          tenantWhere(schema.memberProfiles, ctx),
          eq(schema.memberProfiles.userId, schema.users.id),
        ),
      )
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.role, "member"),
          isNull(schema.users.deletedAt),
          activeMemberExists(schema.users.id, ctx),
          ...scope,
        ),
      );

    // El corte se lee UNA vez para todos.
    const consentCutoff = await getConsentCutoff(this.db, ctx);
    const since7 = now.getTime() - AGORA_SHORT_DAYS * 86_400_000;
    const since30 = now.getTime() - AGORA_LONG_DAYS * 86_400_000;

    let appearing = 0;
    let hidden = 0;
    let minors = 0;
    let consentPending = 0;
    let visitedLast7Days = 0;
    let visitedLast30Days = 0;
    for (const row of rows) {
      const todayLocal = todayInTz(
        row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE,
        now,
      );
      const visibility = resolveCommunityVisibility({
        general: row.general ?? null,
        attendees: row.attendees ?? null,
        olimpo: row.olimpo ?? null,
        dateOfBirth: row.dateOfBirth,
        branchCountry: row.branchCountry ?? "AR",
        todayLocal,
        ...consentFacts(row, consentCutoff),
      });
      if (isMinor(row.dateOfBirth, todayLocal)) {
        minors += 1;
      } else {
        if (visibility.general) appearing += 1;
        else hidden += 1;
        if (row.consentVersion === null || row.consentVersion === undefined) {
          consentPending += 1;
        }
      }
      if (row.agoraSeenAt) {
        const seen = new Date(row.agoraSeenAt).getTime();
        if (seen >= since30) visitedLast30Days += 1;
        if (seen >= since7) visitedLast7Days += 1;
      }
    }

    return {
      participation: {
        activeMembers: rows.length,
        appearing,
        hidden,
        minors,
        consentPending,
      },
      agora: { visitedLast7Days, visitedLast30Days },
    };
  }

  /**
   * Alumnos activos del alcance con foto aprobada y con foto pendiente de
   * revisión (solo las subidas por el alumno, como la cola del equipo).
   */
  private async photoCounts(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<Pick<CommunityParticipation, "photosApproved" | "photosPending">> {
    const { conditions: scope } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.users.branchId,
    });
    const [row] = await this.db
      .select({
        approved: sql<number>`COUNT(DISTINCT CASE WHEN ${schema.memberPhotos.status} = 'aprobada' THEN ${schema.memberPhotos.userId} END)`,
        pending: sql<number>`COUNT(DISTINCT CASE WHEN ${schema.memberPhotos.status} = 'pendiente' AND ${schema.memberPhotos.origin} = 'alumno' THEN ${schema.memberPhotos.userId} END)`,
      })
      .from(schema.memberPhotos)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.memberPhotos.userId),
        ),
      )
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.memberPhotos, ctx),
          inArray(schema.memberPhotos.status, ["aprobada", "pendiente"]),
          eq(schema.users.role, "member"),
          isNull(schema.users.deletedAt),
          activeMemberExists(schema.users.id, ctx),
          ...scope,
        ),
      );
    return {
      photosApproved: Number(row?.approved ?? 0),
      photosPending: Number(row?.pending ?? 0),
    };
  }

  /** Aura por semana (regalos y entregas de El Templo) + totales del rango. */
  private async auraByWeek(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<CommunityAnalytics["aura"]> {
    // Regalos: la sede es la de la clase (`aura_gifts.branch_id`).
    const { conditions: giftScope } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.auraGifts.branchId,
    });
    const giftRange = rangeConditions(
      schema.auraGifts.sessionDate,
      filters.dateFrom,
      filters.dateTo,
    );
    const giftWeek = weekStartSql(schema.auraGifts.sessionDate);
    const giftRows = await this.db
      .select({
        weekStart: giftWeek,
        studentGifts: sql<number>`COALESCE(SUM(${schema.auraGifts.giverKind} = 'alumno'), 0)`,
        coachGifts: sql<number>`COALESCE(SUM(${schema.auraGifts.giverKind} = 'profe'), 0)`,
        givers: sql<number>`COUNT(DISTINCT CASE WHEN ${schema.auraGifts.giverKind} = 'alumno' THEN ${schema.auraGifts.giverUserId} END)`,
        receivers: sql<number>`COUNT(DISTINCT ${schema.auraGifts.receiverUserId})`,
      })
      .from(schema.auraGifts)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.auraGifts.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.auraGifts, ctx),
          eq(schema.auraGifts.status, "vigente"),
          ...giftScope,
          ...giftRange,
        ),
      )
      .groupBy(giftWeek);

    const [giftTotal] = await this.db
      .select({
        givers: sql<number>`COUNT(DISTINCT CASE WHEN ${schema.auraGifts.giverKind} = 'alumno' THEN ${schema.auraGifts.giverUserId} END)`,
        receivers: sql<number>`COUNT(DISTINCT ${schema.auraGifts.receiverUserId})`,
      })
      .from(schema.auraGifts)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.auraGifts.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.auraGifts, ctx),
          eq(schema.auraGifts.status, "vigente"),
          ...giftScope,
          ...giftRange,
        ),
      );

    // Entregas de El Templo: `aura_grants` no tiene sede, se acota por la sede
    // del alumno que recibió.
    const { conditions: grantScope } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.users.branchId,
    });
    // Columna LITERAL (no `${schema.auraGrants...}`): esta constante es un
    // statement aparte y una referencia a la tabla acá se leería como un acceso
    // sin `tenantWhere`; el acceso real es el `.from()` de abajo.
    const grantWeek = sql<string>`DATE_FORMAT(DATE_SUB(DATE(aura_grants.created_at), INTERVAL WEEKDAY(aura_grants.created_at) DAY), '%Y-%m-%d')`;
    const grantRows = await this.db
      .select({
        weekStart: grantWeek,
        grants: sql<number>`COUNT(*)`,
        amount: sql<number>`COALESCE(SUM(${schema.auraGrants.amount}), 0)`,
      })
      .from(schema.auraGrants)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.auraGrants.userId),
        ),
      )
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.auraGrants, ctx),
          eq(schema.auraGrants.status, "vigente"),
          ...grantScope,
          ...rangeConditions(
            schema.auraGrants.createdAt,
            filters.dateFrom,
            filters.dateTo,
          ),
        ),
      )
      .groupBy(grantWeek);

    const byWeek = new Map<string, CommunityAuraWeek>();
    const weekOf = (weekStart: string): CommunityAuraWeek => {
      let week = byWeek.get(weekStart);
      if (!week) {
        week = {
          weekStart,
          studentGifts: 0,
          coachGifts: 0,
          grants: 0,
          grantsAura: 0,
          givers: 0,
          receivers: 0,
        };
        byWeek.set(weekStart, week);
      }
      return week;
    };
    // Con rango completo se muestran también las semanas sin movimiento.
    if (filters.dateFrom !== undefined && filters.dateTo !== undefined) {
      const last = mondayOf(addDays(filters.dateTo, -1));
      for (let w = mondayOf(filters.dateFrom); w <= last; w = addDays(w, 7)) {
        weekOf(w);
      }
    }
    for (const r of giftRows) {
      const week = weekOf(r.weekStart);
      week.studentGifts = Number(r.studentGifts);
      week.coachGifts = Number(r.coachGifts);
      week.givers = Number(r.givers);
      week.receivers = Number(r.receivers);
    }
    for (const r of grantRows) {
      const week = weekOf(r.weekStart);
      week.grants = Number(r.grants);
      week.grantsAura = Number(r.amount);
    }

    const weeks = [...byWeek.values()].sort((a, b) =>
      a.weekStart.localeCompare(b.weekStart),
    );
    const totals: CommunityAuraTotals = {
      studentGifts: weeks.reduce((s, w) => s + w.studentGifts, 0),
      coachGifts: weeks.reduce((s, w) => s + w.coachGifts, 0),
      grants: weeks.reduce((s, w) => s + w.grants, 0),
      grantsAura: weeks.reduce((s, w) => s + w.grantsAura, 0),
      givers: Number(giftTotal?.givers ?? 0),
      receivers: Number(giftTotal?.receivers ?? 0),
    };
    return { weeks, totals };
  }

  /**
   * Encuentros del rango (por `encuentro_date`), los más recientes primero.
   * Los encuentros son del país, no de una sede: con `branchId` se listan los
   * del país de esa sede y las inscripciones se cuentan solo de alumnos de esa
   * sede; con país, los de ese país.
   */
  private async encuentrosInRange(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<CommunityEncuentroRow[]> {
    let country: string | undefined = filters.country;
    if (filters.branchId !== undefined) {
      const [branch] = await this.db
        .select({ country: schema.branches.country })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx),
            eq(schema.branches.id, filters.branchId),
          ),
        );
      if (!branch) return [];
      country = branch.country;
    }

    const rows = await this.db
      .select({
        id: schema.encuentros.id,
        title: schema.encuentros.title,
        date: schema.encuentros.encuentroDate,
        status: schema.encuentros.status,
        capacity: schema.encuentros.capacity,
        going: sql<number>`COALESCE(SUM(CASE WHEN ${schema.users.id} IS NOT NULL AND ${schema.encuentroInscripciones.status} = 'asiste' THEN 1 ELSE 0 END), 0)`,
        waiting: sql<number>`COALESCE(SUM(CASE WHEN ${schema.users.id} IS NOT NULL AND ${schema.encuentroInscripciones.status} = 'espera' THEN 1 ELSE 0 END), 0)`,
        left: sql<number>`COALESCE(SUM(CASE WHEN ${schema.users.id} IS NOT NULL AND ${schema.encuentroInscripciones.status} = 'baja' THEN 1 ELSE 0 END), 0)`,
      })
      .from(schema.encuentros)
      .leftJoin(
        schema.encuentroInscripciones,
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.encuentroId, schema.encuentros.id),
        ),
      )
      .leftJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.encuentroInscripciones.userId),
          filters.branchId !== undefined
            ? eq(schema.users.branchId, filters.branchId)
            : undefined,
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentros, ctx),
          country !== undefined
            ? eq(schema.encuentros.country, country)
            : undefined,
          ...rangeConditions(
            schema.encuentros.encuentroDate,
            filters.dateFrom,
            filters.dateTo,
          ),
        ),
      )
      .groupBy(schema.encuentros.id)
      .orderBy(
        desc(schema.encuentros.encuentroDate),
        desc(schema.encuentros.id),
      )
      .limit(MAX_ENCUENTROS);

    return rows.map((r) => ({
      title: r.title,
      date: String(r.date),
      cancelled: r.status === "cancelado",
      going: Number(r.going),
      waiting: Number(r.waiting),
      left: Number(r.left),
      capacity: r.capacity === null ? null : Number(r.capacity),
    }));
  }

  /** Alumnos distintos que abrieron la lista de "quién va a su clase" en el rango. */
  private async countListOpeners(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<number> {
    const { conditions: scope } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.users.branchId,
    });
    const [row] = await this.db
      .select({
        openers: sql<number>`COUNT(DISTINCT ${schema.communityListOpens.userId})`,
      })
      .from(schema.communityListOpens)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.communityListOpens.userId),
        ),
      )
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.communityListOpens, ctx),
          ...scope,
          ...rangeConditions(
            schema.communityListOpens.sessionDate,
            filters.dateFrom,
            filters.dateTo,
          ),
        ),
      );
    return Number(row?.openers ?? 0);
  }
}
