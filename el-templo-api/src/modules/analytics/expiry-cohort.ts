/**
 * Expiry-cohort engine (Phase 121 — shared heart of Block 1 churn + Block 2 renovación).
 *
 * Pure, stateless SQL-fragment / predicate builders shared by `churn-service.ts`,
 * `renewal-service.ts`, `ltv-service.ts` y `member-flows-service.ts` (altas/bajas
 * del tab Miembros + "Bajas del mes"). It is the SINGLE definition of "the cohort
 * of people whose membership coverage ended in `[from, to)`" so that churn% y
 * renovación% sit on the EXACT SAME denominator (RENOV-01), y la lista de bajas
 * suma exactamente lo que el gráfico muestra.
 *
 * ── Modelo: COBERTURA REAL de la persona en el gimnasio (rediseño 2026-12-14) ──
 *
 * La versión de la fase 121 razonaba sobre FILAS de `subscriptions` tal cual
 * estaban, y eso daba bajas que no existían (caso real: una socia con membresía
 * activa figuraba como baja de noviembre). Medido en prod, ~9% de cada lista
 * mensual eran personas que nunca se fueron. Las causas, y cómo se resuelven acá:
 *
 *   1. Renovación solo en la MISMA sede (CR-02 del review de la 121 — un fix de
 *      scope, nunca una decisión de producto). Cambiar de sede (ficha, cron
 *      multi-sede, cambio de plan con otra sede) deja el historial en la sede
 *      vieja y la continuación en la nueva → baja falsa. AHORA: la continuidad
 *      se busca en TODO el gimnasio. Una persona que se pasa de sede no es baja
 *      en ninguna vista; la baja real se atribuye a la sede donde estaba al irse
 *      (la de su última cobertura).
 *   2. Una fila `cancelled` conservaba su `end_date` original (cancelar no lo
 *      toca): la anulación de una carga errónea y la cancelación a mitad de
 *      período contaban como "vencidas" en la fecha original. AHORA: fin
 *      EFECTIVO = el día de la cancelación (`effectiveEndSql`). Las filas
 *      canceladas sin `cancelled_at` son la importación legacy del 2026-03-16
 *      (historia ya terminada): su `end_date` es el real.
 *   3. Una carga ANULADA (cancelada antes de empezar o dentro de su primer día)
 *      nunca dio cobertura: no es alta, ni baja, ni continuidad
 *      (`annulledSubSql`). El margen de un día absorbe que `cancelled_at` se
 *      guarda en UTC (una anulación a la noche AR cae al día siguiente).
 *   4. Una fila `changed` (cambio de plan inmediato) conservaba su `end_date`
 *      viejo: AHORA su cobertura termina cuando arranca la sucesora.
 *   5. Una membresía en PAUSA no extiende su `end_date` hasta que se reanuda:
 *      AHORA cubre al menos hasta hoy (o hasta el fin de la pausa). Quien está
 *      en pausa no es baja, y su pausa cuenta como continuidad.
 *   6. Las subqueries correlacionadas no aplicaban los filtros de "membresía"
 *      que sí aplicaba la fila externa (cada consumidor aplicaba los suyos, y
 *      distintos: la lista de bajas no excluía staff/bonificadas, la renovación
 *      no excluía bonificadas — churn% + renovación% no sumaban sobre el mismo
 *      denominador). AHORA el motor decide quién es SUJETO de la cohorte, igual
 *      para todos.
 *
 * Dos conjuntos de filas, a propósito distintos:
 *
 *   - COBERTURA (`coverageRowSql`): toda membresía que deja a la persona dentro
 *     del gimnasio — cualquier sede, cualquier `membership_kind` (paga,
 *     bonificada, staff), pausada o programada. NO cuentan: cargas anuladas, el
 *     pase especial (D-11, no es membresía), planes `is_trial` (fase 194 D-03:
 *     dan acceso, no membresía) ni la Clase única (compra suelta, misma regla
 *     que el desglose por duración). Es la vara de "¿sigue adentro?": si alguien
 *     tiene una membresía real que continúa, nunca es baja.
 *   - SUJETO (`membershipSubjectSql`): las filas cuyo fin puede ser una baja
 *     contable de membresía — cobertura + etiqueta efectiva `paga` (override del
 *     socio incluido, `excludeInternalSubs`). Un staff o una cortesía que se va
 *     no es churn de clientes. Un cliente pago que pasa a bonificada NO es baja
 *     (sigue cubierto); si después se va desde la bonificada, esa baja tampoco
 *     cuenta — límite conocido y aceptado (pocas filas bonificadas en prod).
 *
 * Decisiones de la fase 121 que se mantienen:
 *
 *   - D-01: la cohorte se arma por FECHA DE FIN de la cobertura, nunca por
 *           `updatedAt` (la métrica legacy `countChurnedMembers`).
 *   - D-03: una fila `paused` no entra a la cohorte mientras esté pausada.
 *   - D-04: una persona con varios fines en el rango se evalúa en el ÚLTIMO
 *           (ahora en todo el gimnasio, no por sede).
 *   - D-05/D-06: retenida ⇔ otra fila de cobertura arranca a más tardar en
 *           `E + ventana` y llega más allá de `E`. Cambio de plan, de duración y
 *           (ahora) de sede cuentan; la renovación anticipada no tiene piso.
 *   - D-07: una sola ventana configurable (default 15 días).
 *   - D-08: churn maduro — solo cuenta quien venció hace al menos la ventana.
 *           Quien vuelve DESPUÉS de la ventana fue baja en el mes en que se
 *           fue y es alta (reingreso) en el mes en que volvió (confirmado por
 *           Franco 2026-12-14). La lista lo marca con `returnedOn`.
 *   - D-02 queda REEMPLAZADA por el punto 2: la cancelación ya no se trata como
 *           un vencimiento en la fecha original.
 *
 * SQL-injection discipline (T-121-01 / T-120-07): `from` / `to` siempre como
 * parámetros. Los únicos `sql.raw` son `String(windowDays)` (entero que controla
 * el SERVICE) y los alias de la unión cerrada `SubAlias`.
 *
 * Referencias a la fila externa: prefijo LITERAL `subscriptions.` (Drizzle
 * des-califica las columnas dentro de fragmentos `sql` en `.select()`; un `id`
 * sin calificar dentro de una subquery correlacionada se resuelve contra el alias
 * interno y el predicado se rompe en silencio, o es ambiguo con joins → 500).
 *
 * No DB access, no logging, no `any`.
 */
