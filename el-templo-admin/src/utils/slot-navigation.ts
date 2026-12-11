/**
 * Flechas del modal de un horario (pedido de recepción, 2026-12-11): pasar al
 * horario anterior o siguiente de la misma sede sin cerrar el modal.
 *
 * La secuencia es la de la semana que muestra la grilla de Horarios: por día,
 * después por hora y, con clases simultáneas, en el mismo orden en que se
 * apilan en la celda. No salta de semana: en el primer horario del lunes y en
 * el último del sábado la flecha correspondiente queda apagada.
 *
 * Se saltean los días feriados, porque en la grilla tampoco abren el modal.
 */
import type { DayOfWeek, WeeklySlotView } from 'src/types/scheduling';
import { DAY_SHORT_LABELS } from 'src/types/scheduling';

export interface NavigableSlot {
  scheduleId: number;
  date: string; // YYYY-MM-DD
  /** Para el tooltip de la flecha: "Mar 9 · 18:00 · Calistenia". */
  label: string;
}

export interface SlotNeighbors {
  prev: NavigableSlot | null;
  next: NavigableSlot | null;
}

/** Horarios de la semana en el orden en que se recorren con las flechas. */
export function buildWeekSlotSequence(
  slots: readonly WeeklySlotView[],
  days: ReadonlyArray<{ dayOfWeek: DayOfWeek; date: string }>,
  holidayDates: ReadonlySet<string>
): NavigableSlot[] {
  const sequence: NavigableSlot[] = [];
  for (const day of days) {
    if (holidayDates.has(day.date)) continue;
    // Array.prototype.sort es estable: las clases a la misma hora quedan en el
    // orden en que llegan, que es el orden en que la celda las apila.
    const daySlots = slots
      .filter((s) => s.dayOfWeek === day.dayOfWeek)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const dayNumber = Number(day.date.slice(8, 10));
    for (const s of daySlots) {
      sequence.push({
        scheduleId: s.id,
        date: day.date,
        label: `${DAY_SHORT_LABELS[day.dayOfWeek]} ${dayNumber} · ${s.startTime.slice(0, 5)} · ${s.activityName}`,
      });
    }
  }
  return sequence;
}

/**
 * Vecinos del horario abierto. Si el horario no está en la secuencia (por
 * ejemplo, se recargó la grilla y ya no aparece) no hay flechas.
 */
export function slotNeighbors(
  sequence: readonly NavigableSlot[],
  scheduleId: number | null,
  date: string
): SlotNeighbors {
  const index = sequence.findIndex((s) => s.scheduleId === scheduleId && s.date === date);
  if (index === -1) return { prev: null, next: null };
  return {
    prev: sequence[index - 1] ?? null,
    next: sequence[index + 1] ?? null,
  };
}
