// Hotfix de textos de avisos y borradores: cuerpos del alta y del PATCH, validación del paso 7 y carga
// de un borrador (`formFromDraft`).
import { describe, it, expect } from 'vitest';
import { ENCUENTROS_ADMIN_COPY } from 'src/constants/encuentros-copy';
import type { AdminEncuentroDetail } from 'src/types/encuentros';
import {
  AVISO_FIELDS,
  DRAFT_FORM_VERSION,
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
  activeAvisos,
  emptyWizardForm,
  formFromDetail,
  formFromDraft,
  missingForPublish,
  pushLength,
  pushTextOrNull,
  stepErrors,
  toCreateBody,
  toDraftForm,
  toUpdateBody,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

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

describe('límites de los textos propios', () => {
  it('son los mismos que los de la API', () => {
    expect(PUSH_TITLE_MAX).toBe(65);
    expect(PUSH_BODY_MAX).toBe(180);
  });

  it('pushLength recorta y cuenta por letra (un emoji cuenta 1)', () => {
    expect(pushLength('  hola  ')).toBe(4);
    expect(pushLength('🎉🎉')).toBe(2);
  });

  it('pushTextOrNull: vacío y null vuelven a "texto automático"', () => {
    expect(pushTextOrNull(null)).toBeNull();
    expect(pushTextOrNull('   ')).toBeNull();
    expect(pushTextOrNull('  Hola ')).toBe('Hola');
  });
});

describe('activeAvisos', () => {
  it('alta "Asisto" sin cupo que avisa: publicación, último llamado, recordatorio, cambio y cancelación', () => {
    expect(activeAvisos(filled(), false)).toEqual([
      'publish',
      'lastCall',
      'reminder',
      'change',
      'cancelled',
    ]);
  });
  it('con cupo suma "conseguiste lugar" al final (sin cupo no hay lista de espera)', () => {
    expect(activeAvisos(filled({ hasCapacity: true, capacity: 30 }), false)).toEqual([
      'publish',
      'lastCall',
      'reminder',
      'change',
      'cancelled',
      'promoted',
    ]);
  });
  it('sin avisar al publicar no hay publicación', () => {
    expect(activeAvisos(filled({ notifyOnPublish: false }), false)).toEqual([
      'lastCall',
      'reminder',
      'change',
      'cancelled',
    ]);
  });
  it('en edición nunca hay publicación y los otros salen igual (con cupo, también "conseguiste lugar")', () => {
    expect(activeAvisos(filled(), true)).toEqual(['lastCall', 'reminder', 'change', 'cancelled']);
    expect(activeAvisos(filled({ hasCapacity: true, capacity: 5 }), true)).toEqual([
      'lastCall',
      'reminder',
      'change',
      'cancelled',
      'promoted',
    ]);
  });
  it('un reservable solo tiene publicación, aunque tenga cupo marcado', () => {
    expect(activeAvisos(filled({ mode: 'reservable' }), false)).toEqual(['publish']);
    expect(activeAvisos(filled({ mode: 'reservable', hasCapacity: true }), false)).toEqual([
      'publish',
    ]);
    expect(activeAvisos(filled({ mode: 'reservable' }), true)).toEqual([]);
  });
  it('AVISO_FIELDS apunta a las columnas de la API', () => {
    expect(AVISO_FIELDS.publish).toEqual({ title: 'publishPushTitle', body: 'publishPushBody' });
    expect(AVISO_FIELDS.lastCall).toEqual({ title: 'lastCallPushTitle', body: 'lastCallPushBody' });
    expect(AVISO_FIELDS.reminder).toEqual({ title: 'reminderPushTitle', body: 'reminderPushBody' });
    expect(AVISO_FIELDS.change).toEqual({ title: 'changePushTitle', body: 'changePushBody' });
    expect(AVISO_FIELDS.cancelled).toEqual({ title: 'cancelPushTitle', body: 'cancelPushBody' });
    expect(AVISO_FIELDS.promoted).toEqual({
      title: 'promotedPushTitle',
      body: 'promotedPushBody',
    });
  });
});

describe('toCreateBody con textos propios', () => {
  it('sin nada escrito no manda ningún texto de aviso', () => {
    const body = toCreateBody(filled());
    for (const key of Object.keys(body)) {
      expect(key.endsWith('PushTitle') || key.endsWith('PushBody')).toBe(false);
    }
  });

  it('manda los seis recortados en un "Asisto" que avisa', () => {
    const body = toCreateBody(
      filled({
        publishPushTitle: '  Nos vemos ',
        publishPushBody: 'Texto 1',
        lastCallPushTitle: 'Último',
        lastCallPushBody: 'Texto 2',
        reminderPushTitle: 'Mañana',
        reminderPushBody: 'Texto 3',
      })
    );
    expect(body).toMatchObject({
      publishPushTitle: 'Nos vemos',
      publishPushBody: 'Texto 1',
      lastCallPushTitle: 'Último',
      lastCallPushBody: 'Texto 2',
      reminderPushTitle: 'Mañana',
      reminderPushBody: 'Texto 3',
    });
  });

  it('un campo abierto pero vacío no se manda (queda el automático)', () => {
    const body = toCreateBody(filled({ publishPushTitle: '   ', publishPushBody: 'Solo texto' }));
    expect(body).not.toHaveProperty('publishPushTitle');
    expect(body.publishPushBody).toBe('Solo texto');
  });

  it('sin "Avisar al publicar" no manda los de publicación aunque estén escritos', () => {
    const body = toCreateBody(
      filled({ notifyOnPublish: false, publishPushTitle: 'X', lastCallPushTitle: 'Y' })
    );
    expect(body).not.toHaveProperty('publishPushTitle');
    expect(body.lastCallPushTitle).toBe('Y');
  });

  it('un reservable no manda los de último llamado ni recordatorio', () => {
    const body = toCreateBody(
      filled({
        mode: 'reservable',
        scheduleId: 7,
        publishPushTitle: 'P',
        lastCallPushTitle: 'L',
        lastCallPushBody: 'L',
        reminderPushTitle: 'R',
        reminderPushBody: 'R',
      })
    );
    expect(body.publishPushTitle).toBe('P');
    expect(body).not.toHaveProperty('lastCallPushTitle');
    expect(body).not.toHaveProperty('lastCallPushBody');
    expect(body).not.toHaveProperty('reminderPushTitle');
    expect(body).not.toHaveProperty('reminderPushBody');
  });

  it('manda los textos de cambio, cancelación y "conseguiste lugar" recortados (este último solo con cupo)', () => {
    const texts = {
      changePushTitle: '  Cambió algo ',
      changePushBody: 'Mirá qué',
      cancelPushTitle: 'Se cae',
      cancelPushBody: 'Otra vez será',
      promotedPushTitle: '¡Entraste!',
      promotedPushBody: 'Te guardamos el lugar',
    };
    const withCapacity = toCreateBody(filled({ hasCapacity: true, capacity: 20, ...texts }));
    expect(withCapacity).toMatchObject({ ...texts, changePushTitle: 'Cambió algo' });

    const noCapacity = toCreateBody(filled(texts));
    expect(noCapacity).toMatchObject({
      changePushTitle: 'Cambió algo',
      cancelPushTitle: 'Se cae',
    });
    expect(noCapacity).not.toHaveProperty('promotedPushTitle');
    expect(noCapacity).not.toHaveProperty('promotedPushBody');
  });

  it('un reservable no manda ninguno de cambio, cancelación ni "conseguiste lugar"', () => {
    const body = toCreateBody(
      filled({
        mode: 'reservable',
        scheduleId: 7,
        changePushTitle: 'C',
        changePushBody: 'C',
        cancelPushTitle: 'X',
        cancelPushBody: 'X',
        promotedPushTitle: 'P',
        promotedPushBody: 'P',
      })
    );
    for (const key of Object.keys(body)) {
      expect(['changePush', 'cancelPush', 'promotedPush'].some((p) => key.startsWith(p))).toBe(
        false
      );
    }
  });

  it('un campo abierto pero vacío de cambio queda en el automático (no se manda)', () => {
    const body = toCreateBody(filled({ changePushTitle: '  ', changePushBody: 'Solo texto' }));
    expect(body).not.toHaveProperty('changePushTitle');
    expect(body.changePushBody).toBe('Solo texto');
  });

  it('no manda draftId (lo agrega el contenedor si viene de un borrador)', () => {
    expect(toCreateBody(filled())).not.toHaveProperty('draftId');
  });
});

describe('toUpdateBody con textos propios', () => {
  it('sin cambios no manda nada', () => {
    const initial = formFromDetail(detail({ lastCallPushTitle: 'Último' }));
    expect(toUpdateBody(initial, { ...initial })).toEqual({});
  });

  it('manda solo el campo que cambió, de los cuatro permitidos', () => {
    const initial = formFromDetail(detail());
    expect(toUpdateBody(initial, { ...initial, lastCallPushTitle: ' Quedan lugares ' })).toEqual({
      lastCallPushTitle: 'Quedan lugares',
    });
    expect(toUpdateBody(initial, { ...initial, reminderPushBody: 'Llegá temprano' })).toEqual({
      reminderPushBody: 'Llegá temprano',
    });
  });

  it('manda los de cambio, cancelación y "conseguiste lugar" cuando cambian', () => {
    const initial = formFromDetail(detail({ capacity: 10 }));
    expect(
      toUpdateBody(initial, {
        ...initial,
        changePushTitle: ' Ojo ',
        cancelPushBody: 'Se cae',
        promotedPushTitle: '¡Entraste!',
      })
    ).toEqual({
      changePushTitle: 'Ojo',
      cancelPushBody: 'Se cae',
      promotedPushTitle: '¡Entraste!',
    });
  });

  it('el de "conseguiste lugar" no se manda si ya no hay cupo (su tarjeta no se muestra)', () => {
    const initial = formFromDetail(detail({ capacity: 10 }));
    expect(
      toUpdateBody(initial, {
        ...initial,
        hasCapacity: false,
        capacity: null,
        promotedPushTitle: 'X',
      })
    ).toEqual({ capacity: null });
  });

  it('volver al automático un texto de cambio manda null', () => {
    const initial = formFromDetail(detail({ changePushTitle: 'Ojo', changePushBody: 'Mirá' }));
    expect(
      toUpdateBody(initial, { ...initial, changePushTitle: null, changePushBody: '  ' })
    ).toEqual({ changePushTitle: null, changePushBody: null });
  });

  it('un reservable no manda los de cambio, cancelación ni "conseguiste lugar"', () => {
    const initial = formFromDetail(
      detail({ mode: 'reservable', scheduleId: 3, scheduleDayOfWeek: 5 })
    );
    expect(
      toUpdateBody(initial, {
        ...initial,
        changePushTitle: 'C',
        cancelPushTitle: 'X',
        promotedPushTitle: 'P',
      })
    ).toEqual({});
  });

  it('volver al automático manda null', () => {
    const initial = formFromDetail(
      detail({ reminderPushTitle: 'Mañana', reminderPushBody: 'Hola' })
    );
    expect(
      toUpdateBody(initial, { ...initial, reminderPushTitle: null, reminderPushBody: '  ' })
    ).toEqual({ reminderPushTitle: null, reminderPushBody: null });
  });

  it('nunca manda los de publicación (la API los rechaza con 400)', () => {
    const initial = formFromDetail(detail());
    const body = toUpdateBody(initial, {
      ...initial,
      publishPushTitle: 'X',
      publishPushBody: 'Y',
    });
    expect(body).toEqual({});
  });

  it('un reservable no manda ninguno (la API da 400 con un valor que no sea null)', () => {
    const initial = formFromDetail(
      detail({ mode: 'reservable', scheduleId: 3, scheduleDayOfWeek: 5 })
    );
    expect(
      toUpdateBody(initial, {
        ...initial,
        lastCallPushTitle: 'L',
        reminderPushBody: 'R',
      })
    ).toEqual({});
  });
});

describe('formFromDetail', () => {
  it('carga los seis textos del grupo', () => {
    const form = formFromDetail(
      detail({
        publishPushTitle: 'A',
        publishPushBody: 'B',
        lastCallPushTitle: 'C',
        lastCallPushBody: 'D',
        reminderPushTitle: 'E',
        reminderPushBody: 'F',
      })
    );
    expect([
      form.publishPushTitle,
      form.publishPushBody,
      form.lastCallPushTitle,
      form.lastCallPushBody,
      form.reminderPushTitle,
      form.reminderPushBody,
    ]).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('carga los seis textos nuevos del grupo (cambio, cancelación, conseguiste lugar)', () => {
    const form = formFromDetail(
      detail({
        changePushTitle: 'A',
        changePushBody: 'B',
        cancelPushTitle: 'C',
        cancelPushBody: 'D',
        promotedPushTitle: 'E',
        promotedPushBody: 'F',
      })
    );
    expect([
      form.changePushTitle,
      form.changePushBody,
      form.cancelPushTitle,
      form.cancelPushBody,
      form.promotedPushTitle,
      form.promotedPushBody,
    ]).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('una API vieja sin los campos deja null', () => {
    const old = detail() as Partial<AdminEncuentroDetail>;
    delete old.lastCallPushTitle;
    delete old.changePushTitle;
    delete old.promotedPushBody;
    const form = formFromDetail(old as AdminEncuentroDetail);
    expect(form.lastCallPushTitle).toBeNull();
    expect(form.changePushTitle).toBeNull();
    expect(form.promotedPushBody).toBeNull();
  });
});

describe('paso 7: errores de los textos propios', () => {
  const long = (n: number) => 'a'.repeat(n);

  it('sin texto propio no hay errores, aunque el título automático pase de 65', () => {
    const form = filled({ title: long(80) });
    expect(stepErrors(form, 7)).toEqual([]);
    expect(missingForPublish(form)).toEqual([]);
  });

  it('un título propio de 65 está bien y de 66 bloquea', () => {
    expect(stepErrors(filled({ publishPushTitle: long(65) }), 7)).toEqual([]);
    expect(stepErrors(filled({ publishPushTitle: long(66) }), 7)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.pushTitle('Al publicar', 65),
    ]);
  });

  it('un texto propio de 180 está bien y de 181 bloquea', () => {
    expect(stepErrors(filled({ lastCallPushBody: long(180) }), 7)).toEqual([]);
    expect(stepErrors(filled({ lastCallPushBody: long(181) }), 7)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.pushBody('Último llamado', 180),
    ]);
  });

  it('el largo se cuenta recortado', () => {
    expect(stepErrors(filled({ publishPushTitle: `  ${long(65)}  ` }), 7)).toEqual([]);
  });

  it('el mensaje dice cuántas letras', () => {
    expect(ENCUENTROS_ADMIN_COPY.errors.pushTitle('Al publicar', 65)).toContain(
      'el título puede tener hasta 65 letras'
    );
  });

  it('bloquea publicar y guardar cambios (entra en "Falta para publicar")', () => {
    expect(missingForPublish(filled({ reminderPushTitle: long(70) }))).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.pushTitle('Recordatorio', 65),
    ]);
    expect(
      missingForPublish(filled({ reminderPushTitle: long(70) }), { editing: true })
    ).toHaveLength(1);
  });

  it('un aviso que no sale no bloquea: publicación apagada, edición, reservable', () => {
    expect(stepErrors(filled({ notifyOnPublish: false, publishPushTitle: long(99) }), 7)).toEqual(
      []
    );
    expect(stepErrors(filled({ publishPushTitle: long(99) }), 7, { editing: true })).toEqual([]);
    expect(stepErrors(filled({ mode: 'reservable', lastCallPushTitle: long(99) }), 7)).toEqual([]);
  });

  it('los textos de cambio, cancelación y "conseguiste lugar" también bloquean, con el nombre de su aviso', () => {
    expect(stepErrors(filled({ changePushTitle: long(66) }), 7)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.pushTitle('Cambio', 65),
    ]);
    expect(stepErrors(filled({ cancelPushBody: long(181) }), 7)).toEqual([
      ENCUENTROS_ADMIN_COPY.errors.pushBody('Cancelación', 180),
    ]);
    expect(
      stepErrors(filled({ hasCapacity: true, capacity: 5, promotedPushTitle: long(66) }), 7)
    ).toEqual([ENCUENTROS_ADMIN_COPY.errors.pushTitle('Conseguiste lugar', 65)]);
    expect(stepErrors(filled({ changePushTitle: long(65), cancelPushBody: long(180) }), 7)).toEqual(
      []
    );
  });

  it('un aviso que no sale no bloquea: "conseguiste lugar" sin cupo y los de cambio y cancelación en un reservable', () => {
    expect(stepErrors(filled({ promotedPushTitle: long(99) }), 7)).toEqual([]);
    expect(
      stepErrors(
        filled({ mode: 'reservable', changePushTitle: long(99), cancelPushBody: long(999) }),
        7
      )
    ).toEqual([]);
  });

  it('un título largo de publicación en un reservable sí bloquea', () => {
    expect(stepErrors(filled({ mode: 'reservable', publishPushTitle: long(99) }), 7)).toHaveLength(
      1
    );
  });
});