import { eq, sql, type SQL } from "drizzle-orm";
import * as schema from "../../db/schema";
// Path directo, NUNCA por el barrel `shared/index.ts` (fase 169).
import type { TenantContext } from "../shared/tenant";
import type { SubAlias } from "../shared/membership";
import {
  excludeEspecialSubs,
  excludeInternalSubs,
  excludeTrialSubs,
} from "./especial-exclusion";
import { ONE_OFF_MAX_DURATION_DAYS } from "./duration-tier";
import { bucketExpr, type CohortBucket } from "./cohorts";

/**
 * The single configurable "ventana de renovación", default 15 days (D-07). Unifies
 * the renewal cutoff (a new sub within this window = renovado) with the official
 * churn window (no new sub within this window = churneó). The SERVICE may override
 * it from a validated, integer-coerced querystring param; this constant is the
 * fallback when none is supplied. Exported product rule — NOT an env var.
 */
export const RENOVATION_WINDOW_DEFAULT_DAYS = 15;

/**
 * The default multi-N comparative window set for the churn exploration view
 * (D-07 / CHURN-02): churn@5 / @10 / @15 side by side. This is the comparative
 * view ONLY — the "official" churn that pairs with renovación uses the single
 * configured window (`RENOVATION_WINDOW_DEFAULT_DAYS` by default). Planner-
 * discretion value per CONTEXT. Exported product rule — NOT an env var.
 */
export const CHURN_COMPARISON_WINDOWS = [5, 10, 15] as const;

/**
 * Días después del inicio dentro de los cuales una cancelación se considera
 * ANULACIÓN de la carga (nunca dio cobertura real). 1 = el mismo día o el
 * siguiente: absorbe el corrimiento UTC de `cancelled_at` (una anulación hecha a
 * las 22 h AR queda guardada al día siguiente) y el caso de quien se arrepiente
 * al día de pagar. Regla de producto, NO env var.
 */
export const ANNULMENT_GRACE_DAYS = 1;

