import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AdminEncuentroDetail } from 'src/types/encuentros';
import { ENCUENTROS_ADMIN_COPY } from 'src/constants/encuentros-copy';
import {
  AURA_DEFAULT,
  AVISO_FIELDS,
  MAX_DATES,
  WIZARD_STEPS,
  autoNotices,
  branchCountries,
  cardDateLine,
  clampAura,
  dateBadge,
  countryLabel,
  datesHelpText,
  emptyWizardForm,
  encuentroCountryOf,
  formFromDetail,
  formFromDraft,
  isDateSelectable,
  isValidLinkUrl,
  longDateEs,
  missingForPublish,
  needsCountryQuestion,
  pageKicker,
  placeLabelOf,
  previewInputs,
  replacesGoingBlock,
  previewLinkLabel,
  effectiveLinkPremium,
  effectiveGoingLabel,
  effectiveLinkReplacesGoing,
  hasLinkButton,
  linkButtonLabel,
  reconcileDatesWithSchedule,
  shortDateEs,
  stepErrors,
  summaryPhrase,
  toCreateBody,
  toUpdateBody,
  withCountryReset,
  type WizardContext,
  type WizardForm,
} from '../encuentro-wizard';

const CTX: WizardContext = {
  branches: [
    { id: 1, name: 'Mario Bravo', country: 'AR' },
    { id: 2, name: 'Alberti', country: 'AR' },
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
    ...over,
  };
}