describe('borradores: toDraftForm y formFromDraft', () => {
  it('toDraftForm guarda el formulario con su versión', () => {
    const form = filled({ publishPushTitle: 'Hola' });
    const saved = toDraftForm(form);
    expect(saved.formVersion).toBe(DRAFT_FORM_VERSION);
    expect(saved.title).toBe('Fiesta de fin de año');
    expect(saved.publishPushTitle).toBe('Hola');
  });

  it('ida y vuelta: lo guardado vuelve igual', () => {
    const form = filled({
      hasCapacity: true,
      capacity: 30,
      mode: 'asisto',
      country: 'ES',
      lastCallPushBody: 'Quedan lugares',
      changePushTitle: 'Ojo, cambió',
      changePushBody: 'Mirá la ficha',
      cancelPushTitle: 'Se cae',
      cancelPushBody: 'Otra vez será',
      promotedPushTitle: '¡Entraste!',
      promotedPushBody: 'Te guardamos el lugar',
      dates: ['2026-12-19', '2026-12-26'],
    });
    expect(formFromDraft(JSON.parse(JSON.stringify(toDraftForm(form))))).toEqual(form);
  });

  it('ignora las claves desconocidas (incluida formVersion)', () => {
    const form = formFromDraft({
      title: 'X',
      formVersion: 1,
      cualquierCosa: 5,
      __proto__: { a: 1 },
    });
    expect(form.title).toBe('X');
    expect(form).not.toHaveProperty('formVersion');
    expect(form).not.toHaveProperty('cualquierCosa');
  });

  it('completa las claves que faltan con las del formulario vacío', () => {
    const form = formFromDraft({ title: 'Solo el nombre' });
    expect(form).toEqual({ ...emptyWizardForm(), title: 'Solo el nombre' });
  });

  it('un borrador de otra forma (null, lista, texto) da el formulario vacío', () => {
    expect(formFromDraft(null)).toEqual(emptyWizardForm());
    expect(formFromDraft([1, 2])).toEqual(emptyWizardForm());
    expect(formFromDraft('hola')).toEqual(emptyWizardForm());
    expect(formFromDraft(undefined)).toEqual(emptyWizardForm());
  });

  it('descarta los valores de tipo equivocado y deja el de por defecto', () => {
    const form = formFromDraft({
      title: 5,
      notifyOnPublish: 'si',
      mode: 'otro-modo',
      whoCanJoin: 3,
      capacity: 'veinte',
      scheduleId: 1.5,
      country: 'BR',
      coverKind: 'video',
      placeKind: null,
      auraAmount: 'mucha',
      dates: 'mañana',
      publishPushTitle: 7,
      changePushTitle: 7,
      cancelPushBody: { a: 1 },
      promotedPushTitle: ['x'],
    });
    expect(form).toEqual(emptyWizardForm());
  });

  it('acepta null en los campos que pueden ser null', () => {
    const form = formFromDraft({
      capacity: null,
      scheduleId: null,
      country: null,
      coverUrl: null,
      lastCallPushTitle: null,
      changePushTitle: null,
    });
    expect(form.changePushTitle).toBeNull();
    expect(form.capacity).toBeNull();
    expect(form.country).toBeNull();
    expect(form.lastCallPushTitle).toBeNull();
  });

  it('el Aura se acota a 0..5 y las fechas se ordenan, sin repetir ni inválidas', () => {
    const form = formFromDraft({
      auraAmount: 99,
      dates: ['2026-12-26', '2026-12-19', '2026-12-19', 'no-es-fecha', 5, '2026-02-30'],
    });
    expect(form.auraAmount).toBe(5);
    expect(form.dates).toEqual(['2026-12-19', '2026-12-26']);
  });

  it('las fechas no pasan de 6', () => {
    const dates = ['01', '02', '03', '04', '05', '06', '07'].map((d) => `2027-01-${d}`);
    expect(formFromDraft({ dates }).dates).toHaveLength(6);
  });

  it('con "hoy" saca las fechas que ya pasaron y deja la de hoy', () => {
    const form = formFromDraft({ dates: ['2026-11-01', '2026-12-03', '2026-12-19'] }, '2026-12-03');
    expect(form.dates).toEqual(['2026-12-03', '2026-12-19']);
  });

  it('sin "hoy" no toca las fechas', () => {
    expect(formFromDraft({ dates: ['2020-01-01'] }).dates).toEqual(['2020-01-01']);
  });

  it('no comparte el arreglo de fechas con el original', () => {
    const form = filled();
    const saved = toDraftForm(form);
    (saved.dates as string[]).push('2027-01-01');
    expect(form.dates).toEqual(['2026-12-19']);
  });
});
