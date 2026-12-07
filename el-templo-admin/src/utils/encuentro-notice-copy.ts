/**
 * Avisos push de un encuentro, como los va a recibir el alumno (hotfix de textos de avisos, paso 7).
 *
 * RÉPLICA de `ENCUENTRO_NOTICE_COPY` (published, publishedGroup, lastCall, reminder) de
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
};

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
  /** Solo el último llamado: cómo cambia su texto automático. */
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
    const auto = autoNoticeFor(key, form, ctx);
    const title = pushTextOrNull(form[fields.title]);
    const body = pushTextOrNull(form[fields.body]);
    if (title === auto.title) out[fields.title] = null;
    if (
      body === auto.body ||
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

/** Texto automático de cada aviso con lo que ya se cargó (con "por definir" donde todavía falta algo). */
export function autoNoticeFor(
  key: AvisoKey,
  form: WizardForm,
  ctx: Pick<AvisoContext, 'placeLabel' | 'startTime'>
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
  return ENCUENTRO_NOTICE_COPY.lastCall({
    title,
    weekdayDay: first === undefined ? pending.date : weekdayDayEs(first),
    going: 0,
  });
}

function whenLine(key: AvisoKey, first: string | undefined): string {
  const t = COPY.avisos;
  if (key === 'publish') return t.publish.when;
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

/**
 * Una tarjeta por aviso con texto editable que sale para este formulario, en este orden: al publicar,
 * último llamado, recordatorio. Vacía si no sale ninguno.
 */
export function avisoCards(form: WizardForm, ctx: AvisoContext): AvisoCard[] {
  const t = COPY.avisos;
  const dates = sortedDates(form.dates);
  const first = dates[0];
  const many = dates.length >= 2;
  const keys: AvisoKey[] = [];
  if (!ctx.editing && form.notifyOnPublish) keys.push('publish');
  if (form.mode === 'asisto') keys.push('lastCall', 'reminder');

  return keys.map((key): AvisoCard => {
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
    if (key === 'reminder' && many) notes.push(t.manyDates);
    if (ctx.editing && key !== 'publish') notes.push(t.editNote);

    return {
      key,
      label: t[key].label,
      when: whenLine(key, first),
      audience: key === 'reminder' ? t.reminder.audience : t[key].audience(ctx.countryName),
      destination: t.destination,
      autoTitle: auto.title,
      autoBody: auto.body,
      titleField: fields.title,
      bodyField: fields.body,
      custom: ownTitle !== null || ownBody !== null,
      previewTitle: ownOrAuto(ownTitle, auto.title),
      previewBody: ownOrAuto(ownBody, auto.body),
      notes,
      autoNote: key === 'lastCall' ? t.lastCallAutoNote : null,
    };
  });
}
