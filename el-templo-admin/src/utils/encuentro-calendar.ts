/**
 * Reglas puras del calendario de encuentros del admin (fase 219, D-24, pantalla 4).
 *
 * Sin Quasar, sin axios y sin reloj: "hoy" llega como parámetro (YYYY-MM-DD, día local de la sede).
 * La grilla va de lunes a domingo (el domingo se incluye) y se arma con aritmética en UTC, así que no
 * depende de la zona horaria del navegador.
 */

import type { AdminEncuentroSummary } from 'src/types/encuentros';
import { displayTime, isoAddDays, isoWeekday, monthName } from 'src/utils/encuentro-wizard';

export interface CalendarCell {
  /** YYYY-MM-DD. */
  iso: string;
  /** Número del día dentro de su mes. */
  day: number;
  /** La celda es del mes que se muestra (las otras van en gris y sin acción). */
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
}

export type BarKind = 'unica' | 'grupo' | 'reservable' | 'cancelada';

/** Colores de las barras (UI-SPEC pantalla 4). La cancelada va con texto oscuro tachado: 5.3:1. */
export const BAR_COLORS = {
  unica: '#96593a',
  grupo: '#7d5d42',
  reservable: '#5f584d',
  cancelada: { bg: '#e7dfd3', text: '#5f584d' },
} as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function firstOfMonth(year: number, month: number): string {
  return `${year}-${pad2(month)}-01`;
}

/** Lunes de la semana que contiene a `iso` (domingo = 0 se cuenta como el último día de la semana). */
function mondayOnOrBefore(iso: string): string {
  const wd = isoWeekday(iso) ?? 1;
  return isoAddDays(iso, -((wd + 6) % 7));
}

/** Domingo de la semana que contiene a `iso`. */
function sundayOnOrAfter(iso: string): string {
  const wd = isoWeekday(iso) ?? 0;
  return isoAddDays(iso, (7 - wd) % 7);
}

function lastOfMonth(year: number, month: number): string {
  // Día 0 del mes siguiente = último día de este mes.
  const d = new Date(Date.UTC(year, month, 0));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Primera y última celda de la grilla del mes: es el rango que se le pide a la API. */
export function monthRange(year: number, month: number): { from: string; to: string } {
  return {
    from: mondayOnOrBefore(firstOfMonth(year, month)),
    to: sundayOnOrAfter(lastOfMonth(year, month)),
  };
}

/** Semanas (de lunes a domingo) del mes `month` (1 a 12). */
export function monthGrid(year: number, month: number, today: string): CalendarCell[][] {
  const { from, to } = monthRange(year, month);
  const weeks: CalendarCell[][] = [];
  let cursor = from;
  while (cursor <= to) {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const [y, m, d] = cursor.split('-').map(Number);
      week.push({
        iso: cursor,
        day: d ?? 0,
        inMonth: y === year && m === month,
        isToday: cursor === today,
        isPast: cursor < today,
      });
      cursor = isoAddDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** "Diciembre 2026". */
export function monthLabel(year: number, month: number): string {
  const name = monthName(month);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

/** Cómo se pinta la barra: cancelada gana sobre todo; después reservable, grupo y fecha única. */
export function barKind(e: AdminEncuentroSummary): BarKind {
  if (e.status === 'cancelado') return 'cancelada';
  if (e.mode === 'reservable') return 'reservable';
  if (e.groupSize >= 2) return 'grupo';
  return 'unica';
}

/** "132 van" (sin cupo), "14/20" (con cupo), "30/30 +4" (lleno, con 4 en espera). */
export function barCounter(e: AdminEncuentroSummary): string {
  if (e.capacity === null) return `${e.goingCount} van`;
  const base = `${e.goingCount}/${e.capacity}`;
  return e.waitlistCount > 0 ? `${base} +${e.waitlistCount}` : base;
}

/** Texto de la barra: "{hora} {título}" (la barra lo trunca con "…"). */
export function barLabel(e: AdminEncuentroSummary): string {
  return `${displayTime(e.startTime)} ${e.title}`;
}

/**
 * Los encuentros activos de hoy a `days` días adelante, ordenados por fecha y hora, hasta `max`
 * (lista del panel cuando no hay nada elegido).
 */
export function upcoming(
  list: AdminEncuentroSummary[],
  today: string,
  days: number,
  max: number
): AdminEncuentroSummary[] {
  const limit = isoAddDays(today, days);
  return list
    .filter((e) => e.status === 'activo' && e.date >= today && e.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
    .slice(0, max);
}