/** Quien crea ve sedes de dos países (el dueño): "En otro lugar" pregunta el país. */
const CTX_DOS_PAISES: WizardContext = {
  ...CTX,
  branches: [
    { id: 1, name: 'Mario Bravo', country: 'AR' },
    { id: 2, name: 'Alberti', country: 'AR' },
    { id: 9, name: 'Eixample', country: 'ES' },
  ],
  schedules: [
    {
      id: 88,
      activityName: 'Funcional',
      branchId: 9,
      branchName: 'Eixample',
      dayOfWeek: 5,
      startTime: '19:00',
      capacity: 20,
    },
  ],
};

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
    linkUrl: null,
    linkLabel: null,
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
    showGoingCount: true,
    coverKind: 'dibujo',
    coverKey: 'luces',
    coverUrl: null,
    arrivalTime: null,
    placeBranchId: 1,
    placeName: null,
    placeAddress: null,
    scopeBranchIds: [1],
    country: 'AR',
    auraAmount: 1,
    whoCanJoin: 'activos',
    notifyOnPublish: true,
    publishPushTitle: null,
    publishPushBody: null,
    lastCallPushTitle: null,
    lastCallPushBody: null,
    reminderPushTitle: null,
    reminderPushBody: null,
    changePushTitle: null,
    changePushBody: null,
    cancelPushTitle: null,
    cancelPushBody: null,
    promotedPushTitle: null,
    promotedPushBody: null,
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

  it('los doce textos propios de los avisos arrancan en null (automáticos)', () => {
    const form = emptyWizardForm();
    const fields = Object.values(AVISO_FIELDS).flatMap((f) => [f.title, f.body]);
    expect(fields).toHaveLength(12);
    expect(new Set(fields).size).toBe(12);
    for (const field of fields) expect(form[field], field).toBeNull();
  });

  it('no tiene sedes convocadas y arranca sin país (D-22)', () => {
    const form = emptyWizardForm();
    expect('scopeBranchIds' in form).toBe(false);
    expect(form.country).toBeNull();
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

  it('paso 5: si no hace falta la pregunta del país no hay errores (ya no existen las sedes convocadas)', () => {
    expect(stepErrors(filled(), 5, CTX)).toEqual([]);
    expect(stepErrors(emptyWizardForm(), 5, CTX)).toEqual([]);
    expect(stepErrors(filled({ placeKind: 'otro', placeName: 'Playa' }), 5, CTX)).toEqual([]);
  });

  it('paso 5: con "otro lugar" y dos países, sin país elegido pide el país; con país elegido no', () => {
    const otro = { placeKind: 'otro' as const, placeBranchId: null, placeName: 'Playa Varese' };
    expect(stepErrors(filled(otro), 5, CTX_DOS_PAISES)).toEqual(['Elegí el país.']);
    expect(stepErrors(filled({ ...otro, country: 'ES' }), 5, CTX_DOS_PAISES)).toEqual([]);
  });

  it('paso 5: en edición el país nunca bloquea guardar', () => {
    const otro = filled({ placeKind: 'otro', placeBranchId: null, placeName: 'Playa Varese' });
    expect(stepErrors(otro, 5, { ...CTX_DOS_PAISES, editing: true })).toEqual([]);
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
    expect(missing).not.toContain('Elegí al menos una sede.');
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

  it('nunca manda sedes convocadas (D-22)', () => {
    const body = toCreateBody(filled(), CTX);
    expect('scopeBranchIds' in body).toBe(false);
  });

  it('"otro lugar" con país elegido manda el país', () => {
    const otro = { placeKind: 'otro' as const, placeBranchId: null, placeName: 'Playa Varese' };
    expect(toCreateBody(filled({ ...otro, country: 'ES' }), CTX_DOS_PAISES).country).toBe('ES');
    expect(toCreateBody(filled({ ...otro, country: 'AR' }), CTX_DOS_PAISES).country).toBe('AR');
  });

  it('con una sede elegida no manda el país, aunque el formulario haya quedado con uno', () => {
    const body = toCreateBody(filled({ country: 'ES' }), CTX_DOS_PAISES);
    expect('country' in body).toBe(false);
  });

  it('un reservable no manda el país', () => {
    const body = toCreateBody(
      filled({ mode: 'reservable', scheduleId: 88, placeKind: 'otro', country: 'ES' }),
      CTX_DOS_PAISES
    );
    expect('country' in body).toBe(false);
  });

  it('"otro lugar" con sedes de un solo país manda ese país sin preguntarlo', () => {
    const body = toCreateBody(
      filled({ placeKind: 'otro', placeBranchId: null, placeName: 'Playa Varese' }),
      CTX
    );
    expect(body.country).toBe('AR');
  });

  it('"otro lugar" con dos países y sin elegir no manda país', () => {
    const body = toCreateBody(
      filled({ placeKind: 'otro', placeBranchId: null, placeName: 'Playa Varese' }),
      CTX_DOS_PAISES
    );
    expect('country' in body).toBe(false);
  });
});

describe('país del encuentro (D-22, Propuesta 22)', () => {
  const OTRO = { placeKind: 'otro' as const, placeBranchId: null, placeName: 'Playa Varese' };

  it('branchCountries: los dos países sin repetir y siempre en el mismo orden', () => {
    expect(branchCountries(CTX_DOS_PAISES.branches ?? [])).toEqual(['AR', 'ES']);
    expect(
      branchCountries([
        { id: 1, name: 'a', country: 'ES' },
        { id: 2, name: 'b', country: 'AR' },
        { id: 3, name: 'c', country: 'ES' },
      ])
    ).toEqual(['AR', 'ES']);
  });

  it('branchCountries: una sede sin país cuenta como Argentina', () => {
    expect(branchCountries([{ id: 1, name: 'Mario Bravo' }])).toEqual(['AR']);
  });

  it('branchCountries: ignora las virtuales y los códigos desconocidos', () => {
    expect(
      branchCountries([
        { id: 1, name: 'Mario Bravo', country: 'AR' },
        { id: 7, name: 'Templo Online', country: 'ES', isVirtual: true },
        { id: 8, name: 'Otra', country: 'BR' },
      ])
    ).toEqual(['AR']);
    expect(branchCountries([])).toEqual([]);
  });

  it('needsCountryQuestion: verdadero solo con "otro lugar", "Asisto" y sedes de más de un país', () => {
    const branches = CTX_DOS_PAISES.branches ?? [];
    expect(needsCountryQuestion(filled(OTRO), branches)).toBe(true);
    expect(needsCountryQuestion(filled(), branches)).toBe(false);
    expect(
      needsCountryQuestion(filled({ ...OTRO, mode: 'reservable', scheduleId: 88 }), branches)
    ).toBe(false);
    expect(needsCountryQuestion(filled(OTRO), CTX.branches ?? [])).toBe(false);
  });

  it('needsCountryQuestion: una sede virtual de otro país no hace que pregunte', () => {
    const branches = [
      { id: 1, name: 'Mario Bravo', country: 'AR' },
      { id: 7, name: 'Templo Online', country: 'ES', isVirtual: true },
    ];
    expect(needsCountryQuestion(filled(OTRO), branches)).toBe(false);
  });

  it('encuentroCountryOf: con una sede elegida, el país de esa sede', () => {
    expect(encuentroCountryOf(filled({ placeBranchId: 9 }), CTX_DOS_PAISES)).toBe('ES');
    expect(encuentroCountryOf(filled({ placeBranchId: 1 }), CTX_DOS_PAISES)).toBe('AR');
  });

  it('encuentroCountryOf: la sede elegida manda sobre un país que haya quedado en el formulario', () => {
    expect(encuentroCountryOf(filled({ placeBranchId: 1, country: 'ES' }), CTX_DOS_PAISES)).toBe(
      'AR'
    );
  });

  it('encuentroCountryOf: sin sede elegida todavía no se sabe', () => {
    expect(encuentroCountryOf(filled({ placeBranchId: null }), CTX_DOS_PAISES)).toBeNull();
  });

  it('encuentroCountryOf: un reservable toma el país de la sede de su horario', () => {
    expect(encuentroCountryOf(filled({ mode: 'reservable', scheduleId: 88 }), CTX_DOS_PAISES)).toBe(
      'ES'
    );
    expect(encuentroCountryOf(filled({ mode: 'reservable', scheduleId: 77 }), CTX)).toBe('AR');
    expect(encuentroCountryOf(filled({ mode: 'reservable', scheduleId: null }), CTX)).toBeNull();
  });

  it('encuentroCountryOf: "otro lugar" con país elegido, ese', () => {
    expect(encuentroCountryOf(filled({ ...OTRO, country: 'ES' }), CTX_DOS_PAISES)).toBe('ES');
  });

  it('encuentroCountryOf: "otro lugar" sin elegir y sedes de un solo país, ese país', () => {
    expect(encuentroCountryOf(filled(OTRO), CTX)).toBe('AR');
    expect(
      encuentroCountryOf(filled(OTRO), { branches: [{ id: 9, name: 'Eixample', country: 'ES' }] })
    ).toBe('ES');
  });

  it('encuentroCountryOf: "otro lugar" sin elegir y dos países, null', () => {
    expect(encuentroCountryOf(filled(OTRO), CTX_DOS_PAISES)).toBeNull();
  });

  it('countryLabel', () => {
    expect(countryLabel('AR')).toBe('Argentina');
    expect(countryLabel('ES')).toBe('España');
  });

  it('withCountryReset: al pasar a una sede o a un reservable se limpia el país elegido', () => {
    const conPais = filled({ ...OTRO, country: 'ES' });
    expect(withCountryReset(conPais, { placeKind: 'sede' })).toEqual({
      placeKind: 'sede',
      country: null,
    });
    expect(withCountryReset(conPais, { mode: 'reservable' })).toEqual({
      mode: 'reservable',
      country: null,
    });
  });

  it('withCountryReset: no toca nada si no se deja "otro lugar" o si no había país', () => {
    const conPais = filled({ ...OTRO, country: 'ES' });
    expect(withCountryReset(conPais, { title: 'Otro' })).toEqual({ title: 'Otro' });
    expect(withCountryReset(conPais, { placeKind: 'otro' })).toEqual({ placeKind: 'otro' });
    expect(withCountryReset(filled(OTRO), { placeKind: 'sede' })).toEqual({ placeKind: 'sede' });
    expect(withCountryReset(conPais, { country: 'AR' })).toEqual({ country: 'AR' });
  });

  it('la frase resumen dice el país (D-22) y, sin país resuelto, marca que falta', () => {
    const joined = (parts: ReturnType<typeof summaryPhrase>) => parts.map((p) => p.text).join('');
    const espana = summaryPhrase(filled({ ...OTRO, country: 'ES' }), CTX_DOS_PAISES);
    expect(joined(espana)).toContain('Para alumnos activos de España.');
    const sinPais = summaryPhrase(filled(OTRO), CTX_DOS_PAISES);
    const missing = sinPais.find((p) => p.text === 'falta el país');
    expect(missing).toBeDefined();
    expect(missing?.missing).toBe(true);
    expect(missing?.step).toBe(5);
    expect(joined(sinPais)).toContain('Para alumnos activos de falta el país.');
  });

  it('la frase de toda la comunidad también habla del país', () => {
    const text = summaryPhrase(filled({ whoCanJoin: 'todos' }), CTX)
      .map((p) => p.text)
      .join('');
    expect(text).toContain('Para toda la comunidad de Argentina.');
  });

  it('los avisos que salen solos dicen "todas las sedes de {país}" y "a quienes no se anotaron"', () => {
    const lines = autoNotices(filled(), 'España');
    expect(lines[0]?.text).toBe('Al publicar, a los alumnos de todas las sedes de España');
    expect(lines[3]?.text).toBe('Último llamado unos días antes, a quienes no se anotaron');
    const sinPais = autoNotices(filled(), null);
    expect(sinPais[0]?.text).toBe(
      'Al publicar, a los alumnos de todas las sedes del país del encuentro'
    );
  });

  it('ningún texto del panel de encuentros habla de sedes convocadas ni pide elegir sedes', () => {
    const texts: string[] = [];
    const sampleArgs: unknown[][] = [
      ['Argentina'],
      [null],
      [3],
      [3, true],
      [true],
      ['uno', 'dos'],
      ['uno', 3],
      ['uno', 'dos', 'tres'],
      [
        {
          count: 2,
          dateLong: 'sábado 19 de diciembre',
          shortList: 'sáb 19 dic',
          isSunday: false,
          atMax: true,
        },
      ],
    ];
    const walk = (value: unknown): void => {
      if (typeof value === 'string') {
        texts.push(value);
      } else if (Array.isArray(value)) {
        value.forEach(walk);
      } else if (typeof value === 'function') {
        for (const args of sampleArgs) {
          try {
            const out: unknown = (value as (...a: unknown[]) => unknown)(...args);
            if (typeof out === 'string') texts.push(out);
          } catch {
            // Los argumentos de ejemplo no son para esta función: se prueba con los siguientes.
          }
        }
      } else if (value !== null && typeof value === 'object') {
        Object.values(value).forEach(walk);
      }
    };
    walk(ENCUENTROS_ADMIN_COPY);
    expect(texts.length).toBeGreaterThan(80);
    for (const text of texts) {
      const lower = text.toLowerCase();
      expect(lower, text).not.toContain('convocad');
      expect(lower, text).not.toContain('elegí al menos una sede');
      expect(lower, text).not.toContain('faltan las sedes');
      expect(lower, text).not.toContain('sedes que marques');
      expect(lower, text).not.toContain(['ran', 'king'].join(''));
    }
    // Los textos nuevos están entre los recorridos (el recorrido no es un falso verde).
    expect(texts).toContain('¿En qué país?');
    expect(texts).toContain('Elegí el país.');
    expect(texts).toContain('falta el país');
    expect(texts).toContain('Lo ven los alumnos de todas las sedes de Argentina.');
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

  it('formFromDetail trae el país del encuentro y no trae sedes convocadas (D-22)', () => {
    const form = formFromDetail(detail({ country: 'ES' }));
    expect(form.country).toBe('ES');
    expect('scopeBranchIds' in form).toBe(false);
    expect(formFromDetail(detail({ country: 'AR' })).country).toBe('AR');
  });

  it('formFromDetail con un país que el panel no conoce lo deja en null', () => {
    expect(formFromDetail(detail({ country: 'BR' })).country).toBeNull();
  });

  it('toUpdateBody: cambiar cualquier cosa nunca agrega sedes convocadas ni país', () => {
    const initial = formFromDetail(
      detail({ placeBranchId: null, placeName: 'Playa', country: 'ES' })
    );
    const changed: WizardForm = {
      ...initial,
      title: 'Otro nombre',
      description: 'Otra descripción',
      startTime: '22:00',
      placeName: 'Otra playa',
      placeKind: 'sede',
      placeBranchId: 1,
      country: 'AR',
    };
    const body = toUpdateBody(initial, changed);
    expect(body.title).toBe('Otro nombre');
    expect(body.startTime).toBe('22:00');
    expect('scopeBranchIds' in body).toBe(false);
    expect('country' in body).toBe(false);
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

describe('mostrar cuántos van y enlace externo', () => {
  it('el formulario vacío muestra el número y no tiene enlace', () => {
    const form = emptyWizardForm();
    expect(form.showGoingCount).toBe(true);
    expect(form.linkUrl).toBe('');
    expect(form.linkLabel).toBe('');
    expect(form.linkPremium).toBe(false);
  });

  it('el alta sin tocar nada manda showGoingCount true y enlace null', () => {
    const body = toCreateBody(filled());
    expect(body.showGoingCount).toBe(true);
    expect(body.linkUrl).toBeNull();
    expect(body.linkLabel).toBeNull();
    expect(body.linkPremium).toBe(false);
  });

  it('el alta con enlace manda el botón destacado tal como quedó el interruptor', () => {
    const link = { linkUrl: 'https://venti.com.ar/evento/1' };
    expect(toCreateBody(filled({ ...link, linkPremium: true })).linkPremium).toBe(true);
    expect(toCreateBody(filled({ ...link, linkPremium: false })).linkPremium).toBe(false);
  });

  it('sin enlace el destacado no viaja prendido, aunque el interruptor haya quedado así', () => {
    expect(toCreateBody(filled({ linkUrl: '  ', linkPremium: true })).linkPremium).toBe(false);
    expect(effectiveLinkPremium({ linkUrl: '', linkPremium: true })).toBe(false);
    expect(effectiveLinkPremium({ linkUrl: 'https://venti.com.ar/x', linkPremium: true })).toBe(
      true
    );
  });

  it('formFromDetail trae el botón destacado', () => {
    const on = formFromDetail(detail({ linkUrl: 'https://venti.com.ar/x', linkPremium: true }));
    expect(on.linkPremium).toBe(true);
    expect(formFromDetail(detail()).linkPremium).toBe(false);
  });

  it('toUpdateBody manda linkPremium solo si cambió', () => {
    const initial = formFromDetail(detail({ linkUrl: 'https://venti.com.ar/x' }));
    expect(toUpdateBody(initial, { ...initial, linkPremium: true })).toEqual({ linkPremium: true });
    expect(toUpdateBody(initial, { ...initial })).toEqual({});
    const dark = formFromDetail(detail({ linkUrl: 'https://venti.com.ar/x', linkPremium: true }));
    expect(toUpdateBody(dark, { ...dark, linkPremium: false })).toEqual({ linkPremium: false });
  });

  it('toUpdateBody: quitar el enlace de un botón destacado manda el enlace en null y apaga el destacado', () => {
    const dark = formFromDetail(detail({ linkUrl: 'https://venti.com.ar/x', linkPremium: true }));
    expect(toUpdateBody(dark, { ...dark, linkUrl: '', linkPremium: false })).toEqual({
      linkUrl: null,
      linkPremium: false,
    });
  });

  it('el formulario vacío no reemplaza "Quiero ir" por el botón del enlace', () => {
    expect(emptyWizardForm().linkReplacesGoing).toBe(false);
    expect(toCreateBody(filled()).linkReplacesGoing).toBe(false);
  });

  it('replacesGoingBlock: hace falta un enlace https válido y un texto; con reserva tampoco', () => {
    const ok = {
      linkUrl: 'https://venti.com.ar/x',
      linkLabel: 'Comprar entrada',
      mode: 'asisto' as const,
    };
    expect(replacesGoingBlock(ok)).toBeNull();
    expect(replacesGoingBlock({ ...ok, linkUrl: '' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, linkUrl: '  ' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, linkUrl: 'http://venti.com.ar/x' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, linkUrl: 'no es un enlace' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, linkLabel: '' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, linkLabel: '   ' })).toBe('link');
    expect(replacesGoingBlock({ ...ok, mode: 'reservable' })).toBe('reservable');
    // Sin enlace gana "falta el enlace": es lo primero que hay que cargar.
    expect(replacesGoingBlock({ ...ok, linkUrl: '', mode: 'reservable' })).toBe('link');
  });

  it('el alta manda la opción prendida solo si se puede usar', () => {
    const link = { linkUrl: 'https://venti.com.ar/evento/1', linkLabel: 'Comprar entrada' };
    expect(toCreateBody(filled({ ...link, linkReplacesGoing: true })).linkReplacesGoing).toBe(true);
    expect(toCreateBody(filled({ ...link, linkReplacesGoing: false })).linkReplacesGoing).toBe(
      false
    );
    // Sin enlace, sin texto o con reserva el valor queda en el form pero no viaja prendido.
    expect(
      toCreateBody(filled({ ...link, linkUrl: '', linkReplacesGoing: true })).linkReplacesGoing
    ).toBe(false);
    expect(
      toCreateBody(filled({ ...link, linkLabel: '', linkReplacesGoing: true })).linkReplacesGoing
    ).toBe(false);
    expect(
      effectiveLinkReplacesGoing({ ...link, mode: 'reservable', linkReplacesGoing: true })
    ).toBe(false);
    expect(effectiveLinkReplacesGoing({ ...link, mode: 'asisto', linkReplacesGoing: true })).toBe(
      true
    );
  });

  it('formFromDetail trae la opción de reemplazar «Quiero ir»', () => {
    const on = formFromDetail(
      detail({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas', linkReplacesGoing: true })
    );
    expect(on.linkReplacesGoing).toBe(true);
    expect(formFromDetail(detail()).linkReplacesGoing).toBe(false);
  });

  it('toUpdateBody manda linkReplacesGoing solo si cambió (efectivo)', () => {
    const initial = formFromDetail(
      detail({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' })
    );
    expect(toUpdateBody(initial, { ...initial, linkReplacesGoing: true })).toEqual({
      linkReplacesGoing: true,
    });
    expect(toUpdateBody(initial, { ...initial })).toEqual({});
    const on = formFromDetail(
      detail({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas', linkReplacesGoing: true })
    );
    expect(toUpdateBody(on, { ...on, linkReplacesGoing: false })).toEqual({
      linkReplacesGoing: false,
    });
    // Prendida en el form pero sin texto: lo guardado pasa a apagado.
    expect(toUpdateBody(on, { ...on, linkLabel: '' })).toEqual({
      linkLabel: null,
      linkReplacesGoing: false,
    });
    // Sin cambios en lo efectivo no se manda nada: prender la opción sin enlace no cambia lo guardado.
    const bare = formFromDetail(detail());
    expect(toUpdateBody(bare, { ...bare, linkReplacesGoing: true })).toEqual({});
  });

  it('una fila anterior al campo (borrador viejo) vuelve apagada', () => {
    expect(formFromDraft({ linkUrl: 'https://venti.com.ar/x' }).linkReplacesGoing).toBe(false);
    expect(formFromDraft({ linkReplacesGoing: true }).linkReplacesGoing).toBe(true);
    expect(formFromDraft({ linkReplacesGoing: 'si' }).linkReplacesGoing).toBe(false);
  });

  it('el alta sin cupo y con el interruptor apagado manda showGoingCount false', () => {
    const body = toCreateBody(filled({ showGoingCount: false }));
    expect(body.capacity).toBeNull();
    expect(body.showGoingCount).toBe(false);
  });

  it('con cupo manda true aunque el interruptor haya quedado apagado', () => {
    const body = toCreateBody(filled({ showGoingCount: false, hasCapacity: true, capacity: 20 }));
    expect(body.capacity).toBe(20);
    expect(body.showGoingCount).toBe(true);
  });

  it('un reservable manda true aunque el interruptor haya quedado apagado', () => {
    const body = toCreateBody(
      filled({ mode: 'reservable', scheduleId: 77, showGoingCount: false })
    );
    expect(body.showGoingCount).toBe(true);
  });

  it('el alta manda el enlace y el texto recortados', () => {
    const body = toCreateBody(
      filled({ linkUrl: '  https://venti.com.ar/evento/1 ', linkLabel: ' Entradas ' })
    );
    expect(body.linkUrl).toBe('https://venti.com.ar/evento/1');
    expect(body.linkLabel).toBe('Entradas');
  });

  it('formFromDetail trae el enlace, el texto y el interruptor', () => {
    const form = formFromDetail(
      detail({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas', showGoingCount: false })
    );
    expect(form.linkUrl).toBe('https://venti.com.ar/x');
    expect(form.linkLabel).toBe('Entradas');
    expect(form.showGoingCount).toBe(false);
    const empty = formFromDetail(detail());
    expect(empty.linkUrl).toBe('');
    expect(empty.linkLabel).toBe('');
  });

  it('toUpdateBody manda solo lo que cambió del enlace y del interruptor', () => {
    const initial = formFromDetail(detail());
    expect(toUpdateBody(initial, { ...initial, linkUrl: 'https://venti.com.ar/x' })).toEqual({
      linkUrl: 'https://venti.com.ar/x',
    });
    expect(toUpdateBody(initial, { ...initial, linkLabel: 'Entradas' })).toEqual({
      linkLabel: 'Entradas',
    });
    expect(toUpdateBody(initial, { ...initial, showGoingCount: false })).toEqual({
      showGoingCount: false,
    });
  });

  it('toUpdateBody: borrar el enlace manda null', () => {
    const initial = formFromDetail(detail({ linkUrl: 'https://venti.com.ar/x' }));
    expect(toUpdateBody(initial, { ...initial, linkUrl: '  ' })).toEqual({ linkUrl: null });
  });

  it('toUpdateBody: ponerle cupo a un encuentro con el número oculto manda cupo y true', () => {
    const initial = formFromDetail(detail({ showGoingCount: false }));
    expect(toUpdateBody(initial, { ...initial, hasCapacity: true, capacity: 15 })).toEqual({
      capacity: 15,
      showGoingCount: true,
    });
  });

  it('toUpdateBody: tocar el interruptor con cupo no manda nada', () => {
    const initial = formFromDetail(detail({ capacity: 10 }));
    expect(toUpdateBody(initial, { ...initial, showGoingCount: false })).toEqual({});
  });

  it('toUpdateBody: un reservable nunca manda el interruptor', () => {
    const initial = formFromDetail(
      detail({ mode: 'reservable', scheduleId: 77, scheduleDayOfWeek: 5, placeBranchId: null })
    );
    expect(toUpdateBody(initial, { ...initial, showGoingCount: false })).toEqual({});
  });

  it('isValidLinkUrl: vacío vale, https vale, y lo demás no', () => {
    expect(isValidLinkUrl('')).toBe(true);
    expect(isValidLinkUrl('   ')).toBe(true);
    expect(isValidLinkUrl('https://venti.com.ar/evento/1')).toBe(true);
    expect(isValidLinkUrl('http://venti.com.ar')).toBe(false);
    expect(isValidLinkUrl('venti.com.ar')).toBe(false);
    expect(isValidLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isValidLinkUrl('https://')).toBe(false);
    expect(isValidLinkUrl('https://' + 'a'.repeat(493))).toBe(false);
    expect(isValidLinkUrl('https://' + 'a'.repeat(492))).toBe(true);
  });

  it('el paso 1 marca el enlace que no es https y el texto de más de 40 letras', () => {
    expect(stepErrors(filled({ linkUrl: 'http://venti.com.ar' }), 1)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.linkUrl,
    ]);
    expect(stepErrors(filled({ linkLabel: 'a'.repeat(41) }), 1)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.linkLabel,
    ]);
    expect(
      stepErrors(filled({ linkUrl: 'https://venti.com.ar', linkLabel: 'a'.repeat(40) }), 1)
    ).toEqual([]);
    expect(missingForPublish(filled({ linkUrl: 'ftp://x.com' }))).toContain(
      ENCUENTROS_ADMIN_COPY.errors.linkUrl
    );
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
    expect(text).toContain('Para alumnos activos de Argentina.');
    expect(text).not.toContain('activos de Mario Bravo');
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

  it('previewInputs: el botón del enlace de la tarjeta solo con un enlace https válido (2026-12-03)', () => {
    expect(previewInputs(filled(), CTX).linkLabel).toBeNull();
    expect(
      previewInputs(filled({ linkUrl: 'https://venti.com.ar/x', linkLabel: 'Entradas' }), CTX)
        .linkLabel
    ).toBe('Entradas');
    // Sin texto: el mismo texto por defecto que usa la app.
    expect(previewInputs(filled({ linkUrl: ' https://venti.com.ar/x ' }), CTX).linkLabel).toBe(
      'Comprar entradas'
    );
    // Texto escrito pero sin enlace, o con un enlace que no es https: la app no dibuja el botón.
    expect(previewLinkLabel({ linkUrl: '', linkLabel: 'Entradas' })).toBeNull();
    expect(
      previewLinkLabel({ linkUrl: 'http://venti.com.ar/x', linkLabel: 'Entradas' })
    ).toBeNull();
    expect(previewLinkLabel({ linkUrl: 'no es un enlace', linkLabel: '' })).toBeNull();
  });

  it('previewInputs: el botón del enlace va destacado solo con enlace y el interruptor prendido', () => {
    const link = { linkUrl: 'https://venti.com.ar/x' };
    expect(previewInputs(filled({ ...link, linkPremium: true }), CTX).linkPremium).toBe(true);
    expect(previewInputs(filled(link), CTX).linkPremium).toBe(false);
    expect(previewInputs(filled({ linkPremium: true }), CTX).linkPremium).toBe(false);
  });

  it('previewInputs: el botón del enlace ocupa el lugar de "Quiero ir" solo con la opción, enlace, texto y Asisto', () => {
    const link = { linkUrl: 'https://venti.com.ar/x', linkLabel: 'Comprar entrada' };
    expect(previewInputs(filled({ ...link, linkReplacesGoing: true }), CTX).linkReplacesGoing).toBe(
      true
    );
    expect(previewInputs(filled(link), CTX).linkReplacesGoing).toBe(false);
    expect(
      previewInputs(filled({ linkLabel: 'Comprar entrada', linkReplacesGoing: true }), CTX)
        .linkReplacesGoing
    ).toBe(false);
    expect(
      previewInputs(filled({ linkUrl: link.linkUrl, linkReplacesGoing: true }), CTX)
        .linkReplacesGoing
    ).toBe(false);
  });

  it('previewInputs: el número de la ficha del botón solo en Asisto con Aura mayor a 0 (220.1 y sketch 047)', () => {
    expect(previewInputs(filled({ mode: 'asisto', auraAmount: 3 }), CTX).auraBackdrop).toBe(3);
    expect(previewInputs(filled({ mode: 'asisto', auraAmount: 0 }), CTX).auraBackdrop).toBeNull();
    expect(
      previewInputs(filled({ mode: 'reservable', scheduleId: 77, auraAmount: 3 }), CTX).auraBackdrop
    ).toBeNull();
  });

  it('previewInputs: sin fechas la fecha es null', () => {
    const p = previewInputs(filled({ dates: [] }), CTX);
    expect(p.date).toBeNull();
    expect(p.datesCount).toBe(0);
  });
});

// Sketch 047 (3.7): la vista previa del admin muestra el reposo nuevo del botón de la app. No hay
// @vue/test-utils: se lee el .vue como texto (mismo método que los tests de fuente de la app).
describe('EncuentroCardPreview: el botón con la ficha de Aura (lectura del .vue)', () => {
  const source = readFileSync(
    fileURLToPath(new URL('../../components/comunidad/EncuentroCardPreview.vue', import.meta.url)),
    'utf8'
  );
  const styleAt = source.indexOf('<style');
  const template = source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '');
  const style = source.slice(styleAt);

  it('ya no hay "+N" de fondo ni degradé dorado en el pie', () => {
    for (const gone of ['enc-card__aura', 'enc-card__foot--aura', 'aura-num']) {
      expect(template, gone).not.toContain(gone);
      expect(style, gone).not.toContain(gone);
    }
    expect(style).not.toContain('linear-gradient(90deg');
  });

  it('el botón lleva la palabra y, con Aura, la ficha con el número (prop auraBackdrop)', () => {
    expect(source).toContain("'enc-card__cta--aura': props.auraBackdrop !== null");
    expect(template).toContain('v-if="auraBackdrop !== null" class="enc-card__tok"');
    expect(template).toContain('+{{ auraBackdrop }}');
    expect(template).toContain('COPY.preview.attend');
    // Sigue siendo un dibujo: fuera del árbol de accesibilidad.
    expect(template).toMatch(/class="enc-card__cta"[^>]*aria-hidden="true"/);
  });

  // 2026-12-04: con la opción "Reemplazar «Quiero ir» por este botón" la tarjeta dibujada muestra el botón del
  // enlace, claro u oscuro, en el lugar de "Quiero ir" y con la MISMA ficha de Aura.
  it('con la opción, el botón dibujado dice el texto del enlace, con ícono y la misma ficha; claro u oscuro según el destacado', () => {
    expect(template).toContain(
      'replacesGoing ? linkLabel : goingLabel?.trim() || COPY.preview.attend'
    );
    expect(template).toContain('v-if="replacesGoing" name="open_in_new"');
    expect(source).toContain(
      'const replacesGoing = computed(() => props.linkReplacesGoing && props.linkLabel !== null)'
    );
    expect(source).toContain(
      "'enc-card__cta--link-light': replacesGoing.value && !props.linkPremium"
    );
    expect(source).toContain(
      "'enc-card__cta--link-premium': replacesGoing.value && props.linkPremium"
    );
    // La ficha es una sola y sigue saliendo de auraBackdrop: no hay otra para el enlace.
    expect(template.match(/class="enc-card__tok"/g)).toHaveLength(1);
    expect(style).toMatch(/&__cta--link-light \{[^}]*background: #fff/);
    expect(style).toMatch(/&__cta--link-premium \{[^}]*#2c2318/);
  });

  it('el botón dice "Quiero ir" (la palabra de la app) y los textos que lo nombran también; los que nombran a las personas dicen «en lista», sin "Asisto" ni "Yo también"', () => {
    const copy = ENCUENTROS_ADMIN_COPY;
    expect(copy.preview.attend).toBe('Quiero ir');
    expect(copy.signup.asistoTitle).toBe('Con "Quiero ir"');
    expect(copy.signup.auraHelpOn).toContain('"Quiero ir"');
    expect(copy.signup.sundayNote).toContain('"Quiero ir"');
    expect(copy.signup.showGoingCountHelp).toBe(
      'Si lo apagás, los alumnos ven las caras y «en lista», sin el número.'
    );
    expect(copy.preview.linkNote).toBe(
      'Cuando el alumno se anota, en el lugar de "Quiero ir" aparece este botón:'
    );
    expect(copy.fields.linkToggleHelp).toContain('el botón "Quiero ir"');
    expect(copy.panel.cancelNotice).toBe('Al cancelar se avisa a quienes están en lista.');
    expect(copy.autoNotices.reminder).toBe('El día anterior, a quienes están en lista');
    expect(copy.cancelConfirmMessage(1, false)).toBe('Se avisa a quien está en lista.');
    expect(copy.cancelConfirmMessage(3, false)).toBe('Se avisa a los 3 que están en lista.');
    // Ningún texto que ve el staff nombra el botón con las palabras viejas.
    const all = JSON.stringify(copy);
    expect(all).not.toContain('"Asisto"');
    expect(all).not.toContain('Asisto');
    expect(all).not.toContain('Yo también');
    // Ningún texto del botón o de las personas quedó con la palabra vieja.
    expect(all).not.toMatch(/\bVoy\b/);
    expect(all).not.toContain('irán');
    expect(all).not.toContain('pusieron');
  });

  it('la ficha usa el material del contador de Aura: marfil, filete dorado, 34 px y número de 19 px', () => {
    expect(style).toContain('linear-gradient(180deg, $aura-ivory, $gold-tint)');
    expect(style).toContain('inset 0 0 0 1.5px $fillet');
    expect(style).toContain('min-height: 34px');
    expect(style).toContain('font-size: 19px');
  });

  it('es el reposo: sin animaciones ni transiciones', () => {
    expect(style).not.toMatch(/\banimation\b/);
    expect(style).not.toMatch(/\btransition\b/);
    expect(style).not.toContain('@keyframes');
  });
});

describe('botón con enlace (UAT 2026-12-02, H12)', () => {
  it('linkButtonLabel: el texto escrito o "Comprar entradas" si está vacío', () => {
    expect(linkButtonLabel({ linkLabel: 'Sacá tu entrada' })).toBe('Sacá tu entrada');
    expect(linkButtonLabel({ linkLabel: '' })).toBe('Comprar entradas');
    expect(linkButtonLabel({ linkLabel: '   ' })).toBe('Comprar entradas');
  });

  it('hasLinkButton: prendido si ya hay enlace o texto cargados', () => {
    expect(hasLinkButton({ linkUrl: '', linkLabel: '' })).toBe(false);
    expect(hasLinkButton({ linkUrl: ' ', linkLabel: '' })).toBe(false);
    expect(hasLinkButton({ linkUrl: 'https://venti.com.ar/x', linkLabel: '' })).toBe(true);
    expect(hasLinkButton({ linkUrl: '', linkLabel: 'Entradas' })).toBe(true);
  });
});

// 2026-12-04: la opción "Reemplazar «Quiero ir» por este botón" del paso "Qué". No hay @vue/test-utils: se lee
// el .vue como texto, igual que arriba.
describe('WizardStepQue: reemplazar «Quiero ir» por el botón del enlace (lectura del .vue)', () => {
  const source = readFileSync(
    fileURLToPath(new URL('../../components/comunidad/wizard/WizardStepQue.vue', import.meta.url)),
    'utf8'
  );
  const template = source
    .slice(0, source.indexOf('<script'))
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ');
  const script = source.slice(source.indexOf('<script'), source.indexOf('<style'));

  it('el interruptor sale de effectiveLinkReplacesGoing, está dentro del bloque del enlace y se deshabilita sin enlace o texto', () => {
    const inside = template.slice(template.indexOf('<template v-if="linkOn">'));
    expect(inside).toContain(':model-value="effectiveLinkReplacesGoing(form)"');
    expect(inside).toContain(':label="COPY.fields.linkReplacesToggle"');
    expect(inside).toContain(':disable="replacesBlock !== null"');
    expect(inside).toContain("emit('patch', { linkReplacesGoing: v === true })");
    expect(script).toContain('replacesGoingBlock(props.form)');
  });

  it('va junto a "Botón destacado", con su ayuda y la nota de lo que falta', () => {
    const premium = template.indexOf('COPY.fields.linkPremiumHelp');
    const replaces = template.indexOf('COPY.fields.linkReplacesToggle');
    const preview = template.indexOf('COPY.fields.linkPreviewLabel');
    expect(premium).toBeGreaterThan(0);
    expect(replaces).toBeGreaterThan(premium);
    expect(preview).toBeGreaterThan(replaces);
    expect(template).toContain('COPY.fields.linkReplacesHelp');
    expect(template).toContain('COPY.fields.linkReplacesNeedsLink');
    expect(template).toContain('COPY.fields.linkReplacesReservable');
  });

  it('los textos son los pedidos por Franco', () => {
    const f = ENCUENTROS_ADMIN_COPY.fields;
    expect(f.linkReplacesToggle).toBe('Reemplazar «Quiero ir» por este botón');
    expect(f.linkReplacesHelp).toBe(
      'El alumno lo toca para abrir el enlace y queda anotado: suma el Aura como con «Quiero ir».'
    );
    expect(f.linkReplacesNeedsLink).toContain('Cargá el enlace y el texto del botón para usarla');
  });

  it('apagar el botón con enlace también apaga la opción', () => {
    const off = script.slice(script.indexOf('function onLinkToggle'));
    expect(off.slice(0, off.indexOf('\n}'))).toContain('linkReplacesGoing: false');
  });
});

// 2026-12-07: el texto del botón de anotarse ("Quiero ir" por defecto) se edita por encuentro, en el paso
// "Cómo se anotan". Mismo recorrido que el texto del botón del enlace.
describe('texto del botón de anotarse (goingLabel)', () => {
  it('el formulario vacío lo deja vacío (el botón dice "Quiero ir") y el alta manda null', () => {
    expect(emptyWizardForm().goingLabel).toBe('');
    expect(toCreateBody(filled()).goingLabel).toBeNull();
  });

  it('el alta manda el texto recortado; vacío o con espacios, null', () => {
    expect(toCreateBody(filled({ goingLabel: '  Sumame a la lista ' })).goingLabel).toBe(
      'Sumame a la lista'
    );
    expect(toCreateBody(filled({ goingLabel: '   ' })).goingLabel).toBeNull();
    expect(toCreateBody(filled({ goingLabel: '' })).goingLabel).toBeNull();
  });

  it('con reserva el botón es "Reservar": el texto no viaja ni se dibuja', () => {
    const reservable = filled({ mode: 'reservable', scheduleId: 77, goingLabel: 'Anotame' });
    expect(effectiveGoingLabel(reservable)).toBeNull();
    expect(toCreateBody(reservable, CTX).goingLabel).toBeNull();
    expect(previewInputs(reservable, CTX).goingLabel).toBeNull();
  });

  it('formFromDetail trae el texto de la fecha (null: vacío)', () => {
    expect(formFromDetail(detail({ goingLabel: 'Sumame a la lista' })).goingLabel).toBe(
      'Sumame a la lista'
    );
    expect(formFromDetail(detail()).goingLabel).toBe('');
  });

  it('formFromDraft lo recupera y un borrador viejo (sin el campo) o con un tipo equivocado lo deja vacío', () => {
    expect(formFromDraft({ goingLabel: 'Anotame' }).goingLabel).toBe('Anotame');
    expect(formFromDraft({}).goingLabel).toBe('');
    expect(formFromDraft({ goingLabel: 7 }).goingLabel).toBe('');
  });

  it('toUpdateBody manda goingLabel solo si cambió, y vacío lo vuelve null', () => {
    const initial = formFromDetail(detail());
    expect(toUpdateBody(initial, { ...initial })).toEqual({});
    expect(toUpdateBody(initial, { ...initial, goingLabel: 'Anotame' })).toEqual({
      goingLabel: 'Anotame',
    });
    // Solo espacios es lo mismo que nada: no hay cambio.
    expect(toUpdateBody(initial, { ...initial, goingLabel: '   ' })).toEqual({});
    const own = formFromDetail(detail({ goingLabel: 'Anotame' }));
    expect(toUpdateBody(own, { ...own })).toEqual({});
    expect(toUpdateBody(own, { ...own, goingLabel: '' })).toEqual({ goingLabel: null });
    expect(toUpdateBody(own, { ...own, goingLabel: ' Anotame ' })).toEqual({});
  });

  it('el paso 2 avisa si el texto pasa de 40 letras (con 40 está bien) y no bloquea con reserva', () => {
    expect(stepErrors(filled({ goingLabel: 'a'.repeat(40) }), 2, CTX)).toEqual([]);
    expect(stepErrors(filled({ goingLabel: 'a'.repeat(41) }), 2, CTX)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.goingLabel,
    ]);
    expect(
      stepErrors(filled({ mode: 'reservable', scheduleId: 77, goingLabel: 'a'.repeat(41) }), 2, CTX)
    ).toEqual([]);
  });

  it('previewInputs lleva el texto recortado o null', () => {
    expect(previewInputs(filled({ goingLabel: ' Sumame a la lista ' }), CTX).goingLabel).toBe(
      'Sumame a la lista'
    );
    expect(previewInputs(filled(), CTX).goingLabel).toBeNull();
    expect(previewInputs(filled({ goingLabel: '  ' }), CTX).goingLabel).toBeNull();
  });

  it('el campo del paso "Cómo se anotan" va en Asisto, con el mismo tope que el texto del enlace (lectura del .vue)', () => {
    const source = readFileSync(
      fileURLToPath(
        new URL('../../components/comunidad/wizard/WizardStepComo.vue', import.meta.url)
      ),
      'utf8'
    );
    const template = source
      .slice(0, source.indexOf('<script'))
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s+/g, ' ');
    // El campo está después de abrir el bloque Asisto y antes del selector de horario (Reservable).
    const asisto = template.slice(
      template.indexOf(`v-if="form.mode === 'asisto'"`),
      template.indexOf('COPY.signup.schedule')
    );
    expect(asisto).toContain(':model-value="form.goingLabel"');
    expect(asisto).toContain(':label="COPY.signup.goingLabel"');
    expect(asisto).toContain(':placeholder="COPY.signup.goingLabelPlaceholder"');
    expect(asisto).toContain(':hint="COPY.signup.goingLabelHelp"');
    expect(asisto).toContain(':maxlength="LINK_LABEL_MAX"');
    expect(asisto).toContain("emit('patch', { goingLabel: String(v ?? '') })");
    const copy = ENCUENTROS_ADMIN_COPY.signup;
    expect(copy.goingLabel).toBe('Texto del botón');
    expect(copy.goingLabelPlaceholder).toBe('Quiero ir');
    expect(copy.goingLabelHelp).toBe('Si lo dejás vacío dice «Quiero ir».');
  });

  it('la vista previa dibuja el texto propio o, vacío, "Quiero ir"; con el enlace en su lugar, el del enlace (lectura del .vue)', () => {
    const source = readFileSync(
      fileURLToPath(
        new URL('../../components/comunidad/EncuentroCardPreview.vue', import.meta.url)
      ),
      'utf8'
    );
    expect(source).toContain('goingLabel?: string | null;');
    expect(source).toContain('goingLabel: null,');
    expect(source).toContain(
      'replacesGoing ? linkLabel : goingLabel?.trim() || COPY.preview.attend'
    );
  });
});

// Avisos de cambio, cancelación y "conseguiste lugar" (mig 0380): el paso 7 los muestra como tarjetas.
describe('WizardStepAvisos: tarjetas de los seis avisos (lectura del .vue)', () => {
  const source = readFileSync(
    fileURLToPath(
      new URL('../../components/comunidad/wizard/WizardStepAvisos.vue', import.meta.url)
    ),
    'utf8'
  );
  const wizard = readFileSync(
    fileURLToPath(new URL('../../components/comunidad/EncuentroWizard.vue', import.meta.url)),
    'utf8'
  );

  it('la lista de "avisos que no se editan" solo queda para un reservable', () => {
    const script = source.slice(source.indexOf('<script'));
    const fixed = script.slice(script.indexOf('const fixedNotices'));
    expect(fixed.slice(0, fixed.indexOf('function titleLength'))).toContain(
      "props.form.mode === 'reservable'"
    );
    expect(script).not.toContain("notice.key === 'gotSpot'");
  });

  it('las tarjetas reciben el formulario como se abrió, para decir qué cambió', () => {
    expect(source).toContain('initial: props.noticeContext.initial ?? null,');
    expect(wizard).toContain(
      'initial: isEdit.value && props.detail ? formFromDetail(props.detail) : null,'
    );
  });
});

describe('textos de las tarjetas de cambio, cancelación y "conseguiste lugar"', () => {
  const avisos = ENCUENTROS_ADMIN_COPY.avisos;

  it('cada una dice cuándo sale y a quién le llega', () => {
    expect(avisos.change.label).toBe('Si cambia la fecha, la hora o el lugar');
    expect(avisos.change.when).toBe('Al guardar el cambio');
    expect(avisos.change.audience).toBe('Quienes están en lista y en lista de espera');
    expect(avisos.cancelled.label).toBe('Si se cancela una fecha');
    expect(avisos.cancelled.when).toBe('Al cancelarla');
    expect(avisos.cancelled.audience).toBe('Quienes están en lista y en lista de espera');
    expect(avisos.promoted.label).toBe('Cuando alguien consigue lugar');
    expect(avisos.promoted.when).toBe('Cuando se libera un lugar');
    expect(avisos.promoted.audience).toBe('El primero de la lista de espera');
  });

  it('el cambio aclara que el automático dice qué cambió y el propio sale siempre igual', () => {
    expect(avisos.changeAutoNote).toBe(
      'El texto automático dice qué cambió: "Cambió el lugar", "Cambió la hora", "Cambió la fecha" o "Cambiaron los datos". Un texto propio sale siempre igual.'
    );
  });

  it('todos los avisos con tarjeta tienen un nombre corto para el error de largo', () => {
    for (const key of Object.keys(AVISO_FIELDS) as Array<keyof typeof AVISO_FIELDS>) {
      expect(avisos[key].short, key).toBeTruthy();
    }
  });
});
