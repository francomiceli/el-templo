import { describe, it, expect } from 'vitest';
import type { AdminEncuentroDetail } from 'src/types/encuentros';
import {
  AURA_DEFAULT,
  MAX_DATES,
  WIZARD_STEPS,
  autoNotices,
  cardDateLine,
  clampAura,
  dateBadge,
  datesHelpText,
  emptyWizardForm,
  formFromDetail,
  isDateSelectable,
  longDateEs,
  missingForPublish,
  pageKicker,
  placeLabelOf,
  previewInputs,
  reconcileDatesWithSchedule,
  shortDateEs,
  stepErrors,
  summaryPhrase,
  toCreateBody,
  toUpdateBody,
  type WizardContext,
  type WizardForm,
} from '../encuentro-wizard';

const CTX: WizardContext = {
  branches: [
    { id: 1, name: 'Mario Bravo' },
    { id: 2, name: 'Alberti' },
  ],
  schedules: [
    {
      id: 77,
      activityName: 'Funcional',
      branchId: 1,
      branchName: 'Mario Bravo',
      dayOfWeek: 5,
      startTime: '19:00',
      capacity: 20,
    },
  ],
};

/** Un paso a paso "Asisto" completo y válido, una fecha. */
function filled(over: Partial<WizardForm> = {}): WizardForm {
  return {
    ...emptyWizardForm(),
    title: 'Fiesta de fin de año',
    description: 'Cerramos el año juntos.',
    dates: ['2026-12-19'],
    startTime: '21:00',
    placeKind: 'sede',
    placeBranchId: 1,
    scopeBranchIds: [1],
    ...over,
  };
}

function detail(over: Partial<AdminEncuentroDetail> = {}): AdminEncuentroDetail {
  return {
    id: 5,
    groupId: 2,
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
    description: 'Cerramos el año juntos.',
    whatToBring: null,
    coverKind: 'dibujo',
    coverKey: 'luces',
    coverUrl: null,
    arrivalTime: null,
    placeBranchId: 1,
    placeName: null,
    placeAddress: null,
    scopeBranchIds: [1],
    auraAmount: 1,
    whoCanJoin: 'activos',
    notifyOnPublish: true,
    timezone: 'America/Argentina/Buenos_Aires',
    groupDates: [{ id: 5, date: '2026-12-19', status: 'activo' }],
    scheduleDayOfWeek: null,
    ...over,
  };
}

describe('emptyWizardForm', () => {
  it('arranca con Aura 1, solo alumnos activos, aviso prendido, dibujo "luces" y modo Asisto (D-10, D-27)', () => {
    const form = emptyWizardForm();
    expect(form.auraAmount).toBe(AURA_DEFAULT);
    expect(form.auraAmount).toBe(1);
    expect(form.whoCanJoin).toBe('activos');
    expect(form.notifyOnPublish).toBe(true);
    expect(form.coverKind).toBe('dibujo');
    expect(form.coverKey).toBe('luces');
    expect(form.mode).toBe('asisto');
    expect(form.dates).toEqual([]);
  });

  it('con una fecha del calendario la deja tildada (D-24)', () => {
    expect(emptyWizardForm('2026-12-19').dates).toEqual(['2026-12-19']);
  });

  it('tiene siete pasos y "Cómo se anotan" va en segundo lugar', () => {
    expect(WIZARD_STEPS).toHaveLength(7);
    expect(WIZARD_STEPS[1]?.label).toBe('Cómo se anotan');
  });
});

