// Module: aura — desglose del Aura de una fila del Olimpo (2026-12-08)
/**
 * De dónde salió el Aura que muestra una fila del Olimpo, agrupada por tipo.
 *
 * - Usa el MISMO filtro (`table.filter()`) y la MISMA ventana que la suma de la
 *   tabla (`weeklyAuraTotals`): la suma de los renglones es el número de la fila.
 * - Privacidad (criterio de Franco, 2026-12-08): lo que dan profes y compañeros
 *   va en un solo renglón "Aura recibida" y el punto de quien regala en "Aura
 *   dada". NUNCA sale quién dio ni el motivo de un regalo entre personas: acá no
 *   se lee `aura_gifts` ni el `description` del libro.
 * - El Aura que da el gimnasio (`aura_grant`) sí va con su motivo, un renglón
 *   por entrega. El motivo sale de `aura_grants.reason` (el `description` del
 *   libro está escrito en segunda persona: "El Templo te dio Aura · …").
 * - El Aura por compartir una pieza (`share_piece`, 2026-12-15) va en un solo
 *   renglón "Compartir", sin decir qué pieza.
 * - Cada encuentro va en su renglón con su título (`encuentro:<id>`): el
 *   `reference_id` de esas filas es la inscripción, y el título sale de
 *   `encuentroLabelInfo`. Sin título (encuentro borrado) se juntan en
 *   `encuentro:0` como "Encuentro". Una baja sola (el alta fue en un período
 *   anterior) resta y lo dice: "<título> (baja)".
 * - Los movimientos en contra restan dentro de su grupo (D-03b). Un grupo que
 *   queda en 0 no se muestra (una asistencia y su reversa en el mismo período).
 *
 * Los textos son para leer el Aura de OTRA persona: sin "tu" ni "te".
 */
import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { EncuentroLabelInfo } from "./encuentro-label-inputs";
import { GIFT_REFERENCE } from "./gift-rules";
import { GRANT_REFERENCE } from "./grant-rules";
import { SHARE_REFERENCE } from "../share/rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "./ledger-references";
import type { OLIMPO_WEEK_SOURCES, OlimpoTableDef } from "./olimpo-tables";

type DbInstance = MySql2Database<typeof schema>;

/** Los grupos fijos, en el orden en que se muestran. */
export const OLIMPO_BREAKDOWN_GROUPS = [
  { key: "asistencia", label: "Asistencia a clase" },
  { key: "entrenamiento", label: "Entrenamiento en la app" },
  { key: "plan_online", label: "Sesión de plan online" },
  { key: "bloque_libre", label: "Bloque libre" },
  { key: "estiramiento", label: "Estiramiento" },
  { key: "programa", label: "Semana de programa" },
  { key: "compartir", label: "Compartir" },
  { key: "dada", label: "Aura dada" },
  { key: "recibida", label: "Aura recibida" },
] as const;

export type OlimpoBreakdownGroupKey =
  (typeof OLIMPO_BREAKDOWN_GROUPS)[number]["key"];

/** Lo que pasa el filtro de la tabla y no tiene grupo propio (no debería haber). */
const OTHER_GROUP = { key: "otros", label: "Otra Aura" } as const;
/** Prefijo de la clave de un renglón del gimnasio (`gimnasio:<id de aura_grants>`). */
const GRANT_KEY_PREFIX = "gimnasio:";
/** Prefijo de la clave de un renglón de encuentro (`encuentro:<id del encuentro>`). */
const ENCUENTRO_KEY_PREFIX = "encuentro:";
/** Encuentro sin título resoluble (borrado): una sola clave para todos. */
const ENCUENTRO_UNKNOWN_KEY = `${ENCUENTRO_KEY_PREFIX}0`;
const ENCUENTRO_FALLBACK_LABEL = "Encuentro";
/** Largo máximo del título de un encuentro en el renglón. */
const ENCUENTRO_LABEL_MAX = 60;
/** Entrega del gimnasio cuya fila de `aura_grants` ya no existe. */
const GRANT_FALLBACK_LABEL = "Aura del gimnasio";

type WeekSource = (typeof OLIMPO_WEEK_SOURCES)[number];