/**
 * TRUE si la fila es una carga ANULADA: cancelada antes de arrancar o dentro de
 * `ANNULMENT_GRACE_DAYS` de su inicio. Nunca dio cobertura: no es alta, ni baja,
 * ni continuidad de nadie. Incluye las renovaciones programadas que se cancelaron
 * en cascada antes de empezar. Las canceladas sin `cancelled_at` (importación
 * legacy) nunca son anuladas.
 */
export function annulledSubSql(alias: SubAlias): SQL {
  const a = sql.raw(alias);
  const grace = sql.raw(String(ANNULMENT_GRACE_DAYS));
  return sql`(${a}.subscription_status = 'cancelled'
    AND ${a}.cancelled_at IS NOT NULL
    AND DATE(${a}.cancelled_at) <= DATE_ADD(${a}.start_date, INTERVAL ${grace} DAY))`;
}

/**
 * Fin EFECTIVO de la cobertura de una fila (`YYYY-MM-DD`):
 *
 *   - `cancelled` con `cancelled_at`: el día de la cancelación (si fue antes del
 *     vencimiento). Cancelar no toca `end_date`, así que sin esto una membresía
 *     cancelada en agosto "vencía" en noviembre.
 *   - `changed`: el inicio de la sucesora del cambio de plan (la fila
 *     `previous_subscription_id = id` que no fue anulada). Sin sucesora válida,
 *     su `end_date`.
 *   - `paused`: al menos hoy (y al menos el fin programado de la pausa) — la
 *     pausa no extiende `end_date` hasta que se reanuda, pero la persona sigue
 *     adentro.
 *   - el resto (`active`, `scheduled`, `expired`, `completed`, canceladas legacy
 *     sin `cancelled_at`): `end_date`.
 *
 * `s_succ` correlaciona por `previous_subscription_id` (PK global) y además por
 * el `tenant_id` de la propia fila: nunca cruza gimnasios.
 */
export function effectiveEndSql(alias: SubAlias): SQL<string> {
  const a = sql.raw(alias);
  return sql<string>`(CASE
    WHEN ${a}.subscription_status = 'cancelled' AND ${a}.cancelled_at IS NOT NULL
      THEN LEAST(${a}.end_date, DATE(${a}.cancelled_at))
    WHEN ${a}.subscription_status = 'changed'
      THEN LEAST(${a}.end_date, COALESCE((
        SELECT MIN(s_succ.start_date) FROM subscriptions s_succ
        WHERE s_succ.previous_subscription_id = ${a}.id
          AND s_succ.tenant_id = ${a}.tenant_id
          AND NOT ${annulledSubSql("s_succ")}
      ), ${a}.end_date))
    WHEN ${a}.subscription_status = 'paused'
      THEN GREATEST(${a}.end_date, CURDATE(), COALESCE(${a}.pause_end_date, CURDATE()))
    ELSE ${a}.end_date
  END)`;
}

/**
 * La fila NO es de un plan de una sola vez (Clase única: `duration_days <=
 * ONE_OFF_MAX_DURATION_DAYS`, o sin duración). Misma regla que
 * `deriveDurationTier` usa para sacar esos planes del desglose por duración:
 * una compra suelta no es una membresía que empieza, continúa o se corta.
 */
function excludeOneOffSubs(ctx: TenantContext, alias: SubAlias): SQL {
  const maxDays = sql.raw(String(ONE_OFF_MAX_DURATION_DAYS));
  return sql`${sql.raw(alias)}.plan_id NOT IN (
    SELECT id FROM subscription_plans
    WHERE (duration_days IS NULL OR duration_days <= ${maxDays})
      AND tenant_id = ${ctx.tenantId}
  )`;
}

/**
 * Fila de COBERTURA (ver doc del módulo): no anulada, no pase especial, no plan
 * `is_trial`, no plan de una sola vez. Cualquier sede, cualquier
 * `membership_kind`, cualquier status.
 */
export function coverageRowSql(ctx: TenantContext, alias: SubAlias): SQL {
  return sql`(NOT ${annulledSubSql(alias)}
    AND ${excludeEspecialSubs(ctx, alias)}
    AND ${excludeTrialSubs(alias)}
    AND ${excludeOneOffSubs(ctx, alias)})`;
}

