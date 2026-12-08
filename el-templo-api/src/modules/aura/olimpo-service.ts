// Module: aura — lectura del Olimpo (fase 221, COM-01 a COM-05, D-06 a D-17)
/**
 * Arma la respuesta de `GET /api/members/aura/olimpo`: quién ve el Olimpo, qué
 * sedes puede elegir, qué tablas hay, los períodos de la tabla elegida y la lista
 * ya ordenada, con su puesto, la marca de empate, el corte en 10 y el puesto propio.
 *
 * Decisiones que implementa:
 * - D-17 / 218 D-03 (reciprocidad): el servidor decide quién ve el Olimpo. Quien
 *   no puede (oculto, menor, sin plan) recibe el motivo y NINGUNA lista: ni filas,
 *   ni tablas, ni sedes, ni un nombre. Ese corte es lo PRIMERO que corre, antes de
 *   leer sedes, alumnos o Aura: el orden de los pasos importa.
 * - COM-05 / D-11: la lista sale de la intersección entre la suma de la semana y
 *   `olimpoMemberRows` (la única puerta de privacidad). Nadie oculto, menor, sin
 *   plan, del equipo o de otro país figura, aunque sume más Aura que todos.
 * - D-06 / D-07 / D-14 / D-14b: puestos, empates y corte los reparte `rankOlimpo`.
 *   La respuesta nunca trae más de `OLIMPO_BOARD_SIZE` filas.
 * - D-15: el puesto propio se calcula para quien pide y para nadie más.
 * - D-16 / DP-7: el período pasado se calcula en el momento, con el mismo código.
 * - DP-8: el período empieza según la hora de la sede de quien mira.
 * - D-29: cada tabla decide el tamaño de su período (`period`: semana o mes). El
 *   parámetro `periodo` (esta | pasada) se lee según la tabla elegida, y
 *   `periods` trae las fechas de ESA tabla (primer y último día, ambos
 *   incluidos): la app no calcula fechas.
 * - DP-20: el equipo ve el Olimpo y no figura (`me` es null).
 * - DP-22: el servidor arma las sedes que puede ver cada uno; una sede fuera de
 *   esa lista es 403.
 *
 * Cada fila lleva solo nombre de pila, inicial, foto, Aura, puesto y marcas. Ningún
 * id de usuario sale de acá: para pedir el desglose de una fila, cada una lleva
 * una clave opaca (`ref`, ver `olimpo-row-ref.ts`).
 *
 * `getBreakdown` (2026-12-08) arma el desglose del Aura de la fila tocada. Corre
 * las MISMAS compuertas que la lista (acceso, sedes, `olimpoCountryEntries`): solo
 * hay desglose de quien figura hoy en esa tabla, esa sede y ese período.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { resolveCommunityPhotos } from "../members/profile-photo-service";
import {
  getViewerCommunityState,
  olimpoMemberRows,
  type OlimpoMemberRow,
} from "../scheduling/community-service";
import { isMinor, olimpoAccess } from "../scheduling/community-visibility";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../shared/errors";
import { membershipInEffectSql } from "../shared/membership";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  buildOlimpoBreakdown,
  olimpoBreakdownGrantIds,
  olimpoBreakdownInscripcionIds,
  olimpoBreakdownRows,
  olimpoGrantReasons,
  type OlimpoBreakdownView,
} from "./olimpo-breakdown";
import { encuentroLabelInfo } from "./encuentro-label-inputs";
import { rankOlimpo } from "./olimpo-rank";
import { olimpoRowRef, olimpoRowRefMatches } from "./olimpo-row-ref";
import type { OlimpoBreakdownQuery, OlimpoQuery } from "./olimpo-schemas";
import {
  OLIMPO_BOARD_SIZE,
  OLIMPO_TABLES,
  olimpoTable,
  type OlimpoMeasure,
  type OlimpoTableDef,
} from "./olimpo-tables";
import { weeklyAuraTotals } from "./olimpo-totals";
import {
  OLIMPO_PERIOD_KEYS,
  olimpoPeriodWindow,
  type OlimpoPeriodKey,
  type OlimpoPeriodKind,
  type OlimpoPeriodWindow,
} from "./olimpo-period";

type DbInstance = MySql2Database<typeof schema>;

/** Clave de la lista de todas las sedes del país. */
export const OLIMPO_ALL_SCOPE = "todas";
/** Nombre de la lista general (sin la palabra de la que se huye). */
export const OLIMPO_ALL_SCOPE_NAME = "Todas las sedes";

