// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, expect, it } from 'vitest';
import type { DayOfWeek, WeeklySlotView } from 'src/types/scheduling';
import { buildWeekSlotSequence, slotNeighbors } from '../slot-navigation';

function slot(
  id: number,
  dayOfWeek: number,
  startTime: string,
  activityName = 'Clase'
): WeeklySlotView {
  return {
    id,
    branchId: 1,
    branchName: 'Sede',
    activityId: 1,
    activityName,
    dayOfWeek,
    startTime,
    endTime: '23:59',
    isActive: true,
    inactiveReason: null,
    deactivatedAt: null,
    deletedFrom: null,
    specialLine: null,
    coachUserId: null,
    bookedCount: 0,
    trialCount: 0,
    maxCapacity: 20,
    isFull: false,
    isHoliday: false,
    cancelledForDate: false,
    exceptionReason: null,
    coachFirstName: null,
    coachOverride: false,
  };
}

const DAYS: Array<{ dayOfWeek: DayOfWeek; date: string }> = [
  { dayOfWeek: 1, date: '2026-12-07' },
  { dayOfWeek: 2, date: '2026-12-08' },
  { dayOfWeek: 3, date: '2026-12-09' },
];

describe('buildWeekSlotSequence', () => {
  it('ordena por día y después por hora, aunque la grilla los traiga desordenados', () => {
    const seq = buildWeekSlotSequence(
      [slot(3, 2, '08:00'), slot(2, 1, '19:00'), slot(1, 1, '07:00')],
      DAYS,
      new Set()
    );
    expect(seq.map((s) => [s.scheduleId, s.date])).toEqual([
      [1, '2026-12-07'],
      [2, '2026-12-07'],
      [3, '2026-12-08'],
    ]);
  });

  it('clases a la misma hora quedan en el orden en que se apilan en la celda', () => {
    const seq = buildWeekSlotSequence(
      [slot(9, 1, '18:00'), slot(4, 1, '18:00'), slot(7, 1, '18:00')],
      DAYS,
      new Set()
    );
    expect(seq.map((s) => s.scheduleId)).toEqual([9, 4, 7]);
  });

  it('saltea los feriados y los días fuera de la grilla', () => {
    const seq = buildWeekSlotSequence(
      [slot(1, 1, '07:00'), slot(2, 2, '07:00'), slot(3, 3, '07:00'), slot(4, 5, '07:00')],
      DAYS,
      new Set(['2026-12-08'])
    );
    expect(seq.map((s) => s.scheduleId)).toEqual([1, 3]);
  });

  it('el mismo horario semanal aparece una vez por día en que se dicta', () => {
    const seq = buildWeekSlotSequence([slot(5, 2, '10:00')], DAYS, new Set());
    expect(seq).toHaveLength(1);
    expect(seq[0]).toEqual({
      scheduleId: 5,
      date: '2026-12-08',
      label: 'Mar 8 · 10:00 · Clase',
    });
  });

  it('la etiqueta corta los segundos de la hora', () => {
    const [first] = buildWeekSlotSequence([slot(1, 3, '18:30:00', 'Calistenia')], DAYS, new Set());
    expect(first?.label).toBe('Mie 9 · 18:30 · Calistenia');
  });
});

describe('slotNeighbors', () => {
  const seq = buildWeekSlotSequence(
    [slot(1, 1, '07:00'), slot(2, 1, '19:00'), slot(3, 2, '08:00')],
    DAYS,
    new Set()
  );

  it('en el medio tiene anterior y siguiente', () => {
    const n = slotNeighbors(seq, 2, '2026-12-07');
    expect(n.prev?.scheduleId).toBe(1);
    expect(n.next?.scheduleId).toBe(3);
  });

  it('en el primero de la semana no hay anterior; en el último no hay siguiente', () => {
    expect(slotNeighbors(seq, 1, '2026-12-07').prev).toBeNull();
    expect(slotNeighbors(seq, 3, '2026-12-08').next).toBeNull();
  });

  it('un horario que ya no está en la grilla no tiene flechas', () => {
    expect(slotNeighbors(seq, 99, '2026-12-07')).toEqual({ prev: null, next: null });
    expect(slotNeighbors(seq, null, '')).toEqual({ prev: null, next: null });
  });

  it('distingue el mismo horario en otra fecha', () => {
    expect(slotNeighbors(seq, 1, '2026-12-08')).toEqual({ prev: null, next: null });
  });
});