/**
 * Grupo de cada tipo de la lista cerrada del Olimpo. `social` no está: se parte
 * en dada y recibida según la referencia, y `encuentro` en un renglón por
 * encuentro (clave `encuentro:<id>`). El tipo obliga a decidir el grupo de
 * un tipo nuevo: si `OLIMPO_WEEK_SOURCES` crece, esto deja de compilar.
 */
const SOURCE_GROUP: Record<
  Exclude<WeekSource, "social" | "encuentro">,
  OlimpoBreakdownGroupKey
> = {
  attendance: "asistencia",
  training_completion: "entrenamiento",
  goal_plan_completion: "plan_online",
  extra_block: "bloque_libre",
  stretch: "estiramiento",
  program_week_completion: "programa",
};

export interface OlimpoBreakdownLedgerRow {
  sourceType: string;
  referenceType: string | null;
  referenceId: number | null;
  amount: number;
}

export interface OlimpoBreakdownLine {
  /** Clave estable del renglón (para la lista de la app). */
  key: string;
  label: string;
  /** Neto del grupo en el período: puede ser negativo, nunca 0. */
  aura: number;
}

export interface OlimpoBreakdownView {
  /** Suma de los renglones: el Aura de la fila. */
  total: number;
  lines: OlimpoBreakdownLine[];
}

function isGrantReference(referenceType: string | null): boolean {
  return (
    referenceType === GRANT_REFERENCE.grant ||
    referenceType === GRANT_REFERENCE.void
  );
}

/** Título recortado de un encuentro para el renglón. */
function encuentroLabel(title: string): string {
  const clean = title.trim();
  if (clean === "") return ENCUENTRO_FALLBACK_LABEL;
  return clean.length > ENCUENTRO_LABEL_MAX
    ? `${clean.slice(0, ENCUENTRO_LABEL_MAX - 1).trimEnd()}…`
    : clean;
}

/**
 * Clave del grupo de una fila del libro. `encuentros` es id de inscripción ->
 * encuentro (ver `olimpoEncuentroInfo`); sin él, o sin esa inscripción, la fila
 * de encuentro cae en `encuentro:0`.
 */
export function olimpoBreakdownGroupKey(
  row: OlimpoBreakdownLedgerRow,
  encuentros: ReadonlyMap<number, EncuentroLabelInfo> = new Map(),
): string {
  if (row.sourceType === "encuentro") {
    const info =
      row.referenceId === null ? undefined : encuentros.get(row.referenceId);
    return info
      ? `${ENCUENTRO_KEY_PREFIX}${info.encuentroId}`
      : ENCUENTRO_UNKNOWN_KEY;
  }
  if (row.sourceType === "social") {
    if (
      row.referenceType === GIFT_REFERENCE.gift ||
      row.referenceType === GIFT_REFERENCE.void
    ) {
      return "recibida";
    }
    if (
      row.referenceType === GIFT_REFERENCE.giver ||
      row.referenceType === GIFT_REFERENCE.giverVoid
    ) {
      return "dada";
    }
    return OTHER_GROUP.key;
  }
  if (row.sourceType === "manual_adjustment") {
    if (row.referenceType === ATTENDANCE_REVERSAL_REFERENCE) {
      return "asistencia";
    }
    if (isGrantReference(row.referenceType)) {
      return `${GRANT_KEY_PREFIX}${row.referenceId ?? 0}`;
    }
    if (row.referenceType === SHARE_REFERENCE) return "compartir";
    return OTHER_GROUP.key;
  }
  return (
    (SOURCE_GROUP as Record<string, OlimpoBreakdownGroupKey | undefined>)[
      row.sourceType
    ] ?? OTHER_GROUP.key
  );
}

/** Ids de `aura_grants` que aparecen en las filas (para pedir sus motivos). */
export function olimpoBreakdownGrantIds(
  rows: readonly OlimpoBreakdownLedgerRow[],
): number[] {
  const ids = new Set<number>();
  for (const row of rows) {
    if (
      row.sourceType === "manual_adjustment" &&
      isGrantReference(row.referenceType) &&
      row.referenceId !== null
    ) {
      ids.add(row.referenceId);
    }
  }
  return [...ids];
}

/** Ids de inscripción (`encuentro_inscripciones`) de las filas de encuentro. */
export function olimpoBreakdownInscripcionIds(
  rows: readonly OlimpoBreakdownLedgerRow[],
): number[] {
  const ids = new Set<number>();
  for (const row of rows) {
    if (row.sourceType === "encuentro" && row.referenceId !== null) {
      ids.add(row.referenceId);
    }
  }
  return [...ids];
}

