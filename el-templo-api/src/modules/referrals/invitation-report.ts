// Módulo: referrals — reporte del programa de Invitaciones (Fase 194-20, D-19)
//
// KPIs por mes de cohorte, para gestión:
//   - INVITADOS: toda persona que llegó invitada por otro socio, con pase de invitado
//     o sin pase (anotada "invitado por" en el alta, o asignada después desde la
//     ficha). Se cuenta UNA vez por persona: quien usó un pase y después compró
//     tiene las dos filas (`invitations` + `referrals`) y sigue siendo un invitado.
//     Compraron = la persona pagó un plan (pase convertido o vínculo `qualified`).
//     Tasa = compraron / invitados, por COHORTE (una compra de hoy suma al mes en
//     que la persona llegó, no al de la compra);
//   - PASES: el mismo corte pero solo de los pases de invitado (una fila por pase),
//     con su propia conversión: los invitados sin pase se anotan casi siempre al
//     pagar, así que mezclarlos en una sola tasa taparía si los pases funcionan;
//   - invitados activos totales (hoy con cobertura de MEMBRESÍA, D-10d), con pase o
//     sin pase;
//   - monto de descuentos por mes Y por moneda, de `referral_credits` (el "monto del
//     programa"). NUNCA se suman monedas distintas (ARS con EUR): la salida trae una
//     fila por (mes, moneda).
//
// MES DE UN PASE = `invitations.quota_month` ('YYYY-MM' en la tz de la sede del
// invitador, el mismo mes que consume el cupo; columna indexada). MES DE UN
// VÍNCULO SIN PASE = mes de `referrals.created_at` (cuándo el sistema se enteró del
// vínculo, igual criterio que el `qualified_at` de la atribución retroactiva), con
// el mismo DATE_FORMAT que los descuentos. MES DE UNA PERSONA = el más viejo de los
// suyos (el pase va antes que el vínculo que nace al comprar). Las invitaciones
// anuladas (`voided`) no cuentan en ningún KPI.
//
// ALCANCE: agregado de todo el gimnasio. Un rol de alcance por país (admin/gestión)
// recibe `country` y ve solo lo de sedes de su país: el pase por la sede del pase,
// el invitado sin pase por la sede del socio, los créditos por la sede de la sub.
// El owner no pasa país y ve ambos (los montos ya separados por moneda).
//
// AISLAMIENTO: `tenantWhere` en cada tabla de cada statement; `tenant_id` sale del
// `ctx` del servidor.
import { and, asc, eq, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  DEFAULT_TENANT_TIMEZONE,
  shiftMonth,
  todayInTz,
} from "../shared/date-utils";
import { BadRequestError } from "../shared/errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { CountryCode } from "../shared/country-scope";
import { deriveMembershipCoveredUntilBatch } from "../subscriptions/coverage";

type DbInstance = MySql2Database<typeof schema>;

/** Meses que cubre el reporte por defecto (el actual + los 11 anteriores). */
const DEFAULT_MONTHS = 12;
/** Tope del rango pedido (evita una respuesta enorme por un `from` absurdo). */
const MAX_RANGE_MONTHS = 36;

export interface InvitationReportFilters {
  /** 'YYYY-MM' inclusive. Default: 11 meses antes de `to`. */
  from?: string;
  /** 'YYYY-MM' inclusive. Default: el mes actual. */
  to?: string;
  /** Solo para roles de alcance por país. */
  country?: CountryCode;
}

export interface InvitationReportMonth {
  month: string;
  /** Personas invitadas (con pase o sin pase) cuyo mes de cohorte es este. */
  invited: number;
  /** De `invited`, las que compraron un plan. */
  converted: number;
  /** converted / invited (0 si no hubo invitados), 4 decimales. */
  conversionRate: number;
  /** Pases de invitado activados en el mes (una fila por pase). */
  passes: number;
  /** De `passes`, los convertidos. */
  passesConverted: number;
  /** passesConverted / passes (0 si no hubo pases), 4 decimales. */
  passConversionRate: number;
}

export interface InvitationReportDiscount {
  month: string;
  currency: string;
  /** Suma de `referral_credits.amount` del mes en ESA moneda. */
  amount: number;
  /** Cantidad de cobros con descuento. */
  credits: number;
}

export interface InvitationReport {
  from: string;
  to: string;
  /** Un elemento por mes del rango (con ceros), del más viejo al más nuevo. */
  months: InvitationReportMonth[];
  totals: Omit<InvitationReportMonth, "month">;
  /** Invitados distintos (con pase o sin pase) con membresía vigente hoy. */
  activeInvitees: number;
  /** Una fila por (mes, moneda) con descuentos, sin sumar monedas distintas. */
  discounts: InvitationReportDiscount[];
}

/** Primer día del mes siguiente a `month` ('YYYY-MM' -> 'YYYY-MM-01'). */
// La versión anterior devolvía el primer día del MISMO mes ('2026-11' ->
// '2026-11-01'), así que el reporte dejaba afuera los descuentos del mes `to`
// (por defecto, el mes en curso).
function nextMonthStart(month: string): string {
  return `${shiftMonth(month, 1)}-01`;
}

