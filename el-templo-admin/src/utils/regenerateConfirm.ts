/**
 * Cartel de confirmación al regenerar la plani (pantalla Generar).
 *
 * Incidente 2026-12-21: el cartel viejo decía "las sesiones existentes se
 * eliminarán" sin decir cuáles ni cuántas, y un planificador regeneró la semana
 * entera creyendo que regeneraba un día. Este módulo arma el texto con el
 * alcance real y lo que se pierde, y decide cuándo hace falta el freno extra
 * (escribir la palabra de confirmación).
 *
 * Puro, sin Vue ni Quasar, para poder testearlo.
 */

/** Respuesta de `POST /admin/generate/impact` (lo que se borraría). */
export interface RegenerateImpact {
  sessions: number;
  approved: number;
  editedSessions: number;
  manualEdits: number;
  days: string[];
  dayIds: string[];
}

/** Palabra que hay que escribir cuando se pierde trabajo hecho. */
export const REGENERATE_CONFIRM_WORD = 'REGENERAR';

export interface RegenerateConfirm {
  title: string;
  message: string;
  /** true → el botón de confirmar queda trabado hasta escribir la palabra. */
  requiresTypedConfirmation: boolean;
}

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** "Lunes", "Lunes y Martes", "Lunes, Martes y Miércoles". */
function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

export function isTypedConfirmationValid(value: string | null | undefined): boolean {
  return (value ?? '').trim().toUpperCase() === REGENERATE_CONFIRM_WORD;
}

/**
 * @param scopeLabel  Alcance en palabras, ej. "la semana completa del 21 - 27 Dic 2026".
 * @param impact      Lo que se borraría, o `null` si no se pudo consultar: en ese
 *                    caso el cartel no puede dar números y pide SIEMPRE el freno extra.
 * @param dayLabels   Nombre completo de cada día (lunes → "Lunes").
 * @param extraWarning Aviso adicional ya redactado (ej. el de ROM), o ''.
 */
export function buildRegenerateConfirm(params: {
  scopeLabel: string;
  impact: RegenerateImpact | null;
  dayLabels: Record<string, string>;
  extraWarning?: string;
}): RegenerateConfirm {
  const { scopeLabel, impact, dayLabels } = params;
  const extraWarning = params.extraWarning?.trim() ?? '';
  const title = 'Confirmar regeneración';
  const closing =
    'Se generan de nuevo con el algoritmo y quedan sin aprobar. Esto no se puede deshacer.';

  if (!impact) {
    return {
      title,
      message: [
        `Vas a borrar ${scopeLabel}.`,
        'No se pudo calcular cuántas sesiones ni cuántos cambios hechos a mano se pierden.',
        extraWarning,
        closing,
      ]
        .filter(Boolean)
        .join(' '),
      requiresTypedConfirmation: true,
    };
  }

  const days = impact.days.map((day) => dayLabels[day] ?? day);
  const daysText =
    days.length > 1
      ? ` de ${days.length} días (${joinLabels(days)})`
      : days.length === 1
        ? ` del ${days[0]}`
        : '';

  const sentences = [
    `Vas a borrar ${scopeLabel}: ${plural(impact.sessions, 'sesión', 'sesiones')}${daysText}.`,
  ];
  if (impact.approved > 0) {
    sentences.push(
      impact.approved === 1
        ? '1 ya está aprobada (la ven la TV y la app).'
        : `${impact.approved} ya están aprobadas (las ven la TV y la app).`
    );
  }
  if (impact.manualEdits > 0) {
    sentences.push(
      `Se pierden ${plural(impact.manualEdits, 'cambio hecho a mano', 'cambios hechos a mano')} en ${plural(impact.editedSessions, 'sesión', 'sesiones')}.`
    );
  }
  if (extraWarning) sentences.push(extraWarning);
  sentences.push(closing);

  return {
    title,
    message: sentences.join(' '),
    requiresTypedConfirmation: impact.approved > 0 || impact.manualEdits > 0,
  };
}