/**
 * Agrupa las filas del libro en renglones. Orden: los grupos fijos, después los
 * encuentros y las entregas del gimnasio (cada uno en el orden en que aparece en
 * el libro) y al final "Otra Aura".
 */
export function buildOlimpoBreakdown(
  rows: readonly OlimpoBreakdownLedgerRow[],
  grantReasons: ReadonlyMap<number, string>,
  encuentros: ReadonlyMap<number, EncuentroLabelInfo> = new Map(),
): OlimpoBreakdownView {
  const sums = new Map<string, number>();
  const encuentroTitles = new Map<string, string>();
  for (const row of rows) {
    const key = olimpoBreakdownGroupKey(row, encuentros);
    if (row.sourceType === "encuentro" && key !== ENCUENTRO_UNKNOWN_KEY) {
      const info =
        row.referenceId === null ? undefined : encuentros.get(row.referenceId);
      if (info) encuentroTitles.set(key, info.title);
    }
    sums.set(key, (sums.get(key) ?? 0) + row.amount);
  }

  const lines: OlimpoBreakdownLine[] = [];
  const push = (key: string, label: string): void => {
    const aura = sums.get(key) ?? 0;
    if (aura !== 0) lines.push({ key, label, aura });
  };

  for (const group of OLIMPO_BREAKDOWN_GROUPS) push(group.key, group.label);
  for (const key of sums.keys()) {
    if (!key.startsWith(ENCUENTRO_KEY_PREFIX)) continue;
    const label =
      key === ENCUENTRO_UNKNOWN_KEY
        ? ENCUENTRO_FALLBACK_LABEL
        : encuentroLabel(encuentroTitles.get(key) ?? "");
    // Neto negativo: el alta es de un período anterior y la baja cayó en este.
    push(key, (sums.get(key) ?? 0) < 0 ? `${label} (baja)` : label);
  }
  for (const key of sums.keys()) {
    if (!key.startsWith(GRANT_KEY_PREFIX)) continue;
    const grantId = Number(key.slice(GRANT_KEY_PREFIX.length));
    const reason = grantReasons.get(grantId)?.trim() || GRANT_FALLBACK_LABEL;
    // Neto negativo: la entrega es de un período anterior y se anuló en este.
    push(key, (sums.get(key) ?? 0) < 0 ? `${reason} (anulada)` : reason);
  }
  push(OTHER_GROUP.key, OTHER_GROUP.label);

  return {
    total: lines.reduce((sum, line) => sum + line.aura, 0),
    lines,
  };
}

/**
 * Las filas del libro de UN alumno que cuentan en la tabla, en el período.
 * Mismas condiciones que `weeklyAuraTotalsQuery` más el alumno.
 */
export async function olimpoBreakdownRows(
  db: DbInstance,
  ctx: TenantContext,
  input: {
    table: OlimpoTableDef;
    window: { from: Date; to: Date };
    userId: number;
  },
): Promise<OlimpoBreakdownLedgerRow[]> {
  return db
    .select({
      sourceType: schema.auraTransactions.sourceType,
      referenceType: schema.auraTransactions.referenceType,
      referenceId: schema.auraTransactions.referenceId,
      amount: schema.auraTransactions.amount,
    })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, ctx),
        eq(schema.auraTransactions.userId, input.userId),
        gte(schema.auraTransactions.createdAt, input.window.from),
        lt(schema.auraTransactions.createdAt, input.window.to),
        input.table.filter(),
      ),
    )
    .orderBy(asc(schema.auraTransactions.id));
}

/** Motivo de cada entrega del gimnasio hecha a ESE alumno: id -> motivo. */
export async function olimpoGrantReasons(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  grantIds: readonly number[],
): Promise<Map<number, string>> {
  if (grantIds.length === 0) return new Map();
  const rows = await db
    .select({ id: schema.auraGrants.id, reason: schema.auraGrants.reason })
    .from(schema.auraGrants)
    .where(
      and(
        tenantWhere(schema.auraGrants, ctx),
        eq(schema.auraGrants.userId, userId),
        inArray(schema.auraGrants.id, [...grantIds]),
      ),
    );
  return new Map(rows.map((row) => [row.id, row.reason]));
}