/** Todos los meses de `from` a `to` inclusive ('YYYY-MM'). Ambos ya validados. */
export function monthsBetween(from: string, to: string): string[] {
  const result: string[] = [];
  for (let month = from; month <= to; month = shiftMonth(month, 1)) {
    result.push(month);
  }
  return result;
}

function rate(converted: number, total: number): number {
  return total === 0 ? 0 : Math.round((converted / total) * 1e4) / 1e4;
}

type MonthCounts = Pick<
  InvitationReportMonth,
  "invited" | "converted" | "passes" | "passesConverted"
>;

/** Agrega las dos tasas a los conteos de un mes (o del total). */
function withRates(counts: MonthCounts): Omit<InvitationReportMonth, "month"> {
  return {
    ...counts,
    conversionRate: rate(counts.converted, counts.invited),
    passConversionRate: rate(counts.passesConverted, counts.passes),
  };
}

/** Una fila de origen: un pase de invitado o un vínculo de invitación. */
export interface InviteeRow {
  userId: number;
  /** 'YYYY-MM' de cohorte de la fila. */
  month: string;
  converted: boolean;
  /** País de la sede de la fila (null = socio sin sede). */
  country: string | null;
}

/** Una persona invitada: sus filas ya fusionadas. */
export interface Invitee extends InviteeRow {
  hasPass: boolean;
}

/**
 * Fusiona pases y vínculos en UNA entrada por persona. Mes = el más viejo de sus
 * filas; compró = alguna fila convertida; país = el del pase más viejo si tuvo pase
 * (es donde la trajeron a probar), si no el de su vínculo.
 */
export function mergeInvitees(
  passes: InviteeRow[],
  links: InviteeRow[],
): Invitee[] {
  const byUser = new Map<number, Invitee>();
  const add = (row: InviteeRow, isPass: boolean): void => {
    const current = byUser.get(row.userId);
    if (!current) {
      byUser.set(row.userId, { ...row, hasPass: isPass });
      return;
    }
    current.converted = current.converted || row.converted;
    if (row.month < current.month) current.month = row.month;
  };
  // Pases primero y del más viejo al más nuevo: así el país de la persona queda
  // el de su primer pase; el vínculo solo lo pone si nunca tuvo pase.
  const passesByMonth = [...passes].sort((a, b) =>
    a.month.localeCompare(b.month),
  );
  for (const row of passesByMonth) add(row, true);
  for (const row of links) add(row, false);
  return [...byUser.values()];
}

export class InvitationReportService {
  constructor(private readonly db: DbInstance) {}

  /** Reporte D-19 del gimnasio de `ctx`. */
  async getReport(
    ctx: TenantContext,
    filters: InvitationReportFilters = {},
  ): Promise<InvitationReport> {
    const { from, to } = this.resolveRange(filters);

    const { passes, people } = await this.loadInvitees(ctx, filters.country);

    const months = monthsBetween(from, to).map(
      (month): InvitationReportMonth => {
        const peopleOfMonth = people.filter((p) => p.month === month);
        const passesOfMonth = passes.filter((p) => p.month === month);
        return {
          month,
          ...withRates({
            invited: peopleOfMonth.length,
            converted: peopleOfMonth.filter((p) => p.converted).length,
            passes: passesOfMonth.length,
            passesConverted: passesOfMonth.filter((p) => p.converted).length,
          }),
        };
      },
    );
    const sum = (key: keyof MonthCounts): number =>
      months.reduce((total, m) => total + m[key], 0);
    const totals = withRates({
      invited: sum("invited"),
      converted: sum("converted"),
      passes: sum("passes"),
      passesConverted: sum("passesConverted"),
    });

    return {
      from,
      to,
      months,
      totals,
      activeInvitees: await this.countActiveInvitees(
        ctx,
        people.map((p) => p.userId),
      ),
      discounts: await this.loadDiscounts(ctx, from, to, filters.country),
    };
  }

  /** Rango por defecto y validación (T-194-69: el querystring ya trae el patrón). */
  private resolveRange(filters: InvitationReportFilters): {
    from: string;
    to: string;
  } {
    const to = filters.to ?? todayInTz(DEFAULT_TENANT_TIMEZONE).slice(0, 7);
    const from = filters.from ?? shiftMonth(to, -(DEFAULT_MONTHS - 1));
    if (from > to) {
      throw new BadRequestError(
        "El mes inicial no puede ser posterior al final",
      );
    }
    if (monthsBetween(from, to).length > MAX_RANGE_MONTHS) {
      throw new BadRequestError(
        `El rango no puede superar ${MAX_RANGE_MONTHS} meses`,
      );
    }
    return { from, to };
  }

