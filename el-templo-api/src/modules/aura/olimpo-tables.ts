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
 * la reversa de asistencia, el Aura que da el gimnasio, `aura_grant`/`aura_grant_void`,
 * y el Aura por compartir una pieza, `share_piece`),
 * `program_completion`, `tenure_milestone`, `profile_photo` y `comienzo` (D-02, fase 222.1 DP-5).
 *
 * D-03b: los movimientos en contra restan en la semana en que ocurren. Casi todos
 * comparten tipo con su alta (baja de un encuentro, regalo anulado, punto de quien
 * regaló retirado). El único guardado con otro tipo es la reversa de una
 * asistencia (`manual_adjustment` + `ATTENDANCE_REVERSAL_REFERENCE`): se agrega
 * al filtro como par explícito. Lo mismo el Aura del gimnasio y su anulación
 * (`manual_adjustment` + `GRANT_REFERENCE`, 2026-12-08) y el Aura por compartir
 * (`manual_adjustment` + `SHARE_REFERENCE`, Franco 2026-12-15).
 *
 * D-29: "Sumada · mes" suma lo mismo que "Sumada · semana" acumulado en el mes
 * calendario. Comparte A PROPÓSITO el filtro de la semanal (una sola definición de
 * qué cuenta: si cambia la lista cerrada, cambian las dos). Lo mismo "Recibida ·
 * mes" con el filtro de "Recibida · semana" (sketch 051). Lo que las distingue
 * es `period`: cada tabla dice de qué tamaño es su período.
 *
 * Sketch 051: las cuatro tablas forman la grilla medida (sumada / recibida) por
 * período (semana / mes); los nombres dicen siempre los dos ejes. Los textos son
 * [BORRADOR] hasta que Franco los confirme.
 *
 * Cada filtro se combina SIEMPRE con `tenantWhere(schema.auraTransactions, ctx)`.
 */
import { and, inArray, or, sql, type SQL } from "drizzle-orm";
import * as schema from "../../db/schema";
import { GIFT_REFERENCE } from "./gift-rules";
import { GRANT_REFERENCE } from "./grant-rules";
import { SHARE_REFERENCE } from "../share/rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "./ledger-references";
import type { OlimpoPeriodKind } from "./olimpo-period";
import type { AuraSourceType } from "./types";

/** Qué mide la tabla: todo el Aura sumada o solo la recibida (regalos). */
export type OlimpoMeasure = "sumada" | "recibida";

export interface OlimpoTableDef {
  /** Clave estable: va en la URL y en el caché de la app. */
  key: string;
  /** Qué mide: la app arma con esto el primer selector (qué × cuándo). */
  measure: OlimpoMeasure;
  /** La palabra del selector ("Sumada", "Recibida"). */
  measureName: string;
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
 * Aura de la semana: la lista cerrada, más la reversa de asistencia (D-03b), el
 * Aura que da el gimnasio con su anulación (`aura_grant`, `aura_grant_void`) y
 * el Aura por compartir una pieza (`share_piece`). También la usa `mes` (D-29).
 */
function weekFilter(): SQL {
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.auraTransactions, ctx) (weeklyAuraTotals, plan 03) */
  const reversal = and(
    sql`${schema.auraTransactions.sourceType} = 'manual_adjustment'`,
    sql`${schema.auraTransactions.referenceType} <=> ${ATTENDANCE_REVERSAL_REFERENCE}`,
  );
  // 2026-12-08: el Aura que da el gimnasio (y su anulación) cuenta como sumada.
  // Se admite por referencia, no por fuente: `manual_adjustment` sigue fuera de
  // la lista cerrada (los canjes y otros ajustes no cuentan).
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.auraTransactions, ctx) (weeklyAuraTotals, plan 03) */
  const gymGrant = and(
    sql`${schema.auraTransactions.sourceType} = 'manual_adjustment'`,
    inArray(schema.auraTransactions.referenceType, [
      GRANT_REFERENCE.grant,
      GRANT_REFERENCE.void,
    ]),
  );
  // 2026-12-15 (Franco): el Aura por compartir una pieza cuenta como sumada.
  // Misma forma que la del gimnasio: por referencia, no por fuente.
  /* tenant-safe: fragmento de WHERE que solo nombra columnas, no lee filas. Quien lo usa lo combina SIEMPRE con tenantWhere(schema.auraTransactions, ctx) (weeklyAuraTotals, plan 03) */
  const sharePiece = and(
    sql`${schema.auraTransactions.sourceType} = 'manual_adjustment'`,
    sql`${schema.auraTransactions.referenceType} <=> ${SHARE_REFERENCE}`,
  );
  return or(
    inArray(schema.auraTransactions.sourceType, [...OLIMPO_WEEK_SOURCES]),
    reversal,
    gymGrant,
    sharePiece,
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

/** Bajada de las dos tablas de Aura sumada (sketch 051). */
const SUMADA_BLURB =
  "Toda el Aura: clases, entrenamientos, encuentros y la que te regalan";
/** Bajada de las dos tablas de Aura recibida (sketch 051). */
const RECIBIDA_BLURB = "Solo la que te regalaron tus profes y tus compañeros";

/**
 * El orden es el de la pantalla (sketch 051): semana, mes, recibida semana,
 * recibida mes. Las claves que ya existían no cambian: van en la dirección del
 * aviso, en el caché de la app y en la portada.
 */
export const OLIMPO_TABLES: readonly OlimpoTableDef[] = [
  {
    key: "semana",
    measure: "sumada",
    measureName: "Sumada",
    name: "Sumada · semana",
    blurb: SUMADA_BLURB,
    rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan.",
    period: "week",
    filter: weekFilter,
  },
  {
    key: "mes",
    measure: "sumada",
    measureName: "Sumada",
    name: "Sumada · mes",
    blurb: SUMADA_BLURB,
    rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan.",
    period: "month",
    filter: weekFilter,
  },
  {
    key: "recibida",
    measure: "recibida",
    measureName: "Recibida",
    name: "Recibida · semana",
    blurb: RECIBIDA_BLURB,
    rule: "Suma el Aura que te regalaron tus profes y tus compañeros en la semana.",
    period: "week",
    filter: receivedFilter,
  },
  {
    key: "recibida_mes",
    measure: "recibida",
    measureName: "Recibida",
    name: "Recibida · mes",
    blurb: RECIBIDA_BLURB,
    rule: "Suma el Aura que te regalaron tus profes y tus compañeros en el mes.",
    period: "month",
    filter: receivedFilter,
  },
];

export const OLIMPO_TABLE_KEYS: readonly string[] = OLIMPO_TABLES.map(
  (t) => t.key,
);

export function olimpoTable(key: string): OlimpoTableDef | null {
  return OLIMPO_TABLES.find((t) => t.key === key) ?? null;
}
