// "Enviar ahora a un segmento" (2026-12-13): a dónde lleva la notificación. Dos caminos que no se
// mezclan: una sección de la app (el selector de destino de siempre) o un encuentro puntual. La
// API recibe `destination` o `encuentroId`, nunca los dos (con los dos responde 400), y arma ella la
// ruta del encuentro.

import type { Destination } from 'src/config/destinations';
import type { MemberSegmentKey, SendSegmentInput } from 'src/composables/useCommunicationsApi';
import type { AdminEncuentroSummary } from 'src/types/encuentros';

export type SendTargetMode = 'section' | 'encuentro';

export const SEND_TARGET_OPTIONS: ReadonlyArray<{ label: string; value: SendTargetMode }> = [
  { label: 'Una sección de la app', value: 'section' },
  { label: 'Un encuentro', value: 'encuentro' },
];

export interface SendSegmentForm {
  title: string;
  body: string;
  titleFemale: string;
  bodyFemale: string;
  targetMode: SendTargetMode;
  destination: Destination;
  encuentroId: number | null;
  segmentIds: MemberSegmentKey[];
}

/** Hasta cuántos días para adelante se ofrecen encuentros. */
export const ENCUENTROS_DAYS_AHEAD = 180;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Fecha local `YYYY-MM-DD` (la de la computadora del staff). */
export function localDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Rango que se le pide a `GET /admin/encuentros`: de hoy a {@link ENCUENTROS_DAYS_AHEAD} días. */
export function encuentrosRange(today: Date): { from: string; to: string } {
  const end = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + ENCUENTROS_DAYS_AHEAD
  );
  return { from: localDateString(today), to: localDateString(end) };
}

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/** "Título · sáb 20 dic · 21:00". Con una fecha que no se puede leer, el título y la hora. */
export function encuentroOptionLabel(
  encuentro: Pick<AdminEncuentroSummary, 'title' | 'date' | 'startTime'>
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(encuentro.date);
  if (!match) return `${encuentro.title} · ${encuentro.startTime}`;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  const monthName = MONTHS[month - 1];
  if (weekday === undefined || monthName === undefined) {
    return `${encuentro.title} · ${encuentro.startTime}`;
  }
  return `${encuentro.title} · ${weekday} ${day} ${monthName} · ${encuentro.startTime}`;
}

/**
 * Los encuentros que se pueden elegir: activos y de hoy en adelante, del más cercano al más lejano.
 * Cada fecha de un mismo encuentro es una opción (cada una tiene su página en la app).
 */
export function upcomingEncuentroOptions(
  encuentros: readonly AdminEncuentroSummary[],
  today: string
): Array<{ label: string; value: number }> {
  return encuentros
    .filter((encuentro) => encuentro.status === 'activo' && encuentro.date >= today)
    .slice()
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.id - b.id
    )
    .map((encuentro) => ({ label: encuentroOptionLabel(encuentro), value: encuentro.id }));
}

/** Título, mensaje, al menos un segmento y, si va a un encuentro, el encuentro elegido. */
export function canSendSegment(form: SendSegmentForm): boolean {
  if (form.title.trim().length === 0 || form.body.trim().length === 0) return false;
  if (form.segmentIds.length === 0) return false;
  if (form.targetMode === 'encuentro') return form.encuentroId !== null;
  return true;
}

/**
 * El body del envío. Con un encuentro va `encuentroId` y NO `destination`; con una sección, al revés.
 * La variante femenina viaja solo si están los dos textos. Lanza si se pide un encuentro sin elegirlo
 * (el botón ya está deshabilitado en ese caso: ver {@link canSendSegment}).
 */
export function buildSendSegmentPayload(form: SendSegmentForm): SendSegmentInput {
  const base = {
    title: form.title.trim(),
    body: form.body.trim(),
    segmentIds: form.segmentIds,
    ...(form.titleFemale.trim() && form.bodyFemale.trim()
      ? { titleFemale: form.titleFemale.trim(), bodyFemale: form.bodyFemale.trim() }
      : {}),
  };
  if (form.targetMode === 'encuentro') {
    if (form.encuentroId === null) {
      throw new Error('Falta elegir el encuentro');
    }
    return { ...base, encuentroId: form.encuentroId };
  }
  return { ...base, destination: form.destination };
}
