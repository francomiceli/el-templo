// Module: aura — tablas del Olimpo (fase 221, D-01 a D-04, D-03b, D-09, D-10)
/**
 * Registro de las tablas del Olimpo. Sumar una tabla es sumar un elemento a
 * `OLIMPO_TABLES` (D-10): clave estable, nombre, bajada, regla y filtro sobre el
 * libro de Aura.
 *
 * Qué cuenta en "Aura de la semana" es una LISTA CERRADA de lo que SÍ cuenta
 * (D-03), no una lista de exclusiones: un tipo de Aura nuevo no entra al Olimpo
 * por descuido. El test unitario compara adentro + afuera contra los valores
 * reales del ENUM `source_type` y falla si aparece uno sin decidir.
 *
 * Quedan AFUERA los premios de una sola vez y lo que no es actividad semanal:
 * `streak_bonus`, `referral`, `subscription_discount`, `manual_adjustment` (salvo
 * la reversa de asistencia), `challenge`, `onboarding_completion`,
 * `program_completion`, `tenure_milestone` y `profile_photo` (D-02).
 *
 * D-03b: los movimientos en contra restan en la semana en que ocurren. Casi todos
 * comparten tipo con su alta (baja de un encuentro, regalo anulado, punto de quien
 * regaló retirado). El único guardado con otro tipo es la reversa de una
 * asistencia (`manual_adjustment` + `ATTENDANCE_REVERSAL_REFERENCE`): se agrega
 * al filtro como par explícito.
 *
 * D-29: "Aura del mes" suma lo mismo que "Aura de la semana" acumulado en el mes
 * calendario. Comparte A PROPÓSITO el filtro de la semanal (una sola definición de
 * qué cuenta: si cambia la lista cerrada, cambian las dos). Lo que las distingue
 * es `period`: cada tabla dice de qué tamaño es su período.
 *
 * Los textos son [BORRADOR] del UI-SPEC salvo los dos nombres (D-09, elegidos por
 * Franco el 2026-12-01).
 *
 * Cada filtro se combina SIEMPRE con `tenantWhere(schema.auraTransactions, ctx)`.
 */
import { and, inArray, or, sql, type SQL } from "drizzle-orm";
import * as schema from "../../db/schema";
import { GIFT_REFERENCE } from "./gift-rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "./ledger-references";
import type { OlimpoPeriodKind } from "./olimpo-period";
import type { AuraSourceType } from "./types";

export interface OlimpoTableDef {
  /** Clave estable: va en la URL y en el caché de la app. */
  key: string;
  /** Hasta 18 caracteres. */
  name: string;
  /** La bajada. */
  blurb: string;
  /** La frase propia del tooltip. */
  rule: string;
  /** D-29: de qué tamaño es el período de la tabla; la pantalla lo usa para los rótulos y la ventana de la suma. */
  period: OlimpoPeriodKind;
  /** Condición sobre aura_transactions. Va SIEMPRE en un .where(), junto a tenantWhere. */
  filter: () => SQL;
}

/** Cantidad de alumnos que muestra cada tabla (D-14). */
export const OLIMPO_BOARD_SIZE = 10;

/** Lista cerrada de los tipos que cuentan en "Aura de la semana" (D-03). */
export const OLIMPO_WEEK_SOURCES = [
  "attendance",
  "training_completion",
  "goal_plan_completion",
  "extra_block",
  "stretch",
  "encuentro",
  "social",
  "program_week_completion",
] as const satisfies readonly AuraSourceType[];

/**
 * Aura de la semana: la lista cerrada, más la reversa de asistencia (D-03b).
 * También la usa `mes` (D-29).
 */
function weekFilter(): SQL {
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.auraTransactions, ctx) (weeklyAuraTotals, plan 03) */
  const reversal = and(
    sql`${schema.auraTransactions.sourceType} = 'manual_adjustment'`,
    sql`${schema.auraTransactions.referenceType} <=> ${ATTENDANCE_REVERSAL_REFERENCE}`,
  );
  return or(
    inArray(schema.auraTransactions.sourceType, [...OLIMPO_WEEK_SOURCES]),
    reversal,
  ) as SQL;
}

/**
 * Aura recibida: solo lo que le regalaron (alta y anulación). El punto de quien
 * regala NO entra (220.1 D-08). Una fila `social` sin referencia no entra: el
 * `IN` descarta NULL, que es lo buscado.
 */
function receivedFilter(): SQL {
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.auraTransactions, ctx) (weeklyAuraTotals, plan 03) */
  return and(
    sql`${schema.auraTransactions.sourceType} = 'social'`,
    inArray(schema.auraTransactions.referenceType, [
      GIFT_REFERENCE.gift,
      GIFT_REFERENCE.void,
    ]),
  ) as SQL;
}

/** El orden es el de la pantalla. */
export const OLIMPO_TABLES: readonly OlimpoTableDef[] = [
  {
    key: "semana",
    name: "Aura de la semana",
    blurb: "Clases, entrenamientos, encuentros y regalos",
    rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan.",
    period: "week",
    filter: weekFilter,
  },
  {
    key: "recibida",
    name: "Aura recibida",
    blurb: "La que te dieron profes y compañeros",
    rule: "Suma el Aura que te regalaron tus profes y tus compañeros en la semana.",
    period: "week",
    filter: receivedFilter,
  },
  {
    key: "mes",
    name: "Aura del mes",
    blurb: "Clases, entrenamientos, encuentros y regalos",
    rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan.",
    period: "month",
    filter: weekFilter,
  },
];

export const OLIMPO_TABLE_KEYS: readonly string[] = OLIMPO_TABLES.map(
  (t) => t.key,
);

export function olimpoTable(key: string): OlimpoTableDef | null {
  return OLIMPO_TABLES.find((t) => t.key === key) ?? null;
}
