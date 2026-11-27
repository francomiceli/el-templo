import { describe, it, expect } from 'vitest';
import type { AdminEncuentroSummary } from 'src/types/encuentros';
import {
  BAR_COLORS,
  barCounter,
  barKind,
  barLabel,
  monthGrid,
  monthLabel,
  monthRange,
  upcoming,
} from '../encuentro-calendar';

function enc(over: Partial<AdminEncuentroSummary> = {}): AdminEncuentroSummary {
  return {
    id: 1,
    groupId: 1,
    groupSize: 1,
    title: 'Fiesta de fin de año',
    date: '2026-12-19',
    startTime: '21:00',
    mode: 'asisto',
    status: 'activo',
    capacity: null,
    goingCount: 0,
    waitlistCount: 0,
    placeLabel: 'Mario Bravo',
    scheduleId: null,
    ...over,
  };
}

describe('monthGrid (D-24)', () => {
  const grid = monthGrid(2026, 12, '2026-12-10');

  it('diciembre de 2026 son 5 semanas de 7 celdas, de lunes a domingo', () => {
    expect(grid).toHaveLength(5);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0]?.[0]?.iso).toBe('2026-11-30');
    expect(grid[0]?.[0]?.inMonth).toBe(false);
    expect(grid[4]?.[6]?.iso).toBe('2027-01-03');
  });

  it('la última columna es domingo', () => {
    expect(grid[0]?.[6]?.iso).toBe('2026-12-06');
    expect(grid[1]?.[6]?.iso).toBe('2026-12-13');
  });

  it('marca hoy, los días pasados y los del mes', () => {
    const flat = grid.flat();
    const today = flat.find((c) => c.iso === '2026-12-10');
    expect(today?.isToday).toBe(true);
    expect(today?.isPast).toBe(false);
    expect(flat.find((c) => c.iso === '2026-12-09')?.isPast).toBe(true);
    expect(flat.find((c) => c.iso === '2026-12-11')?.isPast).toBe(false);
    expect(flat.find((c) => c.iso === '2026-12-01')?.inMonth).toBe(true);
    expect(flat.find((c) => c.iso === '2026-12-01')?.day).toBe(1);
  });

  it('un mes que empieza lunes y termina domingo no suma semanas de más', () => {
    // Junio de 2026 empieza lunes y termina martes: 5 semanas.
    const june = monthGrid(2026, 6, '2026-06-10');
    expect(june[0]?.[0]?.iso).toBe('2026-06-01');
    expect(june).toHaveLength(5);
  });
});

describe('monthRange', () => {
  it('cubre la grilla entera (también los días de otros meses)', () => {
    expect(monthRange(2026, 12)).toEqual({ from: '2026-11-30', to: '2027-01-03' });
  });
});

describe('monthLabel', () => {
  it('"Diciembre 2026"', () => {
    expect(monthLabel(2026, 12)).toBe('Diciembre 2026');
  });
});

describe('barKind y colores (D-24)', () => {
  it('cancelada gana sobre todo lo demás', () => {
    expect(barKind(enc({ status: 'cancelado', mode: 'reservable', groupSize: 3 }))).toBe(
      'cancelada'
    );
  });

  it('reservable', () => {
    expect(barKind(enc({ mode: 'reservable', groupSize: 3 }))).toBe('reservable');
  });

  it('grupo de 2 o más fechas', () => {
    expect(barKind(enc({ groupSize: 2 }))).toBe('grupo');
  });

  it('fecha única', () => {
    expect(barKind(enc())).toBe('unica');
  });

  it('colores del UI-SPEC', () => {
    expect(BAR_COLORS.unica).toBe('#96593a');
    expect(BAR_COLORS.grupo).toBe('#7d5d42');
    expect(BAR_COLORS.reservable).toBe('#5f584d');
    expect(BAR_COLORS.cancelada).toEqual({ bg: '#e7dfd3', text: '#5f584d' });
  });
});

describe('barCounter', () => {
  it('sin cupo: "132 van"', () => {
    expect(barCounter(enc({ goingCount: 132 }))).toBe('132 van');
  });

  it('lleno con espera: "30/30 +4"', () => {
    expect(barCounter(enc({ capacity: 30, goingCount: 30, waitlistCount: 4 }))).toBe('30/30 +4');
  });

  it('con cupo: "14/20"', () => {
    expect(barCounter(enc({ capacity: 20, goingCount: 14 }))).toBe('14/20');
  });
});

describe('barLabel', () => {
  it('"{hora} {título}" con la hora sin cero inicial', () => {
    expect(barLabel(enc({ startTime: '09:30', title: 'Yoga en la plaza' }))).toBe(
      '9:30 Yoga en la plaza'
    );
  });
});

describe('upcoming', () => {
  const today = '2026-12-10';

  it('trae hasta N activas dentro de los días pedidos, ordenadas', () => {
    const list = [
      enc({ id: 1, date: '2026-12-30' }),
      enc({ id: 2, date: '2026-12-12', startTime: '18:00' }),
      enc({ id: 3, date: '2026-12-12', startTime: '09:00' }),
      enc({ id: 4, date: '2026-12-11', status: 'cancelado' }),
      enc({ id: 5, date: '2026-12-09' }),
      enc({ id: 6, date: '2027-02-01' }),
      enc({ id: 7, date: '2026-12-10' }),
    ];
    expect(upcoming(list, today, 30, 5).map((e) => e.id)).toEqual([7, 3, 2, 1]);
  });

  it('respeta el máximo', () => {
    const list = [1, 2, 3, 4, 5, 6, 7].map((n) =>
      enc({ id: n, date: `2026-12-${String(10 + n).padStart(2, '0')}` })
    );
    expect(upcoming(list, today, 30, 5)).toHaveLength(5);
  });
});