  /**
   * Todos los pases (activos) y todas las personas invitadas del gimnasio, ya con su
   * mes de cohorte y si compraron. SIN acotar al rango: el mes de una persona es el
   * más viejo de sus filas, y una fila fuera del rango puede correrla de mes.
   * Dos queries (pases y vínculos), el cruce por persona se hace en memoria: son
   * decenas o cientos de filas por gimnasio.
   */
  private async loadInvitees(
    ctx: TenantContext,
    country?: CountryCode,
  ): Promise<{ passes: InviteeRow[]; people: Invitee[] }> {
    const i = schema.invitations;
    const passRows = await this.db
      .select({
        userId: i.invitedUserId,
        month: i.quotaMonth,
        convertedAt: i.convertedAt,
        country: schema.branches.country,
      })
      .from(i)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, i.branchId),
        ),
      )
      .where(and(tenantWhere(i, ctx), eq(i.status, "active")));

    const r = schema.referrals;
    // Mismo texto en SELECT y sin parámetros (ver `loadDiscounts`).
    /* tenant-safe: fragmento de expresión (mes del vínculo) que solo viaja dentro
       de la query de abajo, que acota referrals con tenantWhere. */
    const linkMonth = sql<string>`DATE_FORMAT(${r.createdAt}, '%Y-%m')`;
    const linkRows = await this.db
      .select({
        userId: r.referredId,
        month: linkMonth,
        status: r.status,
        country: schema.branches.country,
      })
      .from(r)
      .innerJoin(
        schema.users,
        and(tenantWhere(schema.users, ctx), eq(schema.users.id, r.referredId)),
      )
      // LEFT: un socio sin sede igual es un invitado (solo queda afuera si se
      // filtra por país, porque no se sabe de cuál es).
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(tenantWhere(r, ctx));

    const passes: InviteeRow[] = passRows.map((row) => ({
      userId: row.userId,
      month: row.month,
      converted: row.convertedAt !== null,
      country: row.country,
    }));
    const links: InviteeRow[] = linkRows.map((row) => ({
      userId: row.userId,
      month: row.month,
      converted: row.status === "qualified",
      country: row.country,
    }));
    const people = mergeInvitees(passes, links).filter(
      (p) => !country || p.country === country,
    );
    return {
      passes: passes.filter((p) => !country || p.country === country),
      people,
    };
  }

  /**
   * Invitados DISTINTOS (con pase o sin pase) con cobertura de membresía hoy. No
   * acotado al rango: es un total. Una query de coberturas para todos los ids.
   */
  private async countActiveInvitees(
    ctx: TenantContext,
    userIds: number[],
  ): Promise<number> {
    if (userIds.length === 0) return 0;
    const covered = await deriveMembershipCoveredUntilBatch(
      this.db,
      userIds,
      ctx,
    );
    const today = todayInTz(DEFAULT_TENANT_TIMEZONE);
    let active = 0;
    for (const coveredUntil of covered.values()) {
      if (coveredUntil !== null && coveredUntil >= today) active++;
    }
    return active;
  }

  /**
   * Descuentos del programa por mes y moneda: `SUM(referral_credits.amount)` unido a
   * la sub del cobro para saber la moneda. El mes es el de `referral_credits.created_at`
   * (cuándo se aplicó el descuento).
   */
  private async loadDiscounts(
    ctx: TenantContext,
    from: string,
    to: string,
    country?: CountryCode,
  ): Promise<InvitationReportDiscount[]> {
    // El formato va como SQL literal: el mismo texto en SELECT y GROUP BY (con un
    // parámetro, MySQL no puede probar que las dos expresiones son la misma).
    /* tenant-safe: fragmento de expresión (mes del crédito) que solo viaja dentro
       de la query de abajo, que acota referral_credits con tenantWhere. */
    const monthExpr = sql<string>`DATE_FORMAT(${schema.referralCredits.createdAt}, '%Y-%m')`;
    const rows = await this.db
      .select({
        month: monthExpr,
        currency: schema.subscriptions.currency,
        amount: sql<number>`SUM(${schema.referralCredits.amount})`,
        credits: sql<number>`COUNT(*)`,
      })
      .from(schema.referralCredits)
      .innerJoin(
        schema.subscriptions,
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, schema.referralCredits.subscriptionId),
        ),
      )
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.subscriptions.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.referralCredits, ctx),
          // Constantes 'YYYY-MM-DD': MySQL las interpreta en la misma zona de sesión
          // que el DATE_FORMAT de arriba (un `Date` de JS viajaría en la del proceso).
          sql`${schema.referralCredits.createdAt} >= ${`${from}-01`}`,
          sql`${schema.referralCredits.createdAt} < ${nextMonthStart(to)}`,
          country ? eq(schema.branches.country, country) : undefined,
        ),
      )
      .groupBy(monthExpr, schema.subscriptions.currency)
      .orderBy(asc(monthExpr), asc(schema.subscriptions.currency));
    return rows.map((row) => ({
      month: row.month,
      currency: row.currency,
      amount: Number(row.amount),
      credits: Number(row.credits),
    }));
  }
}
