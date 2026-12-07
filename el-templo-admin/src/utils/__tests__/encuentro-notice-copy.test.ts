// Hotfix de textos de avisos: réplica de los avisos de la API (los mismos strings que fijan los tests
// `encuentros-notice-copy.test.ts` de la API) y las tarjetas del paso 7.
import { describe, it, expect } from 'vitest';
import {
  ENCUENTRO_NOTICE_COPY,
  PUSH_LOCAL_TIME,
  autoNoticeFor,
  avisoCards,
  changeNoticeVariants,
  lastCallSendDate,
  ownOrAuto,
  pendingChangeFields,
  reminderSendDate,
  weekdayDayEs,
  withoutAutoTexts,
  type AvisoContext,
} from 'src/utils/encuentro-notice-copy';
import { emptyWizardForm, type WizardForm } from 'src/utils/encuentro-wizard';

const title = 'Fiesta de fin de año';
const place = 'Salón Arenas';

function filled(over: Partial<WizardForm> = {}): WizardForm {
  return {
    ...emptyWizardForm(),
    title,
    description: 'Cerramos el año juntos.',
    dates: ['2026-12-19'],
    startTime: '21:00',
    placeKind: 'otro',
    placeName: place,
    ...over,
  };
}

const CTX: AvisoContext = {
  editing: false,
  countryName: 'Argentina',
  placeLabel: place,
  startTime: '21:00',
};

describe('ENCUENTRO_NOTICE_COPY (réplica de la API)', () => {
  it('published: una sola fecha, con la primera letra en mayúscula', () => {
    expect(
      ENCUENTRO_NOTICE_COPY.published({
        title,
        dateLong: 'sábado 19 de diciembre',
        time: '21:00',
        place,
      })
    ).toEqual({
      title: 'Nuevo encuentro: Fiesta de fin de año',
      body: 'Sábado 19 de diciembre, 21:00 · Salón Arenas. Sumate a la lista.',
    });
  });

  it('publishedGroup: la cantidad y la primera fecha', () => {
    expect(
      ENCUENTRO_NOTICE_COPY.publishedGroup({
        title,
        count: 3,
        firstDateLong: 'sábado 5 de diciembre',
        place,
      })
    ).toEqual({
      title: 'Nuevo encuentro: Fiesta de fin de año',
      body: '3 fechas desde el sábado 5 de diciembre · Salón Arenas. Anotate en las que puedas.',
    });
  });

  it('reminder: con hora de llegada la suma al final; sin ella termina en el lugar', () => {
    expect(
      ENCUENTRO_NOTICE_COPY.reminder({ title, time: '21:00', place, arrival: '20:45' })
    ).toEqual({
      title: 'Mañana: Fiesta de fin de año',
      body: '21:00 en Salón Arenas. Llegá a las 20:45.',
    });
    expect(
      ENCUENTRO_NOTICE_COPY.reminder({ title, time: '21:00', place, arrival: null }).body
    ).toBe('21:00 en Salón Arenas.');
  });

  it('change: un solo campo dice cuál cambió y el dato nuevo, varios dicen "los datos"', () => {
    const base = {
      title,
      place,
      time: '21:00',
      dateLong: 'sábado 19 de diciembre',
    };
    expect(ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ['lugar'] })).toEqual({
      title: 'Cambió el lugar: Fiesta de fin de año',
      body: 'Ahora es en Salón Arenas.',
    });
    expect(ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ['hora'] })).toEqual({
      title: 'Cambió la hora: Fiesta de fin de año',
      body: 'Ahora empieza a las 21:00.',
    });
    expect(ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ['fecha'] })).toEqual({
      title: 'Cambió la fecha: Fiesta de fin de año',
      body: 'Ahora es el sábado 19 de diciembre.',
    });
    expect(ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ['fecha', 'lugar'] })).toEqual({
      title: 'Cambiaron los datos: Fiesta de fin de año',
      body: 'Revisá la fecha, la hora y el lugar.',
    });
  });

  it('cancelled y promoted: los mismos strings que arma la API', () => {
    expect(ENCUENTRO_NOTICE_COPY.cancelled({ title, dateLong: 'sábado 19 de diciembre' })).toEqual({
      title: 'Se canceló: Fiesta de fin de año',
      body: 'El encuentro del sábado 19 de diciembre no se hace.',
    });
    expect(ENCUENTRO_NOTICE_COPY.promoted({ title, weekdayDay: 'sábado 19' })).toEqual({
      title: '¡Conseguiste lugar!',
      body: 'Se liberó un lugar en Fiesta de fin de año del sábado 19. Ya tenés tu lugar.',
    });
  });

  it('la réplica tiene los siete avisos de la API, ni uno más ni uno menos', () => {
    expect(Object.keys(ENCUENTRO_NOTICE_COPY).sort()).toEqual([
      'cancelled',
      'change',
      'lastCall',
      'promoted',
      'published',
      'publishedGroup',
      'reminder',
    ]);
  });

  it('lastCall: cuenta cuántos van, o dice que todavía hay lugar', () => {
    expect(ENCUENTRO_NOTICE_COPY.lastCall({ title, weekdayDay: 'sábado 19', going: 12 })).toEqual({
      title: 'Fiesta de fin de año, el sábado 19',
      body: 'Ya hay 12 en lista. ¿Te sumás?',
    });
    expect(ENCUENTRO_NOTICE_COPY.lastCall({ title, weekdayDay: 'sábado 19', going: 0 }).body).toBe(
      'Todavía hay lugar. ¿Te sumás?'
    );
  });
});

