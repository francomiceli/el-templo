// Module: aura — reglas puras del cierre de podios del Olimpo (fase 226, plan 03)
/**
 * Lo que decide el cierre sin tocar la base ni el reloj. Los PUESTOS no se calculan
 * acá: salen de `olimpoTopRanks` (la regla de la pantalla del Olimpo: Aura sumada,
 * desempate por quien llegó antes, empates 1, 1, 3). Esto solo agrupa por sede y
 * decide qué períodos se guardan.
 *
 * Importa solo `olimpoTopRanks` y tipos: no puede llegar a notificaciones ni a
 * comunicaciones (gate `share-achievement-imports.test.ts`).
 */
import { olimpoTopRanks } from "./olimpo-rank";
import type { PodiumKind } from "./olimpo-podium-store";

/** El podio son los puestos 1 al 3 de cada sede (con todos los empatados). */
export const PODIUM_TOP = 3;

/**
 * Tabla del Olimpo que se usa para cada tipo de período. Siempre las de Aura SUMADA:
 * las tablas `recibida*` (Aura recibida de regalos) no cuentan para el podio (D-07).
 */
export const PODIUM_TABLE_KEY: Record<PodiumKind, "semana" | "mes"> = {
  week: "semana",
  month: "mes",
};

/** Lo mínimo que se necesita de cada alumno de la lista del país. */
interface PodiumEntry {
  userId: number;
  branchId: number | null;
  aura: number;
  lastAt: number;
  lastId: number;
}

export interface PodiumRow {
  userId: number;
  branchId: number;
  place: number;
  aura: number;
}

/**
 * Los 3 primeros de cada sede de una zona. Se queda con quienes pertenecen a esa
 * zona (`branchTimezone`) y tienen sede; agrupa por sede y le pide los puestos a
 * `olimpoTopRanks` (el puesto es el `rank` tal cual, con empates).
 *
 * Orden de salida: sede, puesto y alumno ascendentes. Es el único orden propio de
 * este archivo y solo sirve para que el resultado sea estable; el orden por Aura
 * es el de `olimpoTopRanks`.
 */
export function buildPodiumRows(
  entries: readonly PodiumEntry[],
  members: ReadonlyMap<number, { branchTimezone: string }>,
  timezone: string,
  top: number = PODIUM_TOP,
): PodiumRow[] {
  const byBranch = new Map<number, PodiumEntry[]>();
  for (const entry of entries) {
    if (entry.branchId === null) continue;
    if (members.get(entry.userId)?.branchTimezone !== timezone) continue;
    const group = byBranch.get(entry.branchId);
    if (group) group.push(entry);
    else byBranch.set(entry.branchId, [entry]);
  }

  const rows: PodiumRow[] = [];
  for (const [branchId, group] of byBranch) {
    for (const ranked of olimpoTopRanks(group, top)) {
      rows.push({
        userId: ranked.userId,
        branchId,
        place: ranked.rank,
        aura: ranked.aura,
      });
    }
  }
  return rows.sort(
    (a, b) =>
      a.branchId - b.branchId || a.place - b.place || a.userId - b.userId,
  );
}

/**
 * ¿Se guarda el podio de un período ya cerrado? Se guarda todo período que cierra
 * DESPUÉS del estreno (D-08): `closedEnd` (último día, incluido) `>=` el día del
 * estreno. Ejemplos de bordes:
 *  - Estreno lunes 2026-12-14: la semana 07-13 dic (termina 12-13) NO se guarda; la
 *    semana 14-20 dic SÍ.
 *  - Estreno el día 1 (2027-01-01): diciembre (termina 12-31) NO; enero SÍ.
 *  - Estreno miércoles 2026-12-16: la semana en curso (14-20 dic) SÍ, porque cierra
 *    después del estreno; la anterior NO. Con el mes pasa igual (diciembre SÍ,
 *    noviembre NO).
 * Sin fecha de estreno no se guarda nada. Fechas "YYYY-MM-DD" locales: se comparan
 * como texto.
 */
export function isPeriodSavable(
  closedEnd: string,
  launchDate: string | null,
): boolean {
  return launchDate !== null && closedEnd >= launchDate;
}

/**
 * Fecha de estreno de los podios para un gimnasio: la menor de las fechas de «hoy»
 * de sus zonas (así ninguna zona queda con un período en curso sin guardar). Sin
 * zonas, la de respaldo.
 */
export function launchDateOf(
  zoneTodays: readonly string[],
  fallbackToday: string,
): string {
  if (zoneTodays.length === 0) return fallbackToday;
  return zoneTodays.reduce((min, d) => (d < min ? d : min));
}

/** Clave de `tenant_settings` con el último período cerrado para un tipo, país y zona. */
export function podiumMarkKey(
  kind: PodiumKind,
  country: string,
  timezone: string,
): string {
  return `olimpo.podium_closed.${kind}.${country}.${timezone}`;
}

/** ¿Falta cerrar el período que empieza en `closedStart`? Sin marca, o con una anterior. */
export function needsClose(mark: string | null, closedStart: string): boolean {
  return mark === null || mark === "" || mark < closedStart;
}