describe('isDateSelectable (D-05, D-28, D-29)', () => {
  const base = {
    today: '2026-12-10',
    mode: 'asisto' as const,
    scheduleDayOfWeek: null,
    selected: [],
  };

  it('en modo Asisto el domingo es seleccionable', () => {
    expect(isDateSelectable('2026/12/20', base)).toBe(true);
  });

  it('una fecha pasada no es seleccionable, pero hoy sí', () => {
    expect(isDateSelectable('2026/12/09', base)).toBe(false);
    expect(isDateSelectable('2026/12/10', base)).toBe(true);
  });

  it('en un reservable solo deja el día de la semana del horario (viernes = 5)', () => {
    const reservable = { ...base, mode: 'reservable' as const, scheduleDayOfWeek: 5 };
    expect(isDateSelectable('2026/12/18', reservable)).toBe(true);
    expect(isDateSelectable('2026/12/19', reservable)).toBe(false);
    expect(isDateSelectable('2026/12/20', reservable)).toBe(false);
  });

  it('con 6 elegidas solo deja destildar las ya elegidas', () => {
    const selected = [
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ];
    expect(selected).toHaveLength(MAX_DATES);
    expect(isDateSelectable('2026/12/17', { ...base, selected })).toBe(false);
    expect(isDateSelectable('2026/12/16', { ...base, selected })).toBe(true);
  });

  it('en edición (single) otra fecha válida reemplaza a la elegida: el tope no aplica', () => {
    const single = { ...base, single: true, selected: ['2026-12-19'] };
    expect(isDateSelectable('2026/12/26', single)).toBe(true);
    expect(isDateSelectable('2026/12/09', single)).toBe(false);
  });
});

describe('reconcileDatesWithSchedule (D-28)', () => {
  it('quita las fechas que no caen el día del horario', () => {
    expect(reconcileDatesWithSchedule(['2026-12-18', '2026-12-20'], 5)).toEqual({
      kept: ['2026-12-18'],
      removed: ['2026-12-20'],
    });
  });

  it('sin horario no quita nada', () => {
    expect(reconcileDatesWithSchedule(['2026-12-18', '2026-12-20'], null)).toEqual({
      kept: ['2026-12-18', '2026-12-20'],
      removed: [],
    });
  });
});

describe('stepErrors y missingForPublish', () => {
  it('paso 1 sin nombre', () => {
    expect(stepErrors(filled({ title: '  ' }), 1, CTX)).toEqual(['Falta el nombre.']);
  });

  it('paso 3 sin fechas', () => {
    expect(stepErrors(filled({ dates: [] }), 3, CTX)).toEqual(['Elegí al menos una fecha.']);
  });

  it('paso 3: la llegada tiene que ser antes del inicio', () => {
    const errors = stepErrors(filled({ startTime: '21:00', arrivalTime: '21:30' }), 3, CTX);
    expect(errors).toEqual(['La hora de llegada tiene que ser antes de la de inicio.']);
    expect(stepErrors(filled({ startTime: '21:00', arrivalTime: '20:45' }), 3, CTX)).toEqual([]);
  });

  it('paso 4: "otro lugar" sin lugar escrito', () => {
    const form = filled({ placeKind: 'otro', placeBranchId: null, placeName: '' });
    expect(stepErrors(form, 4, CTX)).toEqual(['Escribí el lugar.']);
  });

  it('paso 5 sin sedes (D-11)', () => {
    expect(stepErrors(filled({ scopeBranchIds: [] }), 5, CTX)).toEqual([
      'Elegí al menos una sede.',
    ]);
  });

  it('paso 2: reservable sin horario', () => {
    const form = filled({ mode: 'reservable', scheduleId: null });
    expect(stepErrors(form, 2, CTX)).toEqual(['Elegí el horario de Reservas.']);
  });

  it('paso 2: cupo 0 con cupo prendido', () => {
    expect(stepErrors(filled({ hasCapacity: true, capacity: 0 }), 2, CTX)).toEqual([
      'El cupo tiene que ser de al menos 1.',
    ]);
  });

  it('en edición el cupo no puede bajar de los anotados', () => {
    const form = filled({ hasCapacity: true, capacity: 5 });
    expect(stepErrors(form, 2, { ...CTX, editing: true, goingCount: 8 })).toEqual([
      'Ya hay 8 anotados: el cupo no puede ser menor.',
    ]);
  });

  it('un paso a paso completo no tiene faltantes, y uno vacío los lista sin repetir', () => {
    expect(missingForPublish(filled(), CTX)).toEqual([]);
    const missing = missingForPublish(emptyWizardForm(), CTX);
    expect(missing).toContain('Falta el nombre.');
    expect(missing).toContain('Elegí al menos una fecha.');
    expect(missing).toContain('Elegí al menos una sede.');
    expect(new Set(missing).size).toBe(missing.length);
  });
});