describe('fechas de los avisos', () => {
  it('weekdayDayEs: "sábado 19"', () => {
    expect(weekdayDayEs('2026-12-19')).toBe('sábado 19');
    expect(weekdayDayEs('2026-12-06')).toBe('domingo 6');
  });

  it('el último llamado sale 3 días antes y el recordatorio el día anterior, a las 10:00', () => {
    expect(PUSH_LOCAL_TIME).toBe('10:00');
    expect(lastCallSendDate('2026-12-11')).toBe('2026-12-08');
    expect(reminderSendDate('2026-12-11')).toBe('2026-12-10');
    // cruza el fin de mes y de año
    expect(lastCallSendDate('2027-01-02')).toBe('2026-12-30');
    expect(reminderSendDate('2027-01-01')).toBe('2026-12-31');
  });
});

describe('autoNoticeFor', () => {
  it('publicación de una fecha: los mismos strings que arma la API', () => {
    expect(autoNoticeFor('publish', filled(), CTX)).toEqual({
      title: 'Nuevo encuentro: Fiesta de fin de año',
      body: 'Sábado 19 de diciembre, 21:00 · Salón Arenas. Sumate a la lista.',
    });
  });

  it('publicación de varias fechas: un solo aviso con la primera', () => {
    const form = filled({ dates: ['2026-12-26', '2026-12-12', '2026-12-19'] });
    expect(autoNoticeFor('publish', form, CTX).body).toBe(
      '3 fechas desde el sábado 12 de diciembre · Salón Arenas. Anotate en las que puedas.'
    );
  });

  it('la hora va sin cero inicial', () => {
    expect(autoNoticeFor('publish', filled(), { ...CTX, startTime: '09:30' }).body).toContain(
      ', 9:30 ·'
    );
  });

  it('recordatorio: con y sin hora de llegada', () => {
    expect(autoNoticeFor('reminder', filled({ arrivalTime: '20:45' }), CTX)).toEqual({
      title: 'Mañana: Fiesta de fin de año',
      body: '21:00 en Salón Arenas. Llegá a las 20:45.',
    });
    expect(autoNoticeFor('reminder', filled(), CTX).body).toBe('21:00 en Salón Arenas.');
  });

  it('último llamado: "Todavía hay lugar" y el día de la primera fecha', () => {
    expect(autoNoticeFor('lastCall', filled(), CTX)).toEqual({
      title: 'Fiesta de fin de año, el sábado 19',
      body: 'Todavía hay lugar. ¿Te sumás?',
    });
  });

  it('sin nombre, fecha, hora ni lugar usa textos de "por definir"', () => {
    const empty = filled({ title: '', dates: [] });
    const out = autoNoticeFor('publish', empty, { placeLabel: '', startTime: '' });
    expect(out.title).toBe('Nuevo encuentro: Nombre del encuentro');
    expect(out.body).toBe(
      'Fecha por definir, hora por definir · lugar por definir. Sumate a la lista.'
    );
  });
});

describe('ownOrAuto', () => {
  it('el propio recortado gana; null o vacío cae al automático', () => {
    expect(ownOrAuto('  Hola  ', 'auto')).toBe('Hola');
    expect(ownOrAuto(null, 'auto')).toBe('auto');
    expect(ownOrAuto('   ', 'auto')).toBe('auto');
  });
});

