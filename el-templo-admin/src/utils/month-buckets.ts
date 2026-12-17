/**
 * Meses calendario como "buckets" YYYY-MM: los usan el gráfico de altas y bajas (Analíticas →
 * Miembros) y la lista de Bajas del mes (Analíticas y Reportes). Fechas en UTC para que
 * `toISOString()` no corra el día.
 */

const MONTH_LABELS = [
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
];

/** Primer día del mes que está `monthsAgo` meses antes de `today` (YYYY-MM-DD). */
export function monthStart(monthsAgo: number, today: Date = new Date()): string {
  const start = new Date(Date.UTC(today.getFullYear(), today.getMonth() - monthsAgo, 1));
  return start.toISOString().split('T')[0]!;
}

/** "2026-03" → "mar 26" (con * si el mes es provisional). */
export function formatBucket(bucket: string, provisional: boolean): string {
  const [year, month] = bucket.split('-');
  const label = `${MONTH_LABELS[Number(month) - 1] ?? month} ${year?.slice(2) ?? ''}`;
  return provisional ? `${label}*` : label;
}

/** [inicio de mes, inicio del mes siguiente) para el bucket YYYY-MM. */
export function monthRange(bucket: string): { dateFrom: string; dateTo: string } {
  const [year, month] = bucket.split('-').map(Number);
  const from = new Date(Date.UTC(year!, month! - 1, 1));
  const to = new Date(Date.UTC(year!, month!, 1));
  return {
    dateFrom: from.toISOString().split('T')[0]!,
    dateTo: to.toISOString().split('T')[0]!,
  };
}

/** Los últimos `count` meses (el actual primero) como opciones de un selector. */
export function lastMonthOptions(
  count: number,
  today: Date = new Date()
): Array<{ label: string; value: string }> {
  const opts: Array<{ label: string; value: string }> = [];
  for (let i = 0; i < count; i++) {
    const bucket = monthStart(i, today).slice(0, 7);
    opts.push({ label: formatBucket(bucket, false), value: bucket });
  }
  return opts;
}
