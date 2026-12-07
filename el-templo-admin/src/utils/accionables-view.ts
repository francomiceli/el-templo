/**
 * Armado puro de los bloques de la lista de una clase (fase 222, D-01, D-02, D-17, D-18, D-19).
 *
 * La API manda los grupos de accionables (con el dato de cada alumno en cada grupo); acá se
 * reparten las filas del diálogo en bloques: los grupos en su orden y, al final, el bloque de
 * los alumnos sin grupo (key 'resto'; título editable por gimnasio, "Sin novedades" de fábrica).
 * Imports relativos: el test corre con el vitest de la API.
 */
import type { AccionableBullet, AccionableGroupKey, AccionablesView } from '../types/accionables';

export type RosterBlockKey = AccionableGroupKey | 'resto';

/**
 * Título de fábrica del bloque sin grupo. Fuente: DEFAULT_REST_TITLE de
 * el-templo-api/src/modules/accionables/texts.ts. 2026-12-07: antes "El resto", que se leía
 * como si esos alumnos importaran menos.
 */
export const DEFAULT_REST_TITLE = 'Sin novedades';

/** D-17: paleta cálida, sin azul. Colores del sketch 053 A. */
export const ACCIONABLE_GROUP_STYLE: Record<
  RosterBlockKey,
  { icon: string; color: string; tint: string }
> = {
  prueba: { icon: 'waving_hand', color: '#c98a1b', tint: '#fbf1dd' },
  celebrar: { icon: 'celebration', color: '#b8901f', tint: '#faf4df' },
  nuevo: { icon: 'person_add', color: '#96593a', tint: '#f6ece4' },
  vuelve: { icon: 'replay', color: '#6b7f5a', tint: '#eef2ea' },
  molestia: { icon: 'healing', color: '#b34a4a', tint: '#fbeceb' },
  resto: { icon: 'group', color: '#9e9e9e', tint: '#f5f5f5' },
};

export interface RosterBlock<T> {
  key: RosterBlockKey;
  title: string;
  context: string;
  bullets: AccionableBullet[];
  rows: Array<{ row: T; detail: string | null }>;
}

/**
 * Reparte las filas en bloques. Un alumno en dos grupos sale en los dos, cada uno con su dato
 * (D-01, D-19). Un integrante del grupo que no está en `rows` (p. ej. lista de espera) no se
 * dibuja, y un grupo que queda sin filas no se devuelve. Sin vista: un solo bloque sin grupo.
 */
export function buildRosterBlocks<T extends { memberId: number }>(
  view: AccionablesView | null | undefined,
  rows: T[]
): RosterBlock<T>[] {
  const byMember = new Map<number, T>();
  for (const row of rows) byMember.set(row.memberId, row);

  const blocks: RosterBlock<T>[] = [];
  const grouped = new Set<number>();

  for (const group of view?.groups ?? []) {
    const groupRows: RosterBlock<T>['rows'] = [];
    for (const member of group.members) {
      const row = byMember.get(member.memberId);
      if (!row) continue;
      groupRows.push({ row, detail: member.detail });
      grouped.add(member.memberId);
    }
    if (groupRows.length === 0) continue;
    blocks.push({
      key: group.key,
      title: group.title,
      context: group.context,
      bullets: group.bullets,
      rows: groupRows,
    });
  }

  const resto = rows.filter((row) => !grouped.has(row.memberId));
  if (resto.length > 0) {
    blocks.push({
      key: 'resto',
      title: view?.restTitle || DEFAULT_REST_TITLE,
      context: '',
      bullets: [],
      rows: resto.map((row) => ({ row, detail: null })),
    });
  }

  return blocks;
}

export function isInGroup(
  view: AccionablesView | null | undefined,
  key: AccionableGroupKey,
  memberId: number
): boolean {
  const group = view?.groups.find((g) => g.key === key);
  return group ? group.members.some((m) => m.memberId === memberId) : false;
}

/** Clave de fila única entre bloques: el mismo alumno puede estar en dos grupos. */
export function rosterRowKey(
  blockKey: RosterBlockKey,
  memberId: number,
  suffix: string | number
): string {
  return `${blockKey}-${memberId}-${suffix}`;
}

/** D-18: el botón dice la acción que hace. */
export function bulletsToggleLabel(hidden: boolean): string {
  return hidden ? 'Mostrar viñetas' : 'Ocultar viñetas';
}

export function bulletsToggleIcon(hidden: boolean): string {
  return hidden ? 'visibility' : 'visibility_off';
}

/** ¿Hay algún bloque que no sea el de los alumnos sin grupo? */
export function hasActionableGroups<T>(blocks: RosterBlock<T>[]): boolean {
  return blocks.some((b) => b.key !== 'resto');
}
