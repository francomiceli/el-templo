// Hotfix de textos de avisos: réplica de los avisos de la API (los mismos strings que fijan los tests
// `encuentros-notice-copy.test.ts` de la API) y las tarjetas del paso 7.
import { describe, it, expect } from 'vitest';
import {
  ENCUENTRO_NOTICE_COPY,
  PUSH_LOCAL_TIME,
  autoNoticeFor,
  avisoCards,
  lastCallSendDate,
  ownOrAuto,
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

describe('avisoCards', () => {
  it('alta "Asisto" con aviso de publicar: tres tarjetas en orden', () => {
    const cards = avisoCards(filled(), CTX);
    expect(cards.map((c) => c.key)).toEqual(['publish', 'lastCall', 'reminder']);
  });

  it('sin "Avisar al publicar" no hay tarjeta de publicación', () => {
    const cards = avisoCards(filled({ notifyOnPublish: false }), CTX);
    expect(cards.map((c) => c.key)).toEqual(['lastCall', 'reminder']);
  });

  it('en edición no hay tarjeta de publicación y las demás llevan la nota de "si ya salió"', () => {
    const cards = avisoCards(filled(), { ...CTX, editing: true });
    expect(cards.map((c) => c.key)).toEqual(['lastCall', 'reminder']);
    for (const card of cards) {
      expect(card.notes).toContain('Si ya salió, el cambio no se aplica a ese aviso.');
    }
  });

  it('un reservable solo tiene la tarjeta de publicación', () => {
    const cards = avisoCards(filled({ mode: 'reservable', scheduleId: 7 }), CTX);
    expect(cards.map((c) => c.key)).toEqual(['publish']);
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

describe('withoutAutoTexts (abrir "Cambiar texto" sin cambiar nada no congela el automático)', () => {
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
