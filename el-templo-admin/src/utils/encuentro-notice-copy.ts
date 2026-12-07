/**
 * Avisos push de un encuentro, como los va a recibir el alumno (hotfix de textos de avisos, paso 7).
 *
 * RÉPLICA de `ENCUENTRO_NOTICE_COPY` (published, publishedGroup, lastCall, reminder, change, cancelled, promoted) de
 * `el-templo-api/src/modules/notifications/types.ts`, y de las reglas de `el-templo-api/src/modules/encuentros/rules.ts`
 * que dan el texto y el momento (`lastCallSendAt`, `reminderSendAt`, `longDateEs`, `displayTime`,
 * `weekdayDayEs`, `placeLabel`): si cambia allá, cambia acá. Los tests de `encuentro-notice-copy.test.ts` fijan los
 * mismos strings que fijan los de la API. `longDateEs` y `displayTime` salen de `encuentro-wizard.ts` (dan lo mismo
 * que los de la API).
 *
 * Pura: sin Quasar, sin axios y sin reloj. Solo calcula los textos AUTOMÁTICOS y el momento de cada aviso; el
 * texto propio (si el admin lo cambió) lo pisa en la vista previa con `ownOrAuto`.
 */

import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import {
  AVISO_FIELDS,
  displayTime,
  isoAddDays,
  longDateEs,
  activeAvisos,
  placeFields,
  pushTextOrNull,
  type AvisoKey,
  type PushTextField,
  type WizardForm,
} from 'src/utils/encuentro-wizard';

// ── Reglas de cuándo sale cada aviso (rules.ts de la API) ──

/** Hora local de la zona del encuentro a la que salen el recordatorio y el último llamado. */
export const PUSH_LOCAL_TIME = '10:00';
/** Último llamado: 3 días antes de la fecha. */
export const LAST_CALL_DAYS_BEFORE = 3;
/** Recordatorio: el día anterior. */
export const REMINDER_DAYS_BEFORE = 1;

/** Día (ISO) en que sale el último llamado de una fecha. */
export function lastCallSendDate(date: string): string {
  return isoAddDays(date, -LAST_CALL_DAYS_BEFORE);
}

/** Día (ISO) en que sale el recordatorio de una fecha. */
export function reminderSendDate(date: string): string {
  return isoAddDays(date, -REMINDER_DAYS_BEFORE);
}

// ── Textos automáticos (types.ts de la API) ──

export interface EncuentroNotice {
  title: string;
  body: string;
}