const WITH_CAPACITY = { hasCapacity: true, capacity: 30 };
const EDIT_CTX: AvisoContext = { ...CTX, editing: true };

describe('avisoCards', () => {
  it('alta "Asisto" sin cupo con aviso de publicar: cinco tarjetas en orden, sin "conseguiste lugar"', () => {
    const cards = avisoCards(filled(), CTX);
    expect(cards.map((c) => c.key)).toEqual([
      'publish',
      'lastCall',
      'reminder',
      'change',
      'cancelled',
    ]);
  });

  it('con cupo se suma "conseguiste lugar" al final', () => {
    const cards = avisoCards(filled(WITH_CAPACITY), CTX);
    expect(cards.map((c) => c.key)).toEqual([
      'publish',
      'lastCall',
      'reminder',
      'change',
      'cancelled',
      'promoted',
    ]);
  });

  it('sin "Avisar al publicar" no hay tarjeta de publicación', () => {
    const cards = avisoCards(filled({ notifyOnPublish: false }), CTX);
    expect(cards.map((c) => c.key)).toEqual(['lastCall', 'reminder', 'change', 'cancelled']);
  });

  it('en edición no hay tarjeta de publicación y solo el último llamado y el recordatorio llevan la nota de "si ya salió"', () => {
    const cards = avisoCards(filled(WITH_CAPACITY), EDIT_CTX);
    expect(cards.map((c) => c.key)).toEqual([
      'lastCall',
      'reminder',
      'change',
      'cancelled',
      'promoted',
    ]);
    const editNote = 'Si ya salió, el cambio no se aplica a ese aviso.';
    for (const card of cards) {
      if (card.key === 'lastCall' || card.key === 'reminder') {
        expect(card.notes).toContain(editNote);
      } else {
        // Cambio, cancelación y "conseguiste lugar" salen cada vez que ocurre el hecho.
        expect(card.notes).not.toContain(editNote);
      }
    }
  });

  it('un reservable solo tiene la tarjeta de publicación (ni cambio, ni cancelación, ni cupo)', () => {
    const cards = avisoCards(filled({ mode: 'reservable', scheduleId: 7, ...WITH_CAPACITY }), CTX);
    expect(cards.map((c) => c.key)).toEqual(['publish']);
    expect(avisoCards(filled({ mode: 'reservable' }), EDIT_CTX)).toEqual([]);
  });

  it('un reservable sin "Avisar al publicar" no tiene ninguna', () => {
    expect(avisoCards(filled({ mode: 'reservable', notifyOnPublish: false }), CTX)).toEqual([]);
  });

  it('cuándo sale: fecha concreta para último llamado y recordatorio, 5 minutos para publicar', () => {
    const cards = avisoCards(filled({ dates: ['2026-12-11'] }), CTX);
    const by = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(by.publish?.when).toBe('En los 5 minutos siguientes a publicar');
    expect(by.lastCall?.when).toBe('Martes 8 de diciembre a las 10:00');
    expect(by.reminder?.when).toBe('Jueves 10 de diciembre a las 10:00');
  });

  it('sin fecha el cuándo es genérico', () => {
    const cards = avisoCards(filled({ dates: [] }), CTX);
    const by = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(by.lastCall?.when).toBe('Tres días antes de la fecha, a las 10:00');
    expect(by.reminder?.when).toBe('El día anterior a la fecha, a las 10:00');
  });

  it('con varias fechas el último llamado y el recordatorio usan la primera y avisan que salen por fecha', () => {
    const cards = avisoCards(filled({ dates: ['2026-12-18', '2026-12-11'] }), CTX);
    const by = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(by.lastCall?.when).toBe('Martes 8 de diciembre a las 10:00');
    expect(by.lastCall?.notes).toContain('Sale para cada fecha con este mismo texto.');
    expect(by.reminder?.notes).toContain('Sale para cada fecha con este mismo texto.');
    expect(by.publish?.notes).toContain('Es un solo aviso para todas las fechas.');
  });

  it('con varias fechas el cambio, la cancelación y "conseguiste lugar" avisan que salen con este mismo texto; con una sola fecha no', () => {
    const many = avisoCards(filled({ ...WITH_CAPACITY, dates: ['2026-12-18', '2026-12-11'] }), CTX);
    for (const key of ['change', 'cancelled', 'promoted']) {
      expect(many.find((c) => c.key === key)?.notes, key).toContain(
        'Sale para cada fecha con este mismo texto.'
      );
    }
    const one = avisoCards(filled(WITH_CAPACITY), CTX);
    for (const key of ['change', 'cancelled', 'promoted']) {
      expect(one.find((c) => c.key === key)?.notes, key).toEqual([]);
    }
  });

  it('cuándo sale el cambio, la cancelación y "conseguiste lugar": cada vez que ocurre el hecho', () => {
    const by = Object.fromEntries(avisoCards(filled(WITH_CAPACITY), CTX).map((c) => [c.key, c]));
    expect(by.change?.label).toBe('Si cambia la fecha, la hora o el lugar');
    expect(by.change?.when).toBe('Al guardar el cambio');
    expect(by.cancelled?.label).toBe('Si se cancela una fecha');
    expect(by.cancelled?.when).toBe('Al cancelarla');
    expect(by.promoted?.label).toBe('Cuando alguien consigue lugar');
    expect(by.promoted?.when).toBe('Cuando se libera un lugar');
  });

  it('a quién le llega el cambio, la cancelación y "conseguiste lugar"', () => {
    const by = Object.fromEntries(avisoCards(filled(WITH_CAPACITY), CTX).map((c) => [c.key, c]));
    expect(by.change?.audience).toBe('Quienes están en lista y en lista de espera');
    expect(by.cancelled?.audience).toBe('Quienes están en lista y en lista de espera');
    expect(by.promoted?.audience).toBe('El primero de la lista de espera');
  });

  it('solo el cambio lleva la nota de cómo se arma su texto automático (y el último llamado la suya)', () => {
    const by = Object.fromEntries(avisoCards(filled(WITH_CAPACITY), CTX).map((c) => [c.key, c]));
    expect(by.change?.autoNote).toBe(
      'El texto automático dice qué cambió: "Cambió el lugar", "Cambió la hora", "Cambió la fecha" o "Cambiaron los datos". Un texto propio sale siempre igual.'
    );
    expect(by.lastCall?.autoNote).toContain('Ya hay N en lista');
    expect(by.cancelled?.autoNote).toBeNull();
    expect(by.promoted?.autoNote).toBeNull();
    expect(by.reminder?.autoNote).toBeNull();
  });

  it('cada tarjeta nueva apunta a sus dos campos de la API', () => {
    const by = Object.fromEntries(avisoCards(filled(WITH_CAPACITY), CTX).map((c) => [c.key, c]));
    expect([by.change?.titleField, by.change?.bodyField]).toEqual([
      'changePushTitle',
      'changePushBody',
    ]);
    expect([by.cancelled?.titleField, by.cancelled?.bodyField]).toEqual([
      'cancelPushTitle',
      'cancelPushBody',
    ]);
    expect([by.promoted?.titleField, by.promoted?.bodyField]).toEqual([
      'promotedPushTitle',
      'promotedPushBody',
    ]);
  });

  it('vista previa automática de cancelación y "conseguiste lugar" con el título y la primera fecha', () => {
    const by = Object.fromEntries(
      avisoCards(filled({ ...WITH_CAPACITY, dates: ['2026-12-26', '2026-12-19'] }), CTX).map(
        (c) => [c.key, c]
      )
    );
    expect(by.cancelled?.autoTitle).toBe('Se canceló: Fiesta de fin de año');
    expect(by.cancelled?.autoBody).toBe('El encuentro del sábado 19 de diciembre no se hace.');
    expect(by.promoted?.autoTitle).toBe('¡Conseguiste lugar!');
    expect(by.promoted?.autoBody).toBe(
      'Se liberó un lugar en Fiesta de fin de año del sábado 19. Ya tenés tu lugar.'
    );
  });

  it('sin fecha, título ni lugar la vista previa usa "por definir"', () => {
    const by = Object.fromEntries(
      avisoCards(filled({ ...WITH_CAPACITY, dates: [], title: '' }), {
        ...CTX,
        placeLabel: '',
        startTime: '',
      }).map((c) => [c.key, c])
    );
    expect(by.cancelled?.autoBody).toBe('El encuentro del fecha por definir no se hace.');
    expect(by.promoted?.autoBody).toContain('del fecha por definir');
    expect(by.change?.autoBody).toBe('Ahora es en lugar por definir.');
  });

  describe('vista previa del cambio', () => {
    const initial = filled();

    it('al crear (o sin cambios pendientes) muestra de ejemplo la variante del lugar con el lugar cargado', () => {
      const create = avisoCards(filled(), CTX).find((c) => c.key === 'change');
      expect(create?.autoTitle).toBe('Cambió el lugar: Fiesta de fin de año');
      expect(create?.autoBody).toBe('Ahora es en Salón Arenas.');

      const untouched = avisoCards(filled(), { ...EDIT_CTX, initial }).find(
        (c) => c.key === 'change'
      );
      expect(untouched?.autoTitle).toBe('Cambió el lugar: Fiesta de fin de año');
    });

    it('al editar con otro lugar muestra "Cambió el lugar"', () => {
      const form = filled({ placeName: 'Parque Central' });
      const card = avisoCards(form, { ...EDIT_CTX, placeLabel: 'Parque Central', initial }).find(
        (c) => c.key === 'change'
      );
      expect(card?.autoTitle).toBe('Cambió el lugar: Fiesta de fin de año');
      expect(card?.autoBody).toBe('Ahora es en Parque Central.');
    });

    it('al editar con otra hora muestra "Cambió la hora"', () => {
      const card = avisoCards(filled({ startTime: '20:30' }), {
        ...EDIT_CTX,
        startTime: '20:30',
        initial,
      }).find((c) => c.key === 'change');
      expect(card?.autoTitle).toBe('Cambió la hora: Fiesta de fin de año');
      expect(card?.autoBody).toBe('Ahora empieza a las 20:30.');
    });

    it('al editar con otra fecha muestra "Cambió la fecha"', () => {
      const card = avisoCards(filled({ dates: ['2026-12-26'] }), { ...EDIT_CTX, initial }).find(
        (c) => c.key === 'change'
      );
      expect(card?.autoTitle).toBe('Cambió la fecha: Fiesta de fin de año');
      expect(card?.autoBody).toBe('Ahora es el sábado 26 de diciembre.');
    });

    it('al editar con dos cosas distintas muestra "Cambiaron los datos"', () => {
      const card = avisoCards(filled({ dates: ['2026-12-26'], startTime: '20:30' }), {
        ...EDIT_CTX,
        startTime: '20:30',
        initial,
      }).find((c) => c.key === 'change');
      expect(card?.autoTitle).toBe('Cambiaron los datos: Fiesta de fin de año');
      expect(card?.autoBody).toBe('Revisá la fecha, la hora y el lugar.');
    });

    it('un texto propio del cambio pisa la variante y sale igual', () => {
      const card = avisoCards(
        filled({ startTime: '20:30', changePushTitle: 'Ojo, cambió', changePushBody: null }),
        { ...EDIT_CTX, startTime: '20:30', initial }
      ).find((c) => c.key === 'change');
      expect(card?.previewTitle).toBe('Ojo, cambió');
      expect(card?.previewBody).toBe('Ahora empieza a las 20:30.');
    });
  });

  it('a quién le llega', () => {
    const by = Object.fromEntries(avisoCards(filled(), CTX).map((c) => [c.key, c]));
    expect(by.publish?.audience).toBe(
      'Alumnos activos de todas las sedes de Argentina con la app y las notificaciones de anuncios prendidas'
    );
    expect(by.lastCall?.audience).toContain('que todavía no se anotaron');
    expect(by.reminder?.audience).toBe('Quienes están en lista');
    const sinPais = avisoCards(filled(), { ...CTX, countryName: null });
    expect(sinPais[0]?.audience).toContain('el país del encuentro');
  });

  it('el último llamado aclara que no sale con cupo lleno ni con menos de 48 h y cómo cambia el automático', () => {
    const lastCall = avisoCards(filled(), CTX).find((c) => c.key === 'lastCall');
    expect(lastCall?.notes).toContain(
      'No sale si el cupo está lleno ni si publicás menos de 48 h antes.'
    );
    expect(lastCall?.autoNote).toContain('Todavía hay lugar. ¿Te sumás?');
    expect(lastCall?.autoNote).toContain('Ya hay N en lista. ¿Te sumás?');
    expect(avisoCards(filled(), CTX).find((c) => c.key === 'reminder')?.autoNote).toBeNull();
  });

  it('todas dicen a dónde lleva', () => {
    for (const card of avisoCards(filled(), CTX)) {
      expect(card.destination).toBe('Al tocarla abre la página del encuentro en la app.');
    }
  });

  it('sin texto propio la vista previa es el automático; con propio, el propio; título y texto por separado', () => {
    const base = avisoCards(filled(), CTX).find((c) => c.key === 'publish');
    expect(base?.custom).toBe(false);
    expect(base?.previewTitle).toBe(base?.autoTitle);
    expect(base?.previewBody).toBe(base?.autoBody);

    const soloTitulo = avisoCards(filled({ publishPushTitle: '  ¡Nos vemos!  ' }), CTX).find(
      (c) => c.key === 'publish'
    );
    expect(soloTitulo?.custom).toBe(true);
    expect(soloTitulo?.previewTitle).toBe('¡Nos vemos!');
    expect(soloTitulo?.previewBody).toBe(soloTitulo?.autoBody);

    // Campo abierto pero vacío: cae al automático.
    const vacio = avisoCards(filled({ publishPushTitle: '', publishPushBody: '' }), CTX).find(
      (c) => c.key === 'publish'
    );
    expect(vacio?.custom).toBe(true);
    expect(vacio?.previewTitle).toBe(vacio?.autoTitle);
  });

  it('un texto propio del último llamado sale igual aunque haya anotados (no lleva el "Ya hay N en lista")', () => {
    const card = avisoCards(filled({ lastCallPushBody: 'Quedan lugares' }), CTX).find(
      (c) => c.key === 'lastCall'
    );
    expect(card?.previewBody).toBe('Quedan lugares');
  });

  it('el título automático puede pasar de 65 letras (Nuevo encuentro: + 80)', () => {
    const long = 'a'.repeat(80);
    const card = avisoCards(filled({ title: long }), CTX).find((c) => c.key === 'publish');
    expect(Array.from(card?.autoTitle ?? '').length).toBe(97);
  });
});