export type OlimpoAccessReasonCode = "ok" | "sin_plan" | "menor" | "oculto";

export interface OlimpoScope {
  key: string;
  name: string;
  mine: boolean;
}

export interface OlimpoRowView {
  rank: number;
  shared: boolean;
  repeat: boolean;
  firstName: string;
  lastInitial: string | null;
  photoUrl: string | null;
  aura: number;
  isMe: boolean;
  /** Clave opaca para pedir el desglose de esta fila. */
  ref: string;
}

export interface OlimpoMeView {
  kind: "puesto" | "sin_aura" | "otra_sede";
  rank: number | null;
  aura: number;
  tiedWith: number;
  /** Puesto distinto inmediatamente superior (solo puesto y Aura, sin nombre). */
  above: { rank: number; aura: number } | null;
  branchName: string | null;
  /** Clave opaca del desglose propio; solo con `puesto`. */
  ref: string | null;
}

export interface OlimpoBoardView {
  rows: OlimpoRowView[];
  cut: { more: number; aura: number } | null;
  me: OlimpoMeView | null;
}

export interface OlimpoResponse {
  access: { canSee: boolean; reason: OlimpoAccessReasonCode };
  tables: Array<{
    key: string;
    measure: OlimpoMeasure;
    measureName: string;
    name: string;
    blurb: string;
    rule: string;
    period: OlimpoPeriodKind;
  }>;
  scopes: OlimpoScope[];
  /** Los períodos de la tabla ELEGIDA, en el orden esta, pasada. */
  periods: Array<{ key: OlimpoPeriodKey; start: string; end: string }>;
  selected: { table: string; scope: string; period: OlimpoPeriodKey } | null;
  board: OlimpoBoardView | null;
}

/** Quien sumó en ese período Y puede figurar hoy en el Olimpo del país. */
export interface OlimpoCountryEntry {
  userId: number;
  branchId: number | null;
  aura: number;
  lastAt: number;
  lastId: number;
}

/**
 * Los alumnos del país que sumaron Aura en el período de la tabla y pueden
 * figurar, con su suma. La usa también el aviso del lunes (plan 12): por eso no recibe a quien
 * mira.
 *
 * Orden: PRIMERO la suma de la semana (usa el índice de la migración 0368 y trae
 * solo a quienes tuvieron movimientos), nos quedamos con los que tienen más de 0
 * (D-04) y DESPUÉS se pide la visibilidad solo de ellos. Así no se leen todos los
 * alumnos activos del país en cada pedido.
 *
 * `entries` es la intersección "tiene total Y está en la lista de miembros": es la
 * compuerta real de privacidad. Quien suma pero no está en `members` (oculto,
 * menor, sin plan, del equipo, de otro país o sin nombre de pila para mostrar)
 * sigue sumando Aura, pero acá se descarta.
 */