describe('clampAura (D-27)', () => {
  it('va de 0 a 5', () => {
    expect(clampAura(-1)).toBe(0);
    expect(clampAura(9)).toBe(5);
    expect(clampAura(3)).toBe(3);
  });
});

describe('toCreateBody', () => {
  it('un reservable manda cupo, Aura, llegada y lugar escrito en null', () => {
    const body = toCreateBody(
      filled({
        mode: 'reservable',
        scheduleId: 77,
        scheduleDayOfWeek: 5,
        hasCapacity: true,
        capacity: 30,
        auraAmount: 3,
        arrivalTime: '20:30',
        placeName: 'Playa',
        dates: ['2026-12-18'],
      })
    );
    expect(body.mode).toBe('reservable');
    expect(body.scheduleId).toBe(77);
    expect(body.capacity).toBeNull();
    expect(body.auraAmount).toBe(0);
    expect(body.arrivalTime).toBeNull();
    expect(body.placeName).toBeNull();
  });

  it('"Asisto" sin cupo manda capacity null y ordena las fechas', () => {
    const body = toCreateBody(filled({ dates: ['2026-12-26', '2026-12-19'] }));
    expect(body.capacity).toBeNull();
    expect(body.scheduleId).toBeNull();
    expect(body.dates).toEqual(['2026-12-19', '2026-12-26']);
  });

  it('con lugar escrito no manda sede', () => {
    const body = toCreateBody(
      filled({ placeKind: 'otro', placeBranchId: 1, placeName: ' Playa Varese ', placeAddress: '' })
    );
    expect(body.placeBranchId).toBeNull();
    expect(body.placeName).toBe('Playa Varese');
    expect(body.placeAddress).toBeNull();
  });

  it('con sede no manda lugar escrito y con dibujo no manda foto', () => {
    const body = toCreateBody(filled({ placeName: 'sobra', coverUrl: 'https://x/y.jpg' }));
    expect(body.placeBranchId).toBe(1);
    expect(body.placeName).toBeNull();
    expect(body.coverKind).toBe('dibujo');
    expect(body.coverKey).toBe('luces');
    expect(body.coverUrl).toBeNull();
  });
});