/**
 * Fila SUJETO de la cohorte (ver doc del módulo): cobertura + etiqueta efectiva
 * `paga` (override del socio incluido).
 */
export function membershipSubjectSql(ctx: TenantContext, alias: SubAlias): SQL {
  return sql`(${coverageRowSql(ctx, alias)} AND ${excludeInternalSubs(alias)})`;
}

/** Fin efectivo de la fila externa (`subscriptions`), para select/bucket/rango. */
export function effectiveEndExpr(): SQL<string> {
  return effectiveEndSql("subscriptions");
}

/**
 * Condiciones de la cohorte sobre la fila externa `subscriptions`:
 *
 *   - D-01: fin EFECTIVO en el rango SEMIABIERTO `[from, to)` (`>= from`, `< to`).
 *   - D-03: una fila `paused` no entra mientras esté pausada.
 *   - SUJETO: no anulada, no pase especial, no `is_trial`, etiqueta efectiva
 *     `paga`. Vive acá (y no en cada consumidor) para que churn, renovación,
 *     LTV y altas/bajas se paren sobre EXACTAMENTE las mismas personas.
 *
 * Componer SIEMPRE con `lastExpiryPerPersonExpr` para contar personas.
 *
 * @param from inclusive lower bound (`YYYY-MM-DD`), or `undefined` for no lower bound.
 * @param to EXCLUSIVE upper bound (`YYYY-MM-DD`), or `undefined` for no upper bound.
 */
export function expiryCohortConditions(
  ctx: TenantContext,
  from: string | undefined,
  to: string | undefined,
): SQL[] {
  const eff = effectiveEndExpr();
  const conditions: SQL[] = [];
  if (from !== undefined) conditions.push(sql`${eff} >= ${from}`);
  if (to !== undefined) conditions.push(sql`${eff} < ${to}`);
  conditions.push(sql`subscriptions.subscription_status <> 'paused'`);
  conditions.push(membershipSubjectSql(ctx, "subscriptions"));
  return conditions;
}

/**
 * Plan INPUT filter (Phase 132 D-10): an EXTRA exact-match condition on
 * `subscriptions.plan_id`, returned as a (possibly empty) array so it spreads
 * into the cohort `and(...)` AFTER `...scopeConditions` — an ADDITIVE restriction
 * that AND-s with country/branch scope, never a scope bypass (T-132-01). When
 * `planId` is absent the array is empty (no filter). Shared by churn / renovación
 * / LTV so all three sit on the SAME plan-filtered expiry cohort.
 *
 * @param planId the concrete plan to restrict to, or `undefined` for no filter.
 * @returns the WHERE fragments to spread into the query's `and(...)`.
 */
export function subscriptionPlanFilter(planId: number | undefined): SQL[] {
  if (planId === undefined) return [];
  return [eq(schema.subscriptions.planId, planId)];
}

/**
 * Last-expiry-per-person predicate (D-04): deja UNA fila por persona — la de fin
 * efectivo más tardío dentro del rango (desempate por `id` mayor), entre las
 * filas que también son cohorte (no pausadas, sujeto).
 *
 * En TODO el gimnasio, no por sede: alguien que cambió de sede dentro del mes
 * cuenta una sola vez, atribuido a la sede de su última cobertura. En una vista
 * filtrada por sede, una persona cuya última fila del rango es de otra sede no
 * aparece — y su fila de esta sede igual estaría retenida (la otra sede la
 * continúa) o no es la última.
 *
 * `perBucket` (series mensuales): colapsa dentro de cada bucket en vez de en
 * todo el rango, para que cada barra sea igual a la lista de ese mes.
 */