function upperFirst(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/** "sábado 19 de diciembre" → "sábado 19" (como `weekdayDayEs` de la API). */
export function weekdayDayEs(iso: string): string {
  return longDateEs(iso).replace(/ de .*$/, '');
}

export const ENCUENTRO_NOTICE_COPY = {
  /** Al publicar un encuentro de una sola fecha. */
  published(input: {
    title: string;
    dateLong: string;
    time: string;
    place: string;
  }): EncuentroNotice {
    return {
      title: `Nuevo encuentro: ${input.title}`,
      body: `${upperFirst(input.dateLong)}, ${input.time} · ${input.place}. Sumate a la lista.`,
    };
  },

  /** Al publicar un grupo de 2 o más fechas (un solo aviso por grupo). */
  publishedGroup(input: {
    title: string;
    count: number;
    firstDateLong: string;
    place: string;
  }): EncuentroNotice {
    return {
      title: `Nuevo encuentro: ${input.title}`,
      body: `${input.count} fechas desde el ${input.firstDateLong} · ${input.place}. Anotate en las que puedas.`,
    };
  },

  /** Recordatorio del día anterior a las 10:00. */
  reminder(input: {
    title: string;
    time: string;
    place: string;
    arrival: string | null;
  }): EncuentroNotice {
    const arrival = input.arrival ? ` Llegá a las ${input.arrival}.` : '';
    return {
      title: `Mañana: ${input.title}`,
      body: `${input.time} en ${input.place}.${arrival}`,
    };
  },

  /** Último llamado, 3 días antes a las 10:00. */
  lastCall(input: { title: string; weekdayDay: string; going: number }): EncuentroNotice {
    return {
      title: `${input.title}, el ${input.weekdayDay}`,
      body:
        input.going > 0
          ? `Ya hay ${input.going} en lista. ¿Te sumás?`
          : 'Todavía hay lugar. ¿Te sumás?',
    };
  },

  /** Cambio de fecha, hora o lugar (`fields` en cualquier orden, sin repetir). */
  change(input: {
    title: string;
    fields: ChangedField[];
    place: string;
    time: string;
    dateLong: string;
  }): EncuentroNotice {
    if (input.fields.length === 1) {
      const [field] = input.fields;
      if (field === 'lugar') {
        return {
          title: `Cambió el lugar: ${input.title}`,
          body: `Ahora es en ${input.place}.`,
        };
      }
      if (field === 'hora') {
        return {
          title: `Cambió la hora: ${input.title}`,
          body: `Ahora empieza a las ${input.time}.`,
        };
      }
      return {
        title: `Cambió la fecha: ${input.title}`,
        body: `Ahora es el ${input.dateLong}.`,
      };
    }
    return {
      title: `Cambiaron los datos: ${input.title}`,
      body: 'Revisá la fecha, la hora y el lugar.',
    };
  },

  /** Cancelación de una fecha. */
  cancelled(input: { title: string; dateLong: string }): EncuentroNotice {
    return {
      title: `Se canceló: ${input.title}`,
      body: `El encuentro del ${input.dateLong} no se hace.`,
    };
  },

  /** Quien estaba en la lista de espera y consiguió lugar. */
  promoted(input: { title: string; weekdayDay: string }): EncuentroNotice {
    return {
      title: '¡Conseguiste lugar!',
      body: `Se liberó un lugar en ${input.title} del ${input.weekdayDay}. Ya tenés tu lugar.`,
    };
  },
};

/** Qué cambió en un encuentro (como `ChangedField` de la API, en el orden fecha, hora, lugar). */
export type ChangedField = 'fecha' | 'hora' | 'lugar';

// ── Tarjetas del paso 7 ──

/** Lo que las tarjetas necesitan saber de afuera del formulario. */
export interface AvisoContext {
  /** El asistente está editando una fecha ya publicada. */
  editing: boolean;
  /** País ya escrito ("Argentina"), o null mientras no se sabe. */
  countryName: string | null;
  /** Lugar como lo lee el alumno ("" mientras falta). */
  placeLabel: string;
  /** Hora de inicio del encuentro (en un reservable, la del horario), "" mientras falta. */
  startTime: string;
  /**
   * El formulario como se abrió, solo al editar: con él la tarjeta de cambio muestra la variante que
   * realmente saldría (qué cambió entre esto y lo que se está escribiendo).
   */
  initial?: WizardForm | null;
}

export interface AvisoCard {
  key: AvisoKey;
  label: string;
  when: string;
  audience: string;
  destination: string;
  /** Texto automático (el que sale si no se cambia nada). */
  autoTitle: string;
  autoBody: string;
  titleField: PushTextField;
  bodyField: PushTextField;
  /** El admin abrió "Cambiar texto" (alguno de los dos campos tiene una cadena, aunque sea vacía). */
  custom: boolean;
  /** Lo que se va a mandar de verdad: el propio recortado o, si está vacío, el automático. */
  previewTitle: string;
  previewBody: string;
  /** Aclaraciones cortas, en orden. */
  notes: string[];
  /** Solo el último llamado y el cambio: cómo cambia su texto automático. */
  autoNote: string | null;
}

/**
 * Cuerpo automático del último llamado con anotados ("Ya hay 12 en lista. ¿Te sumás?"): cambia con cada
 * anotado. También reconoce la forma anterior ("Ya van 12. ¿Te sumás?"), por si quedó guardada como texto
 * propio antes del cambio a "en lista" (2026-12-07): al guardar vuelve al automático.
 */
const LAST_CALL_GOING_BODY = /^(Ya hay \d+ en lista|Ya van \d+)\. ¿Te sumás\?$/;

/**
 * Antes de mandar: un texto "propio" igual al automático vuelve a null. Así, abrir "Cambiar texto" sin cambiar
 * nada no congela el automático (el cuerpo del último llamado cambia con los anotados, y el de publicación
 * con el nombre, la fecha o el lugar si se editan después). No muta el form.
 */
export function withoutAutoTexts(
  form: WizardForm,
  ctx: Pick<AvisoContext, 'placeLabel' | 'startTime'>
): WizardForm {
  const out: WizardForm = { ...form };
  (Object.keys(AVISO_FIELDS) as AvisoKey[]).forEach((key) => {
    const fields = AVISO_FIELDS[key];
    // Cambio: el automático tiene 4 variantes y cualquiera de ellas cuenta como "el automático".
    const autos =
      key === 'change' ? changeNoticeVariants(form, ctx) : [autoNoticeFor(key, form, ctx)];
    const title = pushTextOrNull(form[fields.title]);
    const body = pushTextOrNull(form[fields.body]);
    if (autos.some((auto) => auto.title === title)) out[fields.title] = null;
    if (
      autos.some((auto) => auto.body === body) ||
      (key === 'lastCall' && body !== null && LAST_CALL_GOING_BODY.test(body))
    ) {
      out[fields.body] = null;
    }
  });
  return out;
}

/** El texto propio recortado si hay; si no, el automático. Título y cuerpo van por separado, como en la API. */
export function ownOrAuto(own: string | null, auto: string): string {
  return pushTextOrNull(own) ?? auto;
}

function sortedDates(dates: string[]): string[] {
  return [...new Set(dates.map((d) => d.replace(/\//g, '-')))].sort();
}

/**
 * Qué cambió entre el formulario como se abrió y el de ahora, con la misma regla que la API para armar
 * `fields` (`diffChangedFields`): la fecha, la hora, y el lugar (sede, nombre o dirección).
 */
export function pendingChangeFields(initial: WizardForm, form: WizardForm): ChangedField[] {
  const changed: ChangedField[] = [];
  const date = sortedDates(form.dates)[0];
  if (date !== undefined && date !== sortedDates(initial.dates)[0]) changed.push('fecha');
  if (form.startTime !== initial.startTime) changed.push('hora');
  const place = placeFields(form);
  const was = placeFields(initial);
  if (
    place.placeBranchId !== was.placeBranchId ||
    place.placeName !== was.placeName ||
    place.placeAddress !== was.placeAddress
  ) {
    changed.push('lugar');
  }
  return changed;
}

/** Las cuatro variantes del texto automático del cambio: lugar, hora, fecha y "los datos" (varios a la vez). */
export function changeNoticeVariants(
  form: WizardForm,
  ctx: Pick<AvisoContext, 'placeLabel' | 'startTime'>
): EncuentroNotice[] {
  const pending = COPY.avisos.pending;
  const first = sortedDates(form.dates)[0];
  const base = {
    title: form.title.trim() || COPY.preview.noTitle,
    place: ctx.placeLabel || pending.place,
    time: ctx.startTime ? displayTime(ctx.startTime) : pending.time,
    dateLong: first === undefined ? pending.date : longDateEs(first),
  };
  const variants: ChangedField[][] = [['lugar'], ['hora'], ['fecha'], ['fecha', 'hora', 'lugar']];
  return variants.map((fields) => ENCUENTRO_NOTICE_COPY.change({ ...base, fields }));
}

/**
 * Texto automático de cada aviso con lo que ya se cargó (con "por definir" donde todavía falta algo). El del
 * cambio es el de lo que cambió al guardar (si se edita y hay algo distinto) o, si no, el del lugar de ejemplo.
 */
export function autoNoticeFor(
  key: AvisoKey,
  form: WizardForm,
  ctx: Pick<AvisoContext, 'placeLabel' | 'startTime' | 'initial'>
): EncuentroNotice {
  const pending = COPY.avisos.pending;
  const title = form.title.trim() || COPY.preview.noTitle;
  const dates = sortedDates(form.dates);
  const first = dates[0];
  const place = ctx.placeLabel || pending.place;
  const time = ctx.startTime ? displayTime(ctx.startTime) : pending.time;

  if (key === 'publish') {
    if (dates.length >= 2 && first !== undefined) {
      return ENCUENTRO_NOTICE_COPY.publishedGroup({
        title,
        count: dates.length,
        firstDateLong: longDateEs(first),
        place,
      });
    }
    return ENCUENTRO_NOTICE_COPY.published({
      title,
      dateLong: first === undefined ? pending.date : longDateEs(first),
      time,
      place,
    });
  }
  if (key === 'reminder') {
    return ENCUENTRO_NOTICE_COPY.reminder({
      title,
      time,
      place,
      arrival: form.arrivalTime ? displayTime(form.arrivalTime) : null,
    });
  }
  if (key === 'change') {
    const fields = ctx.initial ? pendingChangeFields(ctx.initial, form) : [];
    return ENCUENTRO_NOTICE_COPY.change({
      title,
      fields: fields.length > 0 ? fields : ['lugar'],
      place,
      time,
      dateLong: first === undefined ? pending.date : longDateEs(first),
    });
  }
  if (key === 'cancelled') {
    return ENCUENTRO_NOTICE_COPY.cancelled({
      title,
      dateLong: first === undefined ? pending.date : longDateEs(first),
    });
  }
  const weekdayDay = first === undefined ? pending.date : weekdayDayEs(first);
  if (key === 'promoted') return ENCUENTRO_NOTICE_COPY.promoted({ title, weekdayDay });
  return ENCUENTRO_NOTICE_COPY.lastCall({ title, weekdayDay, going: 0 });
}

function whenLine(key: AvisoKey, first: string | undefined): string {
  const t = COPY.avisos;
  if (key === 'publish') return t.publish.when;
  if (key === 'change' || key === 'cancelled' || key === 'promoted') return t[key].when;
  const day =
    first === undefined
      ? null
      : upperFirst(
          longDateEs(key === 'lastCall' ? lastCallSendDate(first) : reminderSendDate(first))
        );
  return key === 'lastCall'
    ? t.lastCall.when(day, PUSH_LOCAL_TIME)
    : t.reminder.when(day, PUSH_LOCAL_TIME);
}

function audienceLine(key: AvisoKey, countryName: string | null): string {
  const t = COPY.avisos;
  if (key === 'reminder') return t.reminder.audience;
  if (key === 'change' || key === 'cancelled' || key === 'promoted') return t[key].audience;
  return t[key].audience(countryName);
}

/**
 * Una tarjeta por aviso con texto editable que sale para este formulario, en este orden: al publicar,
 * último llamado, recordatorio, cambio, cancelación y "conseguiste lugar" (ver `activeAvisos`). Vacía si no
 * sale ninguno.
 */
export function avisoCards(form: WizardForm, ctx: AvisoContext): AvisoCard[] {
  const t = COPY.avisos;
  const dates = sortedDates(form.dates);
  const first = dates[0];
  const many = dates.length >= 2;

  return activeAvisos(form, ctx.editing).map((key): AvisoCard => {
    const fields = AVISO_FIELDS[key];
    const auto = autoNoticeFor(key, form, ctx);
    const ownTitle = form[fields.title];
    const ownBody = form[fields.body];
    const notes: string[] = [];
    if (key === 'publish' && many) notes.push(t.publishManyDates);
    if (key === 'lastCall') {
      notes.push(t.lastCallNotSent);
      if (many) notes.push(t.manyDates, t.lastCallFew);
    }
    if (
      (key === 'reminder' || key === 'change' || key === 'cancelled' || key === 'promoted') &&
      many
    ) {
      notes.push(t.manyDates);
    }
    // Cambio, cancelación y "conseguiste lugar" salen cada vez que ocurre el hecho: no hay "si ya salió".
    if (ctx.editing && (key === 'lastCall' || key === 'reminder')) notes.push(t.editNote);

    return {
      key,
      label: t[key].label,
      when: whenLine(key, first),
      audience: audienceLine(key, ctx.countryName),
      destination: t.destination,
      autoTitle: auto.title,
      autoBody: auto.body,
      titleField: fields.title,
      bodyField: fields.body,
      custom: ownTitle !== null || ownBody !== null,
      previewTitle: ownOrAuto(ownTitle, auto.title),
      previewBody: ownOrAuto(ownBody, auto.body),
      notes,
      autoNote:
        key === 'lastCall' ? t.lastCallAutoNote : key === 'change' ? t.changeAutoNote : null,
    };
  });
}