describe('edición de una fecha (D-29, DP-46)', () => {
  it('formFromDetail deja UNA fecha y el día de la semana del horario', () => {
    const form = formFromDetail(
      detail({
        mode: 'reservable',
        scheduleId: 77,
        scheduleDayOfWeek: 5,
        date: '2026-12-18',
        groupSize: 3,
        placeBranchId: null,
      })
    );
    expect(form.dates).toEqual(['2026-12-18']);
    expect(form.mode).toBe('reservable');
    expect(form.scheduleDayOfWeek).toBe(5);
    const opts = {
      today: '2026-12-10',
      mode: form.mode,
      scheduleDayOfWeek: form.scheduleDayOfWeek,
      selected: form.dates,
      single: true,
    };
    expect(isDateSelectable('2026/12/25', opts)).toBe(true);
    expect(isDateSelectable('2026/12/26', opts)).toBe(false);
  });

  it('toUpdateBody con solo el título cambiado manda solo el título', () => {
    const initial = formFromDetail(detail());
    expect(toUpdateBody(initial, { ...initial, title: 'Otro nombre' })).toEqual({
      title: 'Otro nombre',
    });
  });

  it('toUpdateBody sin cambios manda {}', () => {
    const initial = formFromDetail(detail());
    expect(toUpdateBody(initial, { ...initial })).toEqual({});
  });

  it('el cambio de fecha va como `date`, nunca como `dates`', () => {
    const initial = formFromDetail(detail());
    const body = toUpdateBody(initial, { ...initial, dates: ['2026-12-26'] });
    expect(body).toEqual({ date: '2026-12-26' });
    expect('dates' in body).toBe(false);
  });

  it('cambiar el lugar manda los tres campos del lugar juntos', () => {
    const initial = formFromDetail(detail());
    const body = toUpdateBody(initial, {
      ...initial,
      placeKind: 'otro',
      placeBranchId: null,
      placeName: 'Playa Varese',
      placeAddress: 'Bajada de Alem',
    });
    expect(body).toEqual({
      placeBranchId: null,
      placeName: 'Playa Varese',
      placeAddress: 'Bajada de Alem',
    });
  });

  it('un reservable nunca manda hora, lugar ni cupo', () => {
    const initial = formFromDetail(
      detail({ mode: 'reservable', scheduleId: 77, scheduleDayOfWeek: 5, placeBranchId: null })
    );
    const body = toUpdateBody(initial, {
      ...initial,
      startTime: '10:00',
      placeKind: 'otro',
      placeName: 'Playa',
      hasCapacity: true,
      capacity: 9,
    });
    expect(body).toEqual({});
  });
});

describe('autoNotices (D-21, D-27)', () => {
  const dates3 = ['2026-12-12', '2026-12-19', '2026-12-26'];

  it('"Asisto" con cupo y 3 fechas: 5 líneas, con las aclaraciones de varias fechas', () => {
    const lines = autoNotices(filled({ hasCapacity: true, capacity: 30, dates: dates3 }));
    expect(lines).toHaveLength(5);
    expect(lines[0]?.text).toContain('(un solo aviso para todas las fechas)');
    expect(lines[3]?.text).toContain('(por fecha, solo si tiene pocos anotados)');
    expect(lines.every((l) => l.on)).toBe(true);
  });

  it('el aviso de publicar sigue al interruptor', () => {
    const lines = autoNotices(filled({ notifyOnPublish: false }));
    expect(lines[0]?.on).toBe(false);
  });

  it('un reservable tiene recordatorio y último llamado apagados', () => {
    const lines = autoNotices(filled({ mode: 'reservable', scheduleId: 77 }));
    expect(lines).toHaveLength(4);
    expect(lines[1]?.on).toBe(false);
    expect(lines[3]?.on).toBe(false);
  });

  it('sin cupo no está "Conseguiste lugar"', () => {
    const lines = autoNotices(filled({ hasCapacity: false }));
    expect(lines).toHaveLength(4);
    expect(lines.some((l) => l.text.includes('Conseguiste lugar'))).toBe(false);
  });
});

describe('summaryPhrase', () => {
  const joined = (parts: ReturnType<typeof summaryPhrase>) => parts.map((p) => p.text).join('');

  it('un paso a paso completo de 1 fecha dice día y hora', () => {
    const text = joined(summaryPhrase(filled(), CTX));
    expect(text).toContain('Fiesta de fin de año, ');
    expect(text).toContain('el sábado 19 de diciembre a las 21:00');
    expect(text).toContain('en Mario Bravo');
    expect(text).toContain('Para alumnos activos de Mario Bravo.');
    expect(text).toContain('Sin cupo. Anotarse da 1 de Aura.');
  });

  it('sin fecha marca "falta la fecha" y lleva al paso 3', () => {
    const parts = summaryPhrase(filled({ dates: [] }), CTX);
    const missing = parts.find((p) => p.missing && p.text === 'falta la fecha');
    expect(missing).toBeDefined();
    expect(missing?.step).toBe(3);
  });

  it('con varias fechas las lista y usa la hora sin cero inicial', () => {
    const text = joined(
      summaryPhrase(
        filled({ dates: ['2026-12-05', '2026-12-12', '2026-12-19'], startTime: '09:00' }),
        CTX
      )
    );
    expect(text).toContain('3 fechas (sáb 5 dic, sáb 12 dic y sáb 19 dic) a las 9:00');
  });

  it('un reservable usa la frase de Reservas y la sede del horario', () => {
    const text = joined(
      summaryPhrase(
        filled({ mode: 'reservable', scheduleId: 77, scheduleDayOfWeek: 5, startTime: '19:00' }),
        CTX
      )
    );
    expect(text).toContain('Se anotan por Reservas, con plan o pase');
    expect(text).toContain('en Mario Bravo');
  });

  it('nunca usa la palabra "evento"', () => {
    expect(joined(summaryPhrase(emptyWizardForm(), CTX)).toLowerCase()).not.toContain('evento');
  });
});