export async function olimpoCountryEntries(
  db: DbInstance,
  ctx: TenantContext,
  input: {
    country: string;
    timezone: string;
    table: OlimpoTableDef;
    period: OlimpoPeriodKey;
    now: Date;
  },
): Promise<{
  window: OlimpoPeriodWindow;
  members: Map<number, OlimpoMemberRow>;
  entries: OlimpoCountryEntry[];
}> {
  const window = olimpoPeriodWindow(
    input.table.period,
    input.timezone,
    input.now,
    input.period,
  );
  const totals = await weeklyAuraTotals(db, ctx, input.table, window);

  const withAura: number[] = [];
  for (const [userId, total] of totals) {
    if (total.aura > 0) withAura.push(userId);
  }

  const memberRows = await olimpoMemberRows(db, ctx, {
    country: input.country,
    now: input.now,
    userIds: withAura,
  });
  // Sin nombre de pila no hay nada que mostrar: no figura (como si estuviera oculto).
  const members = new Map<number, OlimpoMemberRow>(
    memberRows
      .filter((m) => m.firstName.trim() !== "")
      .map((m) => [m.userId, m]),
  );

  const entries: OlimpoCountryEntry[] = [];
  for (const userId of withAura) {
    const member = members.get(userId);
    const total = totals.get(userId);
    if (!member || !total) continue;
    entries.push({
      userId,
      branchId: member.branchId,
      aura: total.aura,
      lastAt: total.lastAt,
      lastId: total.lastId,
    });
  }
  return { window, members, entries };
}

/**
 * Las sedes que puede elegir quien mira, en el orden en que se dibujan, y la que
 * viene elegida. `branches` ya viene filtrado (país, activas, no virtuales).
 *
 * - Plan de una sede: la suya y "Todas las sedes".
 * - Plan de todas las sedes o equipo: "Todas las sedes", la suya y las demás por
 *   orden alfabético.
 */
export function olimpoScopes(input: {
  branches: ReadonlyArray<{ id: number; name: string }>;
  viewerBranchId: number | null;
  allBranches: boolean;
}): { scopes: OlimpoScope[]; defaultScope: string } {
  const all: OlimpoScope = {
    key: OLIMPO_ALL_SCOPE,
    name: OLIMPO_ALL_SCOPE_NAME,
    mine: false,
  };
  const own = input.branches.find((b) => b.id === input.viewerBranchId);
  const mine: OlimpoScope | null = own
    ? { key: String(own.id), name: own.name, mine: true }
    : null;
  const defaultScope = mine ? mine.key : OLIMPO_ALL_SCOPE;

  if (!input.allBranches) {
    return { scopes: mine ? [mine, all] : [all], defaultScope };
  }
  const others = input.branches
    .filter((b) => b.id !== input.viewerBranchId)
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
    .map<OlimpoScope>((b) => ({
      key: String(b.id),
      name: b.name,
      mine: false,
    }));
  return {
    scopes: mine ? [all, mine, ...others] : [all, ...others],
    defaultScope,
  };
}

/** Lo que comparten la lista y el desglose: quién mira, qué puede elegir y qué eligió. */
type OlimpoSelectionResult =
  | { canSee: false; reason: OlimpoAccessReasonCode }
  | {
      canSee: true;
      state: Awaited<ReturnType<typeof getViewerCommunityState>>;
      branches: Array<{ id: number; name: string }>;
      scopes: OlimpoScope[];
      table: OlimpoTableDef;
      period: OlimpoPeriodKey;
      scope: string;
    };

function emptyResponse(reason: OlimpoAccessReasonCode): OlimpoResponse {
  return {
    access: { canSee: false, reason },
    tables: [],
    scopes: [],
    periods: [],
    selected: null,
    board: null,
  };
}

export class OlimpoService {
  constructor(private readonly fastify: FastifyInstance) {}

  private get db(): DbInstance {
    return this.fastify.db;
  }

  /** ¿Tiene una membresía en vigor de un plan que vale para todas las sedes? */
  private async hasMultiBranchPlan(
    ctx: TenantContext,
    userId: number,
  ): Promise<boolean> {
    const rows = await this.db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          eq(schema.subscriptionPlans.multiBranch, true),
          membershipInEffectSql("subscriptions"),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async branchNameById(
    ctx: TenantContext,
    branchId: number,
  ): Promise<string | null> {
    const [row] = await this.db
      .select({ name: schema.branches.name })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      )
      .limit(1);
    return row?.name ?? null;
  }

