/**
 * Member flows service — altas vs bajas mensuales + detalle de bajas.
 *
 * Pedido del staff (2026-07-10): entender la relación activos↔inactivos mes a
 * mes (altas y bajas en CONTEOS, no porcentajes) y poder bajar la lista de las
 * bajas de un mes con contexto de ficha (antigüedad, cuántas membresías pagó,
 * qué precio pagaba) para buscar patrones de churn.
 *
 * Read-only domain service (misma convención que ChurnService / RenewalService:
 * el monolito `analytics/service.ts` no se toca). Reutiliza el motor de cohorte
 * de vencimiento de la fase 121 (`expiry-cohort.ts`) para que las BAJAS de acá
 * sean EXACTAMENTE las mismas personas que cuenta el churn del tab Retención
 * (mismo denominador, misma ventana, misma madurez). Reemplaza a las métricas
 * legacy `countNewMembers`/`countChurnedMembers` (deprecated en 121 D-09) como
 * fuente de Nuevos/Bajas del tab Miembros.
 *
 * Definiciones (sobre la COBERTURA REAL de la persona en todo el gimnasio —
 * fin efectivo, cargas anuladas fuera, cambio de sede = continuidad; ver
 * `expiry-cohort.ts`):
 *   - BAJA CONFIRMADA (mes M): persona cuya cobertura se cortó en M (último
 *     fin efectivo, D-04) y que NO tuvo otra membresía dentro de la ventana
 *     (D-05), contada solo si su ventana de gracia ya venció (D-08). Si vuelve
 *     más tarde es baja en M y alta (reingreso) en el mes en que volvió.
 *   - BAJA EN GRACIA (mes M): último vencimiento en M que YA OCURRIÓ
 *     (`endDate < hoy`), hace menos de `ventana` días y sin renovar — puede
 *     volver. Va aparte (`bajasEnGracia`, no suma a `bajas`) y el mes queda
 *     marcado provisional. Una sub que vence a futuro dentro del rango NO es
 *     baja de ningún tipo (todavía no venció): solo marca el mes provisional.
 *   - ALTA (mes M): unión person-based de dos fuentes:
 *       (a) inicio de racha de cobertura en M — `startDate` cae en M y NO
 *           existe otra fila de cobertura previa de la persona (cualquier
 *           sede) cuyo fin efectivo llegue hasta `startDate - ventana` días.
 *           Una renovación encadenada, un cambio de plan o de sede NUNCA
 *           cuentan como alta; un reingreso post-churn SÍ; una carga anulada
 *           no es alta. Solo considera subs creadas DESPUÉS de la importación
 *           legacy (ver LEGACY_IMPORT_CUTOFF).
 *       (b) personas importadas del sistema anterior: alta en el mes de su
 *           registro (`users.createdAt`), la única fecha de inicio real que
 *           sobrevivió a la importación.
 *
 * LEGACY_IMPORT_CUTOFF: la base nace con la importación del 2026-03-16 (~5.2k
 * subs, verificado en prod 2026-07-10 — la primera sub de la base es de ese
 * día). Esa importación trajo UNA sub por persona (su último período) y a los
 * ya-inactivos les puso `startDate` = día de importación (4.214 subs con
 * `endDate < startDate`). Por eso los `startDate` importados NO sirven como
 * altas: sobrecuentan renovadores (la racha previa no existe en la base) y
 * concentran un pico falso en 2026-03. Los `endDate` importados sí son reales
 * → las bajas usan toda la historia sin filtro. Si algún día se re-importa la
 * historia completa de períodos, la fuente (b) se elimina.
 *
 * NO usa `user_status_history` ni `users.status`: el estado se recalcula al
 * tocar una sub y en el cron diario, pero no registra el día real en que la
 * cobertura se cortó (una cancelación cargada tarde, una anulación). Las
 * suscripciones son la verdad.
 *
 * SQL-injection: fechas via parámetros (rangeConditions); `windowDays` es un
 * entero validado/acotado en la ruta y pasa por `sql.raw(String(n))` (mismo
 * contrato que el resto del motor). Referencias a la tabla externa dentro de
 * subqueries correlacionadas usan el prefijo literal `subscriptions.` (gotcha
 * documentado en expiry-cohort.ts — Drizzle des-califica columnas en
 * `.select()`).
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import { and, eq, ne, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { applyScope } from "./scope";
// Path directo, NUNCA por el barrel `shared/index.ts` (fase 169).
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { excludeEspecialSubs, excludeInternalSubs } from "./especial-exclusion";
import { bucketExpr, rangeConditions } from "./cohorts";
import {
  expiryCohortConditions,
  lastExpiryPerPersonExpr,
  retainedExpr,
  maturedExpr,
  alreadyEndedExpr,
  annulledSubSql,
  coverageRowSql,
  effectiveEndExpr,
  effectiveEndSql,
  membershipSubjectSql,
  returnedOnExpr,
  RENOVATION_WINDOW_DEFAULT_DAYS,
} from "./expiry-cohort";
import type {
  AnalyticsFilters,
  MemberFlowsResult,
  MemberFlowsPoint,
  ChurnedMemberRow,
} from "./types";

/**
 * Primer instante posterior a la importación legacy del 2026-03-16. Subs con
 * `createdAt` anterior son filas importadas (startDate no confiable, ver doc
 * del módulo). Cortar por día calendario es seguro: un alta real cargada el
 * mismo 16 quedaría igualmente contada en 2026-03 vía su mes de registro.
 */
