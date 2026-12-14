// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, it, expect } from 'vitest';
import {
  buildSendSegmentPayload,
  canSendSegment,
  encuentroOptionLabel,
  encuentrosRange,
  localDateString,
  upcomingEncuentroOptions,
} from '../send-segment';
import type { SendSegmentForm } from '../send-segment';
import type { AdminEncuentroSummary } from 'src/types/encuentros';

function form(overrides: Partial<SendSegmentForm> = {}): SendSegmentForm {
  return {
    title: 'Hola',
    body: 'Mensaje',
    titleFemale: '',
    bodyFemale: '',
    targetMode: 'section',
    destination: { type: 'app_section', section: 'mi_2026', whatsappText: null },
    encuentroId: null,
    segmentIds: ['optima'],
    ...overrides,
  };
}

function encuentro(overrides: Partial<AdminEncuentroSummary>): AdminEncuentroSummary {
  return {
    id: 1,
    groupId: 1,
    groupSize: 1,
    title: 'Asado de fin de año',
    date: '2026-12-20',
    startTime: '21:00',
    mode: 'asisto',
    status: 'activo',
    capacity: null,
    goingCount: 0,
    waitlistCount: 0,
    placeLabel: 'Sede',
    scheduleId: null,
    ...overrides,
  } as AdminEncuentroSummary;
}

describe('buildSendSegmentPayload', () => {
  it('a una sección: viaja destination y no encuentroId', () => {
    const payload = buildSendSegmentPayload(form({ title: '  Hola ', body: ' Mensaje ' }));
    expect(payload).toEqual({
      title: 'Hola',
      body: 'Mensaje',
      segmentIds: ['optima'],
      destination: { type: 'app_section', section: 'mi_2026', whatsappText: null },
    });
    expect('encuentroId' in payload).toBe(false);
  });

  it('a un encuentro: viaja encuentroId y NO destination (la API rechaza los dos juntos)', () => {
    const payload = buildSendSegmentPayload(form({ targetMode: 'encuentro', encuentroId: 42 }));
    expect(payload).toEqual({
      title: 'Hola',
      body: 'Mensaje',
      segmentIds: ['optima'],
      encuentroId: 42,
    });
    expect('destination' in payload).toBe(false);
  });

  it('volver a "una sección" con un encuentro ya elegido no manda el encuentro', () => {
    const payload = buildSendSegmentPayload(form({ targetMode: 'section', encuentroId: 42 }));
    expect('encuentroId' in payload).toBe(false);
  });

  it('la variante femenina viaja solo con los dos textos', () => {
    expect(
      buildSendSegmentPayload(form({ titleFemale: ' Hola ', bodyFemale: ' Bienvenida ' }))
    ).toMatchObject({ titleFemale: 'Hola', bodyFemale: 'Bienvenida' });
    const solo = buildSendSegmentPayload(form({ titleFemale: 'Hola', bodyFemale: '  ' }));
    expect('titleFemale' in solo).toBe(false);
    expect('bodyFemale' in solo).toBe(false);
  });

  it('a un encuentro sin elegirlo: lanza', () => {
    expect(() => buildSendSegmentPayload(form({ targetMode: 'encuentro' }))).toThrow(
      'Falta elegir el encuentro'
    );
  });
});

describe('canSendSegment', () => {
  it('pide título, mensaje y al menos un segmento', () => {
    expect(canSendSegment(form())).toBe(true);
    expect(canSendSegment(form({ title: '  ' }))).toBe(false);
    expect(canSendSegment(form({ body: '' }))).toBe(false);
    expect(canSendSegment(form({ segmentIds: [] }))).toBe(false);
  });

  it('a un encuentro, además pide el encuentro elegido', () => {
    expect(canSendSegment(form({ targetMode: 'encuentro' }))).toBe(false);
    expect(canSendSegment(form({ targetMode: 'encuentro', encuentroId: 7 }))).toBe(true);
  });
});

describe('upcomingEncuentroOptions', () => {
  it('deja los activos de hoy en adelante, del más cercano al más lejano', () => {
    const options = upcomingEncuentroOptions(
      [
        encuentro({ id: 3, date: '2027-01-10', title: 'Lejano' }),
        encuentro({ id: 1, date: '2026-12-13', startTime: '20:00', title: 'Hoy tarde' }),
        encuentro({ id: 5, date: '2026-12-13', startTime: '09:00', title: 'Hoy temprano' }),
        encuentro({ id: 2, date: '2026-12-12', title: 'Ayer' }),
        encuentro({ id: 4, date: '2026-12-20', status: 'cancelado', title: 'Cancelado' }),
      ],
      '2026-12-13'
    );
    expect(options.map((option) => option.value)).toEqual([5, 1, 3]);
  });

  it('sin encuentros: lista vacía', () => {
    expect(upcomingEncuentroOptions([], '2026-12-13')).toEqual([]);
  });

  it('cada fecha de un mismo encuentro es una opción', () => {
    const options = upcomingEncuentroOptions(
      [
        encuentro({ id: 10, groupId: 9, date: '2026-12-20' }),
        encuentro({ id: 11, groupId: 9, date: '2026-12-27' }),
      ],
      '2026-12-13'
    );
    expect(options).toEqual([
      { label: 'Asado de fin de año · dom 20 dic · 21:00', value: 10 },
      { label: 'Asado de fin de año · dom 27 dic · 21:00', value: 11 },
    ]);
  });
});

describe('encuentroOptionLabel', () => {
  it('título, día de la semana, día, mes y hora', () => {
    expect(
      encuentroOptionLabel({ title: 'Caminata', date: '2026-12-19', startTime: '08:30' })
    ).toBe('Caminata · sáb 19 dic · 08:30');
    expect(encuentroOptionLabel({ title: 'Brindis', date: '2027-01-01', startTime: '00:10' })).toBe(
      'Brindis · vie 1 ene · 00:10'
    );
  });

  it('con una fecha que no se puede leer no rompe: título y hora', () => {
    expect(encuentroOptionLabel({ title: 'Raro', date: 'mañana', startTime: '10:00' })).toBe(
      'Raro · 10:00'
    );
  });
});

describe('encuentrosRange y localDateString', () => {
  it('de hoy a 180 días, en fecha local', () => {
    const today = new Date(2026, 11, 13, 23, 59);
    expect(localDateString(today)).toBe('2026-12-13');
    expect(encuentrosRange(today)).toEqual({ from: '2026-12-13', to: '2027-06-11' });
  });

  it('rellena con ceros mes y día de una cifra', () => {
    expect(localDateString(new Date(2027, 0, 5))).toBe('2027-01-05');
  });
});