describe('pendingChangeFields (misma regla que la API para armar `fields`)', () => {
  const initial = filled({ placeKind: 'sede', placeBranchId: 1, placeName: '' });

  it('sin diferencias no hay cambios', () => {
    expect(pendingChangeFields(initial, { ...initial })).toEqual([]);
  });

  it('la fecha, la hora y el lugar, en ese orden', () => {
    expect(pendingChangeFields(initial, { ...initial, dates: ['2026-12-26'] })).toEqual(['fecha']);
    expect(pendingChangeFields(initial, { ...initial, startTime: '20:00' })).toEqual(['hora']);
    expect(pendingChangeFields(initial, { ...initial, placeBranchId: 2 })).toEqual(['lugar']);
    expect(
      pendingChangeFields(initial, {
        ...initial,
        placeBranchId: 2,
        startTime: '20:00',
        dates: ['2026-12-26'],
      })
    ).toEqual(['fecha', 'hora', 'lugar']);
  });

  it('la fecha se compara sin importar el formato (con / o con -)', () => {
    expect(pendingChangeFields(initial, { ...initial, dates: ['2026/12/19'] })).toEqual([]);
  });

  it('el lugar cuenta por sede, nombre o dirección, y los espacios de más no son un cambio', () => {
    const own = filled({ placeKind: 'otro', placeName: 'Salón Arenas', placeAddress: 'Mitre 123' });
    expect(pendingChangeFields(own, { ...own, placeName: '  Salón Arenas ' })).toEqual([]);
    expect(pendingChangeFields(own, { ...own, placeAddress: 'Mitre 456' })).toEqual(['lugar']);
    expect(pendingChangeFields(own, { ...own, placeKind: 'sede', placeBranchId: 1 })).toEqual([
      'lugar',
    ]);
  });
});