export const LEGACY_IMPORT_CUTOFF = "2026-03-17";

export class MemberFlowsService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
  ) {}

  /**
   * Serie mensual de altas y bajas (conteos de personas distintas por mes)
   * sobre `[dateFrom, dateTo)`. Las bajas reutilizan la cohorte de vencimiento
   * del churn; `bajasProvisional` marca los meses cuya cohorte todavía no
   * maduró completa (los últimos `window` días).
   *
   * Fase 173 (D-02): `ctx` PRIMERO. Única query de este archivo sobre `users`:
   * `legacyAltasRows` (fuente (b) de altas, personas importadas). `bajasSeries`
   * y `streakAltasRows` leen `subscriptions`, de otra fase.
   */
  async getMonthlyFlows(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<MemberFlowsResult> {
    const window = filters.window ?? RENOVATION_WINDOW_DEFAULT_DAYS;

    const [altasByBucket, bajasByBucket] = await Promise.all([
      this.altasSeries(ctx, filters, window),
      this.bajasSeries(ctx, filters, window),
    ]);

    // Merge both maps over the union of buckets, ascending (YYYY-MM lexical).
    const buckets = new Set<string>([
      ...altasByBucket.keys(),
      ...bajasByBucket.keys(),
    ]);
    const series: MemberFlowsPoint[] = [...buckets]
      .sort((a, b) => a.localeCompare(b))
      .map((bucket) => ({
        bucket,
        altas: altasByBucket.get(bucket) ?? 0,
        bajas: bajasByBucket.get(bucket)?.bajas ?? 0,
        bajasEnGracia: bajasByBucket.get(bucket)?.enGracia ?? 0,
        bajasProvisional: bajasByBucket.get(bucket)?.provisional ?? false,
      }));

    return { windowDays: window, series };
  }

  /**
   * Altas por mes: personas distintas por bucket, unión de las dos fuentes de
   * la definición (rachas post-importación + registros de importados). El
   * dedupe persona-mes entre fuentes lo hace el Set por bucket.
   */
  private async altasSeries(
    ctx: TenantContext,
    filters: AnalyticsFilters,
    window: number,
  ): Promise<Map<string, number>> {
    const [streakRows, legacyRows] = await Promise.all([
      this.streakAltasRows(ctx, filters, window),
      this.legacyAltasRows(ctx, filters),
    ]);

    // Distinct persons per bucket (una persona con dos rachas en el mismo mes
    // cuenta una vez — espeja el conteo person-based de bajas).
    const seenByBucket = new Map<string, Set<number>>();
    for (const r of [...streakRows, ...legacyRows]) {
      const key = String(r.bucket ?? "");
      let seen = seenByBucket.get(key);
      if (seen === undefined) {
        seen = new Set<number>();
        seenByBucket.set(key, seen);
      }
      seen.add(r.userId);
    }
    const out = new Map<string, number>();
    for (const [key, seen] of seenByBucket) out.set(key, seen.size);
    return out;
  }

  /**
   * Fuente (a): inicios de racha de cobertura. El NOT EXISTS excluye subs
   * encadenadas a una cobertura previa (renovaciones, cambios de plan o de
   * sede) — solo sobrevive la PRIMERA sub de cada racha. La previa es
   * cualquier fila de COBERTURA (`coverageRowSql`: cualquier sede y etiqueta,
   * no anulada) con su fin EFECTIVO — la misma vara de "¿seguía adentro?" que
   * usan las bajas, así una persona nunca es alta sin haber sido baja antes.
   * Una sub luego cancelada/expirada igualmente fue un alta cuando arrancó,
   * pero una carga ANULADA no (nunca dio cobertura). Las subs importadas
   * quedan fuera como CANDIDATAS (startDate no confiable) pero el NOT EXISTS
   * sí las ve: la renovación post-importación de un importado activo encadena
   * con su sub importada y no cuenta como alta.
   */
  private async streakAltasRows(
    ctx: TenantContext,
    filters: AnalyticsFilters,
    window: number,
  ): Promise<Array<{ bucket: string; userId: number }>> {
    const { conditions: scopeConditions, needsBranchJoin } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.subscriptions.branchId,
    });

    const n = sql.raw(String(window));
    // Outer refs use the literal `subscriptions.` prefix (see module doc):
    // an unqualified `user_id`/`start_date` inside the correlated subquery
    // resolves to the s_prev alias and rompe el predicado en silencio.
    // Fase 174.1-03 (D-02): `s_prev` es `subscriptions` (self-join, tabla del
    // boundary) — `ctx` está disponible acá, se filtra explícito por
    // `tenant_id` en el propio subquery.
    const streakStartExpr = sql`NOT EXISTS (
      SELECT 1 FROM subscriptions s_prev
      WHERE s_prev.user_id = subscriptions.user_id
        AND s_prev.tenant_id = ${ctx.tenantId}
        AND s_prev.id <> subscriptions.id
        AND ${coverageRowSql(ctx, "s_prev")}
        AND s_prev.start_date < subscriptions.start_date
        AND ${effectiveEndSql("s_prev")} >= DATE_SUB(subscriptions.start_date, INTERVAL ${n} DAY)
    )`;

    const bucket = bucketExpr(schema.subscriptions.startDate, "monthly");

    // `.where(...)` va ANTES de `.$dynamic()` (mismo statement que `.from(...)`,
    // D-02 fase 174.1-03 — ver el docblock de `officialAndGrace` en
    // churn-service.ts para el detalle de por qué importa el orden).
    let query = this.db
      .select({
        bucket,
        userId: schema.subscriptions.userId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          ...rangeConditions(
            schema.subscriptions.startDate,
            filters.dateFrom,
            filters.dateTo,
          ),
          sql`${schema.subscriptions.createdAt} >= ${LEGACY_IMPORT_CUTOFF}`,
          streakStartExpr,
          // Mismo SUJETO que las bajas: membresía paga, no pase especial
          // (D-11), no is_trial, no clase única, no carga anulada.
          membershipSubjectSql(ctx, "subscriptions"),
          ...scopeConditions,
        ),
      )
      .$dynamic();
    if (needsBranchJoin) {
      /* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */
      query = query.innerJoin(
        schema.branches,
        sql`/* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */ ${schema.branches.id} = ${schema.subscriptions.branchId}`,
      );
    }
    return query;
  }

  /**
   * Fuente (b): personas importadas (tienen al menos una sub pre-cutoff) →
   * alta en el mes de registro (`users.createdAt`), la única fecha de inicio
   * real que la importación preservó. El límite conocido: reingresos DENTRO
   * del sistema viejo no son reconstruibles — cada importado cuenta una sola
   * alta, la de su primer registro. El scope de sede/país se aplica por la
   * branch de la sub importada (consistente con el resto del motor).
   *
   * Fase 173 (D-02): `ctx` PRIMERO. `tenantWhere(schema.users, ctx)` INLINE en
   * el `.where(...)`, y el `.where(...)` va ANTES del `.innerJoin` condicional
   * a `branches` (no después): Drizzle arma el SQL por config acumulada, no
   * por orden de llamada, así que el orden no cambia el resultado — y este
   * orden deja el `.from(schema.users)` y el `tenantWhere` en el MISMO
   * statement de JS, que es lo que el lint mira.
   */
  private async legacyAltasRows(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<Array<{ bucket: string; userId: number }>> {
    const { conditions: scopeConditions, needsBranchJoin } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.subscriptions.branchId,
    });

    const bucket = bucketExpr(schema.users.createdAt, "monthly");

    let query = this.db
      .select({
        bucket,
        userId: schema.users.id,
      })
      .from(schema.users)
      .innerJoin(
        schema.subscriptions,
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, schema.users.id),
          sql`${schema.subscriptions.createdAt} < ${LEGACY_IMPORT_CUTOFF}`,
        ),
      )
      .where(
        and(
          tenantWhere(schema.users, ctx),
          ...rangeConditions(
            schema.users.createdAt,
            filters.dateFrom,
            filters.dateTo,
          ),
          // D-11: un importado cuya única sub es el pase no es alta de membresía.
          excludeEspecialSubs(ctx),
          excludeInternalSubs(),
          ...scopeConditions,
        ),
      )
      .$dynamic();
    if (needsBranchJoin) {
      /* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */
      query = query.innerJoin(
        schema.branches,
        sql`/* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */ ${schema.branches.id} = ${schema.subscriptions.branchId}`,
      );
    }
    return query;
  }

  /**
   * Bajas por mes: la misma agregación que ChurnService.monthlySeries pero
   * devolviendo el CONTEO de churneados (nominal) por bucket, dividido en
   * confirmadas (`bajas`, cohorte madura sin renovar) y en gracia
   * (`enGracia`, vencidos hace menos de `window` días que aún no renovaron),
   * con el flag provisional cuando la cohorte del mes todavía no maduró.
   */
  private async bajasSeries(
    ctx: TenantContext,
    filters: AnalyticsFilters,
    window: number,
  ): Promise<
    Map<string, { bajas: number; enGracia: number; provisional: boolean }>
  > {
    const { conditions: scopeConditions, needsBranchJoin } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.subscriptions.branchId,
    });

    // Bucket por fin EFECTIVO (el día en que la cobertura se cortó).
    const bucket = bucketExpr(effectiveEndExpr(), "monthly");

    // `.where(...)` va ANTES de `.$dynamic()` (mismo statement que `.from(...)`,
    // D-02 fase 174.1-03 — ver el docblock de `officialAndGrace` en
    // churn-service.ts para el detalle de por qué importa el orden).
    let query = this.db
      .select({
        bucket,
        matured: maturedExpr(window),
        retained: retainedExpr(ctx, window),
        // Un fin en el futuro dentro del rango pedido es una sub VIGENTE, no
        // una baja.
        expired: alreadyEndedExpr(),
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          // El motor decide el SUJETO (paga, no especial/is_trial/clase única,
          // no anulada): mismas personas que churn, renovación y la lista.
          ...expiryCohortConditions(ctx, filters.dateFrom, filters.dateTo),
          lastExpiryPerPersonExpr(
            ctx,
            filters.dateFrom,
            filters.dateTo,
            "monthly",
          ),
          ...scopeConditions,
        ),
      )
      .$dynamic();
    if (needsBranchJoin) {
      /* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */
      query = query.innerJoin(
        schema.branches,
        sql`/* tenant-safe: branches joineado por FK para resolver country/nombre de una fila de subscriptions ya scopeada por tenantWhere arriba, no expone datos cross-gym (D4) */ ${schema.branches.id} = ${schema.subscriptions.branchId}`,
      );
    }
    const rows = await query;

    const out = new Map<
      string,
      { bajas: number; enGracia: number; provisional: boolean }
    >();
    for (const r of rows) {
      const key = String(r.bucket ?? "");
      let entry = out.get(key);
      if (entry === undefined) {
        entry = { bajas: 0, enGracia: 0, provisional: false };
        out.set(key, entry);
      }
      const matured = Number(r.matured) === 1;
      const retained = Number(r.retained) === 1;
      const expired = Number(r.expired) === 1;
      if (!matured) {
        entry.provisional = true;
        // En gracia: YA venció (no un vencimiento futuro del rango), hace
        // menos de `window` días, y todavía no renovó. Si ya renovó
        // (retained) no es baja de ningún tipo.
        if (expired && !retained) entry.enGracia += 1;
        continue;
      }
      if (!retained) entry.bajas += 1;
    }
    return out;
  }

  /**
   * Detalle de las bajas de `[dateFrom, dateTo)`: una fila por persona
   * churneada (madura y no retenida — las en-gracia NO aparecen, todavía
   * pueden renovar), con el contexto de ficha que pide el staff. La cohorte es
   * EXACTAMENTE la del gráfico (`bajasSeries`) y la del churn: el motor decide
   * el sujeto, así la tabla siempre suma lo que el gráfico muestra.
   *
   * Cada fila trae además cómo se cortó la cobertura (`endedByCancellation`) y
   * si la persona volvió después (`returnedOn`): una baja que regresó pasada la
   * ventana sigue siendo baja de este mes (y alta del mes en que volvió), pero
   * el staff no tiene que ir a buscarla.
   *
   * Fase 173 (D-02): `ctx` PRIMERO, `tenantWhere(schema.users, ctx)` en el ON
   * del INNER JOIN a `users` (mismo idioma que un LEFT, para que el próximo
   * join no tenga que elegir).
   */
  async getChurnedMembers(
    ctx: TenantContext,
    filters: AnalyticsFilters,
  ): Promise<ChurnedMemberRow[]> {
    const window = filters.window ?? RENOVATION_WINDOW_DEFAULT_DAYS;
    const { conditions: scopeConditions } = applyScope({
      branchId: filters.branchId,
      country: filters.country,
      branchColumn: schema.subscriptions.branchId,
    });

    // Períodos de membresía PAGOS que la persona llegó a tener (proxy de
    // "cuántas membresías pagó"): sujeto de membresía (paga, no especial/
    // is_trial/clase única, no anulada), sin 'scheduled' (todavía no arrancó)
    // ni 'changed' (un cambio de plan continúa el mismo período, no es otro).
    // Prefijo literal `subscriptions.` obligatorio: está en .select() (ver
    // module doc). `s_paid` es `subscriptions` (self-join, boundary): filtro
    // explícito por `tenant_id`.
    const membershipsPaidExpr = sql<number>`(
      SELECT COUNT(*) FROM subscriptions s_paid
      WHERE s_paid.user_id = subscriptions.user_id
        AND s_paid.tenant_id = ${ctx.tenantId}
        AND s_paid.subscription_status NOT IN ('scheduled', 'changed')
        AND ${membershipSubjectSql(ctx, "s_paid")}
    )`;

    const rows = await this.db
      .select({
        userId: schema.subscriptions.userId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        phone: schema.users.phone,
        memberSince: schema.users.createdAt,
        branchName: schema.branches.name,
        planName: schema.subscriptionPlans.name,
        pricePaid: schema.subscriptions.pricePaid,
        currency: schema.subscriptions.currency,
        lastEndDate: sql<string>`DATE_FORMAT(${effectiveEndExpr()}, '%Y-%m-%d')`,
        endedByCancellation: sql<number>`(subscriptions.subscription_status = 'cancelled' AND subscriptions.cancelled_at IS NOT NULL AND NOT ${annulledSubSql("subscriptions")})`,
        returnedOn: returnedOnExpr(ctx),
        membershipsPaid: membershipsPaidExpr,
        followupStatus: schema.renewalFollowups.manualStatus,
        followupReason: schema.renewalReasons.label,
        followupNote: schema.renewalFollowups.reasonNote,
        followupReturnDate: schema.renewalFollowups.expectedReturnDate,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.subscriptions.userId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      // Seguimiento de Renovaciones de la membresía que se cortó (una fila
      // por sub, unique tenant+subscription): lo que el staff anotó al
      // llamar — "no renovó · Viaje", la nota. Pedido de Franco 2026-12-14:
      // ver en la lista de bajas por qué se fue cada uno sin ir a buscarlo.
      .leftJoin(
        schema.renewalFollowups,
        and(
          tenantWhere(schema.renewalFollowups, ctx),
          eq(schema.renewalFollowups.subscriptionId, schema.subscriptions.id),
        ),
      )
      .leftJoin(
        schema.renewalReasons,
        and(
          tenantWhere(schema.renewalReasons, ctx),
          eq(schema.renewalReasons.id, schema.renewalFollowups.reasonId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          tenantWhere(schema.subscriptionPlans, ctx),
          ...expiryCohortConditions(ctx, filters.dateFrom, filters.dateTo),
          lastExpiryPerPersonExpr(ctx, filters.dateFrom, filters.dateTo),
          sql`(${maturedExpr(window)})`,
          sql`NOT (${retainedExpr(ctx, window)})`,
          ...scopeConditions,
        ),
      )
      .orderBy(sql`${effectiveEndExpr()} DESC`);

    return rows.map((r) => {
      const memberSince =
        r.memberSince instanceof Date
          ? r.memberSince.toISOString().split("T")[0]
          : String(r.memberSince);
      const lastEndDate = String(r.lastEndDate);
      return {
        userId: r.userId,
        firstName: r.firstName ?? "",
        lastName: r.lastName ?? "",
        phone: r.phone ?? null,
        branchName: r.branchName,
        planName: r.planName,
        pricePaid: r.pricePaid,
        currency: r.currency,
        memberSince,
        tenureMonths: monthsBetween(memberSince, lastEndDate),
        membershipsPaid: Number(r.membershipsPaid ?? 0),
        lastEndDate,
        endedByCancellation: Number(r.endedByCancellation) === 1,
        returnedOn: r.returnedOn === null ? null : String(r.returnedOn),
        followupStatus: r.followupStatus ?? null,
        followupReason: r.followupReason ?? null,
        followupNote: r.followupNote ?? null,
        followupReturnDate:
          r.followupReturnDate === null || r.followupReturnDate === undefined
            ? null
            : String(r.followupReturnDate).slice(0, 10),
      };
    });
  }
}

/**
 * Whole months between two YYYY-MM-DD dates (floor, never negative). Tenure is
 * measured from the registration date to the churn date — NOT to today — so a
 * baja from months ago keeps the tenure it had when it left.
 */
function monthsBetween(fromDate: string, toDate: string): number {
  const from = new Date(fromDate + "T00:00:00Z");
  const to = new Date(toDate + "T00:00:00Z");
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  return Math.max(0, months);
}