describe('fechas en español', () => {
  it('longDateEs y shortDateEs', () => {
    expect(longDateEs('2026-12-19')).toBe('sábado 19 de diciembre');
    expect(shortDateEs('2026-12-05')).toBe('sáb 5 dic');
  });

  it('ficha de fecha, renglón de fecha de la tarjeta y kicker de la portada', () => {
    expect(dateBadge('2026-12-19')).toEqual({ month: 'DIC', day: 19 });
    expect(dateBadge('no es fecha')).toBeNull();
    expect(cardDateLine('2026-12-19', '09:30')).toBe('Sábado 19 de diciembre · 9:30');
    expect(pageKicker('2026-12-19', '21:00')).toBe('SÁBADO · 21:00 HS');
  });

  it('datesHelpText: una fecha en domingo avisa que se puede, y con 6 avisa el tope', () => {
    expect(datesHelpText(['2026-12-20'])).toBe(
      'Cae domingo 20 de diciembre. Los encuentros pueden ser en domingo.'
    );
    const six = [
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ];
    expect(datesHelpText(six)).toContain('Llegaste al tope de 6 fechas.');
    expect(datesHelpText([])).toBe('');
  });
});

describe('vista previa (pasos 6 y 7)', () => {
  it('placeLabelOf: sede elegida, lugar escrito o sede del horario en un reservable', () => {
    expect(placeLabelOf(filled(), CTX)).toBe('Mario Bravo');
    expect(placeLabelOf(filled({ placeBranchId: null }), CTX)).toBe('');
    expect(
      placeLabelOf(
        filled({ placeKind: 'otro', placeName: '  Playa Varese ', placeBranchId: null }),
        CTX
      )
    ).toBe('Playa Varese');
    expect(
      placeLabelOf(filled({ mode: 'reservable', scheduleId: 77, placeBranchId: 2 }), CTX)
    ).toBe('Mario Bravo');
    expect(placeLabelOf(filled({ mode: 'reservable', scheduleId: null }), CTX)).toBe('');
  });

  it('previewInputs: primera fecha, cantidad de fechas y cupo solo en Asisto con cupo', () => {
    const form = filled({ dates: ['2026-12-26', '2026-12-19'], hasCapacity: true, capacity: 20 });
    const p = previewInputs(form, CTX);
    expect(p.date).toBe('2026-12-19');
    expect(p.datesCount).toBe(2);
    expect(p.capacity).toBe(20);
    expect(p.placeLabel).toBe('Mario Bravo');
    expect(previewInputs(filled({ hasCapacity: true, capacity: null }), CTX).capacity).toBeNull();
    expect(
      previewInputs(
        filled({ mode: 'reservable', scheduleId: 77, hasCapacity: true, capacity: 9 }),
        CTX
      ).capacity
    ).toBeNull();
  });

  it('previewInputs: sin fechas la fecha es null', () => {
    const p = previewInputs(filled({ dates: [] }), CTX);
    expect(p.date).toBeNull();
    expect(p.datesCount).toBe(0);
  });
});