export function lastExpiryPerPersonExpr(
  ctx: TenantContext,
  from: string | undefined,
  to: string | undefined,
  perBucket?: CohortBucket,
): SQL {
  const outerEnd = effectiveEndSql("subscriptions");
  const innerEnd = effectiveEndSql("s2");
  const lower = from !== undefined ? sql`AND ${innerEnd} >= ${from}` : sql``;
  const upper = to !== undefined ? sql`AND ${innerEnd} < ${to}` : sql``;
  // Serie: el colapso es POR BUCKET, no por todo el rango. Quien se fue en
  // junio, volvió y se fue otra vez en octubre tiene DOS bajas, una en cada
  // mes — y así cada barra suma lo mismo que la lista de ese mes.
  const sameBucket =
    perBucket !== undefined
      ? sql`AND ${bucketExpr(innerEnd, perBucket)} = ${bucketExpr(outerEnd, perBucket)}`
      : sql``;
  return sql`NOT EXISTS (
    SELECT 1 FROM subscriptions s2
    WHERE s2.user_id = subscriptions.user_id
      AND s2.tenant_id = ${ctx.tenantId}
      AND s2.id <> subscriptions.id
      AND s2.subscription_status <> 'paused'
      AND ${membershipSubjectSql(ctx, "s2")}
      ${lower}
      ${upper}
      ${sameBucket}
      AND (
        ${innerEnd} > ${outerEnd}
        OR (${innerEnd} = ${outerEnd} AND s2.id > subscriptions.id)
      )
  )`;
}

/**
 * Retention predicate (D-05 / D-06): TRUE si la persona tiene OTRA fila de
 * COBERTURA (cualquier sede, cualquier etiqueta, pausada o programada) que
 * arranca a más tardar en `E + ventana` y llega más allá de `E` (fin efectivo de
 * ambas).
 *
 *   - Cambio de plan, de duración y de sede cuentan como continuidad.
 *   - Renovación anticipada sin piso: no hay cota inferior para `start_date`.
 *   - `fin efectivo > E` (CR-01) separa una continuación real del ciclo
 *     ANTERIOR de la propia persona, que termina en o antes de `E`.
 *   - Una carga anulada nunca es continuidad; una membresía en pausa sí.
 *
 * `windowDays` es un entero que controla el SERVICE (`sql.raw`).
 */
export function retainedExpr(ctx: TenantContext, windowDays: number): SQL {
  const n = sql.raw(String(windowDays));
  const outerEnd = effectiveEndSql("subscriptions");
  return sql`EXISTS (
    SELECT 1 FROM subscriptions s_next
    WHERE s_next.user_id = subscriptions.user_id
      AND s_next.tenant_id = ${ctx.tenantId}
      AND s_next.id <> subscriptions.id
      AND ${coverageRowSql(ctx, "s_next")}
      AND ${effectiveEndSql("s_next")} > ${outerEnd}
      AND s_next.start_date <= DATE_ADD(${outerEnd}, INTERVAL ${n} DAY)
  )`;
}

/**
 * Fecha (`YYYY-MM-DD`) en que la persona VOLVIÓ después de este fin de
 * cobertura: el primer inicio de una fila de cobertura posterior a `E`, o NULL
 * si no volvió. Para una baja (no retenida) es un reingreso después de la
 * ventana: la persona fue baja ese mes y alta el mes en que volvió.
 */
export function returnedOnExpr(ctx: TenantContext): SQL<string | null> {
  const outerEnd = effectiveEndSql("subscriptions");
  return sql<string | null>`(
    SELECT DATE_FORMAT(MIN(s_ret.start_date), '%Y-%m-%d') FROM subscriptions s_ret
    WHERE s_ret.user_id = subscriptions.user_id
      AND s_ret.tenant_id = ${ctx.tenantId}
      AND s_ret.id <> subscriptions.id
      AND ${coverageRowSql(ctx, "s_ret")}
      AND s_ret.start_date > ${outerEnd}
      AND ${effectiveEndSql("s_ret")} > ${outerEnd}
  )`;
}

/**
 * Churn-maturity gate (D-08 / CHURN-03): TRUE solo cuando el fin efectivo fue
 * hace al menos `windowDays` días — la ventana de gracia terminó y el resultado
 * churn/renovación es definitivo. Los que siguen en gracia quedan afuera de
 * numerador y denominador hasta madurar.
 */
export function maturedExpr(windowDays: number): SQL {
  const n = sql.raw(String(windowDays));
  return sql`${effectiveEndExpr()} <= DATE_SUB(CURDATE(), INTERVAL ${n} DAY)`;
}

/** TRUE si el fin efectivo ya ocurrió (antes de hoy): una baja posible, no una vigente. */
export function alreadyEndedExpr(): SQL<number> {
  return sql<number>`(${effectiveEndExpr()} < CURDATE())`;
}