  /**
   * Pasos a-f, comunes a la lista y al desglose: quién mira y si puede ver, qué
   * sedes puede elegir y qué tabla, sede y período quedaron elegidos.
   */
  private async resolveSelection(
    ctx: TenantContext,
    userId: number,
    query: OlimpoQuery,
  ): Promise<OlimpoSelectionResult> {
    // a y b. Quién mira y si puede ver. NADA más corre antes de este corte.
    const state = await getViewerCommunityState(this.db, ctx, userId);
    const access = olimpoAccess({
      isStaff: state.isStaff,
      hasPlanInEffect: state.hasPlanInEffect,
      viewerIsMinor: isMinor(
        state.defaultInput.dateOfBirth,
        state.defaultInput.todayLocal,
      ),
      viewerInOlimpo: state.visibility.inOlimpo,
    });
    if (!access.canSeeOlimpo) return { canSee: false, reason: access.reason };

    // c. Sedes del país de quien mira: activas y no virtuales.
    const branches = await this.db
      .select({ id: schema.branches.id, name: schema.branches.name })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.country, state.branchCountry),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      );

    // d y e. Qué sedes puede elegir (DP-22).
    const allBranches =
      state.isStaff || (await this.hasMultiBranchPlan(ctx, userId));
    const { scopes, defaultScope } = olimpoScopes({
      branches,
      viewerBranchId: state.branchId,
      allBranches,
    });

    // f. Selección.
    const table = olimpoTable(query.tabla ?? OLIMPO_TABLES[0].key);
    if (!table) throw new BadRequestError("Esa tabla no existe.");
    const period: OlimpoPeriodKey = query.periodo ?? "esta";
    const scope = query.sede ?? defaultScope;
    if (!scopes.some((s) => s.key === scope)) {
      throw new ForbiddenError("Esa tabla no está disponible.");
    }
    return { canSee: true, state, branches, scopes, table, period, scope };
  }

  async getBoard(
    ctx: TenantContext,
    userId: number,
    query: OlimpoQuery,
    now: Date = new Date(),
  ): Promise<OlimpoResponse> {
    const selection = await this.resolveSelection(ctx, userId, query);
    if (!selection.canSee) return emptyResponse(selection.reason);
    const { state, branches, scopes, table, period, scope } = selection;

    // g. Los dos períodos de la tabla elegida, con la hora de la sede de quien mira.
    const periods = OLIMPO_PERIOD_KEYS.map((key) => {
      const { start, end } = olimpoPeriodWindow(
        table.period,
        state.branchTimezone,
        now,
        key,
      );
      return { key, start, end };
    });

    // h. La lista del país y el recorte por sede.
    const { window, members, entries } = await olimpoCountryEntries(
      this.db,
      ctx,
      {
        country: state.branchCountry,
        timezone: state.branchTimezone,
        table,
        period,
        now,
      },
    );
    const refOf = (targetUserId: number): string =>
      olimpoRowRef({
        tenantId: ctx.tenantId,
        userId: targetUserId,
        tableKey: table.key,
        periodStart: window.start,
      });
    const inScope =
      scope === OLIMPO_ALL_SCOPE
        ? entries
        : entries.filter((e) => e.branchId === Number(scope));

    // i. Puesto propio: el equipo no figura; en la lista de otra sede tampoco.
    const lookingAtOtherBranch =
      scope !== OLIMPO_ALL_SCOPE && Number(scope) !== state.branchId;
    const meUserId = state.isStaff || lookingAtOtherBranch ? null : userId;

    // j. Puestos, corte y puesto propio.
    const ranked = rankOlimpo(inScope, {
      size: OLIMPO_BOARD_SIZE,
      meUserId,
    });

    // k. Fotos SOLO de las filas que se muestran.
    const shownIds = ranked.rows.map((r) => r.userId);
    const photos =
      shownIds.length === 0
        ? new Map<number, { url: string }>()
        : await resolveCommunityPhotos(this.fastify, ctx, shownIds);

    // l. Filas: el id de usuario no se copia a la salida.
    const rows: OlimpoRowView[] = [];
    for (const row of ranked.rows) {
      const member = members.get(row.userId);
      if (!member) continue;
      rows.push({
        rank: row.rank,
        shared: row.shared,
        repeat: row.repeat,
        firstName: member.firstName,
        lastInitial: member.lastInitial,
        photoUrl: photos.get(row.userId)?.url ?? null,
        aura: row.aura,
        isMe: row.userId === userId,
        ref: refOf(row.userId),
      });
    }

    // m. El puesto propio.
    let me: OlimpoMeView | null;
    if (state.isStaff) {
      me = null;
    } else if (lookingAtOtherBranch) {
      const own = branches.find((b) => b.id === state.branchId);
      const branchName =
        own?.name ?? (await this.branchNameById(ctx, state.branchId));
      me = {
        kind: "otra_sede",
        rank: null,
        aura: 0,
        tiedWith: 0,
        above: null,
        branchName,
        ref: null,
      };
    } else if (ranked.me) {
      me = {
        kind: "puesto",
        rank: ranked.me.rank,
        aura: ranked.me.aura,
        tiedWith: ranked.me.tiedWith,
        above: ranked.me.above,
        branchName: null,
        ref: refOf(userId),
      };
    } else {
      me = {
        kind: "sin_aura",
        rank: null,
        aura: 0,
        tiedWith: 0,
        above: null,
        branchName: null,
        ref: null,
      };
    }

    return {
      access: { canSee: true, reason: "ok" },
      tables: OLIMPO_TABLES.map(
        ({ key, measure, measureName, name, blurb, rule, period }) => ({
          key,
          measure,
          measureName,
          name,
          blurb,
          rule,
          period,
        }),
      ),
      scopes,
      periods,
      selected: { table: table.key, scope, period },
      board: { rows, cut: ranked.cut, me },
    };
  }

  /**
   * El desglose del Aura de la fila que se tocó. `query.ref` es la clave opaca
   * que vino en esa fila. Se vuelve a armar la lista de esa tabla, sede y
   * período y se busca a quién corresponde: si ya no figura (se ocultó, quedó
   * sin plan, cambió el período), no hay desglose (404). Quien no puede ver el
   * Olimpo recibe 403 y ningún dato.
   */
  async getBreakdown(
    ctx: TenantContext,
    userId: number,
    query: OlimpoBreakdownQuery,
    now: Date = new Date(),
  ): Promise<OlimpoBreakdownView> {
    const selection = await this.resolveSelection(ctx, userId, query);
    if (!selection.canSee) {
      throw new ForbiddenError("El Olimpo no está disponible.");
    }
    const { state, table, period, scope } = selection;

    const { window, entries } = await olimpoCountryEntries(this.db, ctx, {
      country: state.branchCountry,
      timezone: state.branchTimezone,
      table,
      period,
      now,
    });
    const inScope =
      scope === OLIMPO_ALL_SCOPE
        ? entries
        : entries.filter((e) => e.branchId === Number(scope));
    const target = inScope.find((entry) =>
      olimpoRowRefMatches(
        {
          tenantId: ctx.tenantId,
          userId: entry.userId,
          tableKey: table.key,
          periodStart: window.start,
        },
        query.ref,
      ),
    );
    if (!target) throw new NotFoundError("Ese desglose ya no está disponible.");

    const rows = await olimpoBreakdownRows(this.db, ctx, {
      table,
      window,
      userId: target.userId,
    });
    const reasons = await olimpoGrantReasons(
      this.db,
      ctx,
      target.userId,
      olimpoBreakdownGrantIds(rows),
    );
    const encuentros = await encuentroLabelInfo(
      this.db,
      ctx,
      target.userId,
      olimpoBreakdownInscripcionIds(rows),
    );
    return buildOlimpoBreakdown(rows, reasons, encuentros);
  }
}