describe('changeNoticeVariants', () => {
  it('son cuatro: lugar, hora, fecha y los datos', () => {
    const variants = changeNoticeVariants(filled(), CTX);
    expect(variants.map((v) => v.title)).toEqual([
      'Cambió el lugar: Fiesta de fin de año',
      'Cambió la hora: Fiesta de fin de año',
      'Cambió la fecha: Fiesta de fin de año',
      'Cambiaron los datos: Fiesta de fin de año',
    ]);
  });
});

describe('withoutAutoTexts (abrir "Cambiar texto" sin cambiar nada no congela el automático)', () => {
  it('cambio: cualquiera de las cuatro variantes automáticas vuelve a null, título y cuerpo por separado', () => {
    const variants = changeNoticeVariants(filled(), CTX);
    for (const variant of variants) {
      const out = withoutAutoTexts(
        filled({ changePushTitle: ` ${variant.title} `, changePushBody: variant.body }),
        CTX
      );
      expect(out.changePushTitle, variant.title).toBeNull();
      expect(out.changePushBody, variant.body).toBeNull();
    }
    // Título de una variante y cuerpo de otra: cada uno es "automático" por su lado.
    const mixed = withoutAutoTexts(
      filled({ changePushTitle: variants[1]?.title, changePushBody: variants[2]?.body }),
      CTX
    );
    expect(mixed.changePushTitle).toBeNull();
    expect(mixed.changePushBody).toBeNull();
  });

  it('cambio: un texto propio distinto se conserva', () => {
    const out = withoutAutoTexts(
      filled({ changePushTitle: 'Ojo, cambió', changePushBody: 'Ahora es en otro lado.' }),
      CTX
    );
    expect(out.changePushTitle).toBe('Ojo, cambió');
    expect(out.changePushBody).toBe('Ahora es en otro lado.');
  });

  it('cancelación y "conseguiste lugar": el texto igual al automático vuelve a null y el distinto se conserva', () => {
    const form = filled(WITH_CAPACITY);
    const cancelled = autoNoticeFor('cancelled', form, CTX);
    const promoted = autoNoticeFor('promoted', form, CTX);
    const out = withoutAutoTexts(
      filled({
        ...WITH_CAPACITY,
        cancelPushTitle: cancelled.title,
        cancelPushBody: 'Nos vemos en la próxima.',
        promotedPushTitle: 'Entraste',
        promotedPushBody: ` ${promoted.body} `,
      }),
      CTX
    );
    expect(out.cancelPushTitle).toBeNull();
    expect(out.cancelPushBody).toBe('Nos vemos en la próxima.');
    expect(out.promotedPushTitle).toBe('Entraste');
    expect(out.promotedPushBody).toBeNull();
  });

  it('un texto igual al automático (con espacios de más) vuelve a null', () => {
    const auto = autoNoticeFor('publish', filled(), CTX);
    const out = withoutAutoTexts(
      filled({ publishPushTitle: `  ${auto.title} `, publishPushBody: auto.body }),
      CTX
    );
    expect(out.publishPushTitle).toBeNull();
    expect(out.publishPushBody).toBeNull();
  });

  it('el cuerpo del último llamado vuelve a null en sus dos formas automáticas', () => {
    const auto = autoNoticeFor('lastCall', filled(), CTX);
    expect(
      withoutAutoTexts(filled({ lastCallPushBody: auto.body }), CTX).lastCallPushBody
    ).toBeNull();
    expect(
      withoutAutoTexts(filled({ lastCallPushBody: 'Ya hay 12 en lista. ¿Te sumás?' }), CTX)
        .lastCallPushBody
    ).toBeNull();
  });

  it('la forma anterior del último llamado ("Ya van N") también vuelve a null, y una parecida no', () => {
    expect(
      withoutAutoTexts(filled({ lastCallPushBody: 'Ya van 12. ¿Te sumás?' }), CTX).lastCallPushBody
    ).toBeNull();
    expect(
      withoutAutoTexts(filled({ lastCallPushBody: 'Ya hay 12 en lista. ¿Venís?' }), CTX)
        .lastCallPushBody
    ).toBe('Ya hay 12 en lista. ¿Venís?');
  });

  it('un texto propio distinto se conserva, y título y cuerpo se resuelven por separado', () => {
    const auto = autoNoticeFor('reminder', filled(), CTX);
    const out = withoutAutoTexts(
      filled({ reminderPushTitle: auto.title, reminderPushBody: 'Llevá ropa para bailar.' }),
      CTX
    );
    expect(out.reminderPushTitle).toBeNull();
    expect(out.reminderPushBody).toBe('Llevá ropa para bailar.');
  });

  it('no muta el form recibido', () => {
    const auto = autoNoticeFor('publish', filled(), CTX);
    const form = filled({ publishPushTitle: auto.title });
    withoutAutoTexts(form, CTX);
    expect(form.publishPushTitle).toBe(auto.title);
  });
});
