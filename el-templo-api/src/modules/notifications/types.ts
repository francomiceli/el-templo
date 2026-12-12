// Fase 193 (D-01): destino curado compartido, ver modules/communications/destinations.ts
import type { Destination } from "../communications";

// ── Notification Types ──────────────────────────────────────────────────────

export type NotificationCategory =
  | "entrenamiento"
  | "programas"
  | "motivacion"
  | "anuncios"
  | "planes"
  | "referidos"
  | "regalos_aura";

export type NotificationStatus = "pending" | "sent" | "failed";

export type DevicePlatform = "android" | "ios";

export const NOTIFICATION_CATEGORIES = [
  "entrenamiento",
  "programas",
  "motivacion",
  "anuncios",
  "planes",
  "referidos",
  "regalos_aura",
] as const;

// ── Service Inputs ──────────────────────────────────────────────────────────

export interface QueueNotificationInput {
  userId: number;
  templateKey: string;
  scheduledAt?: Date;
  titleOverride?: string;
  bodyOverride?: string;
  routeOverride?: string;
  /**
   * Fase 180 (D-20/D-24): permite encolar SIN que el usuario tenga un device
   * token registrado. Default `false` — sin esta bandera, `queueNotification`
   * descarta el enqueue (ver el guard homónimo en service.ts) porque el
   * procesador solo podría marcar la fila 'failed'. Existe SOLO para
   * notificaciones que tienen un canal alternativo garantizado (hoy: el
   * recordatorio de sesión de prueba, que cae a email en `processQueue`).
   * Sin esa condición, encolar sin device token es ruido que ahoga los
   * errores reales de FCM.
   */
  allowWithoutDeviceToken?: boolean;
  /**
   * Fix "recordatorio de clase" (2026-09-24): vincula la fila encolada a la
   * reserva que la originó. Único consumidor hoy: el job `class_reminder`
   * (jobs/notification-cron.ts) — lo usa para dedupe robusto (una reserva,
   * un recordatorio, sobrevive a que el cron de 5 min la vuelva a ver en el
   * próximo tick) y para que `pending_notifications` conserve de qué reserva
   * salió. El resto de los templates no lo pasa y la columna queda NULL.
   */
  bookingId?: number;
}

export interface QueueAdHocInput {
  userId: number;
  title: string;
  body: string;
  category: NotificationCategory;
  route?: string;
  /**
   * Fase 193 (D-01/D-04/D-05): destino curado, validado por el caller
   * (`validateDestination`) antes de llegar acá. Cuando viene presente,
   * `queueAdHocNotification` deriva `route` con `fallbackRouteFor(destination)`
   * — ese valor GANA sobre el parámetro `route` de arriba, que solo aplica a
   * callers viejos que todavía no migraron a destino (ej.
   * `jobs/tenure-milestones.ts`). Persistido en `destinationType`/
   * `destinationSection`/`whatsappText`.
   */
  destination?: Destination;
  /**
   * Fase 219 (Hallazgo 1 del PATTERNS): ruta exacta que gana sobre la derivada de
   * `destination`. Se usa con destino `mi_templo`: la app vieja abre Mi Templo y
   * la nueva abre la página del encuentro. Solo la pasa código del servidor.
   */
  routeOverride?: string;
  scheduledAt?: Date;
  /**
   * Fase 215 (D-17/D-18): tipo de aviso para la bandeja (ej. `aura_gift`).
   * Sin él, el tipo es la categoría del aviso.
   */
  inboxKind?: string;
  /**
   * Fase 215: id de lo que originó el aviso (ej. el regalo de Aura). Con
   * `inboxRefId` la clave anti-duplicado de la bandeja es por referencia, no
   * por texto.
   */
  inboxRefId?: number;
  /**
   * Fase 215 (#30): con la preferencia de la categoría apagada NO hay push, pero
   * el aviso igual queda en la bandeja. Sin esta bandera, una preferencia
   * apagada descarta el aviso entero (comportamiento de siempre).
   */
  keepInInboxWhenMuted?: boolean;
}

// ── Segment Transition Types ────────────────────────────────────────────────

export interface SegmentTransition {
  userId: number;
  oldSegment: string | null;
  newSegment: string;
}

/**
 * Maps Attendance-label transition patterns to notification template keys.
 * Transition key format: `{from}_to_{to}` or `any_to_{to}` for catch-all.
 *
 * Phase 136 (D-10): the trigger states were rewired to the new Attendance
 * bands (optima/regular/alerta/ausente) while PRESERVING the original
 * template_key values (and therefore the copy in TEMPLATE_SEEDS) untouched.
 */
export const SEGMENT_TRANSITION_TEMPLATES: Record<string, string> = {
  any_to_alerta: "segment_transition_en_riesgo",
  alerta_to_ausente: "segment_transition_ghost",
  recovery_to_active: "segment_transition_recovery",
  any_to_optima: "segment_transition_espartano",
};

// ── Template Seed Data ──────────────────────────────────────────────────────

/**
 * Fase 213 (D-12): templateKey del push "¿Estiraste?" que dispara el job de
 * estiramiento post-clase (plan 07). Lo comparten el seed y el job.
 */
export const STRETCH_FOLLOWUP_TEMPLATE_KEY = "stretch_followup";

export interface TemplateSeed {
  templateKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  titleFemale: string;
  bodyFemale: string;
  route: string;
  /**
   * `false` = la plantilla nace apagada (`is_enabled = 0`). Solo afecta el
   * primer INSERT: `INSERT IGNORE` nunca pisa lo que el admin haya prendido.
   * Ausente o `true` = nace prendida (comportamiento de siempre).
   */
  enabledAtSeed?: boolean;
}

export const TEMPLATE_SEEDS: TemplateSeed[] = [
  {
    templateKey: "segment_transition_en_riesgo",
    category: "motivacion",
    title: "Tu práctica te espera",
    body: "Hace un tiempo que no entrenás. Tu cuerpo sigue listo.",
    titleFemale: "Tu práctica te espera",
    bodyFemale: "Hace un tiempo que no entrenás. Tu cuerpo sigue listo.",
    route: "/mi-templo",
  },
  {
    templateKey: "segment_transition_ghost",
    category: "motivacion",
    title: "El Templo no cierra",
    body: "Tu cuerpo sigue siendo tu templo. El único paso que falta es el primero.",
    titleFemale: "El Templo no cierra",
    bodyFemale:
      "Tu cuerpo sigue siendo tu templo. El único paso que falta es el primero.",
    route: "/mi-templo",
  },
  {
    templateKey: "segment_transition_recovery",
    category: "motivacion",
    title: "¡Bienvenido de vuelta!",
    body: "Volver es más difícil que seguir. Por eso vale más.",
    titleFemale: "¡Bienvenida de vuelta!",
    bodyFemale: "Volver es más difícil que seguir. Por eso vale más.",
    route: "/mi-templo",
  },
  {
    templateKey: "segment_transition_espartano",
    category: "motivacion",
    title: "¡Semana increíble!",
    body: "No necesitás aplausos. Tu cuerpo ya sabe.",
    titleFemale: "¡Semana increíble!",
    bodyFemale: "No necesitás aplausos. Tu cuerpo ya sabe.",
    route: "/mi-templo",
  },
  {
    templateKey: "ghost_monthly_reattempt",
    category: "motivacion",
    title: "Sin prisa, sin pausa",
    body: "No es un camino largo. Es un día. Hoy.",
    titleFemale: "Sin prisa, sin pausa",
    bodyFemale: "No es un camino largo. Es un día. Hoy.",
    route: "/mi-templo",
  },
  {
    templateKey: "morning_energy",
    category: "entrenamiento",
    title: "¿Cómo arrancás hoy?",
    body: "Registrá tu energía antes de entrenar. Tu cuerpo tiene algo para decirte.",
    titleFemale: "¿Cómo arrancás hoy?",
    bodyFemale:
      "Registra tu energia antes de entrenar. Tu cuerpo tiene algo para decirte.",
    route: "/mi-templo",
  },
  {
    templateKey: "post_session_soreness",
    category: "entrenamiento",
    title: "Tu cuerpo habla",
    body: "Registrá cómo te sentís después de la sesión.",
    titleFemale: "Tu cuerpo habla",
    bodyFemale: "Registra como te sentis despues de la sesion.",
    route: "/mi-templo",
  },
  {
    // Fase 227 (D-03): ya no se envía; queda para mostrar los avisos viejos de la bandeja.
    templateKey: "weekly_summary",
    category: "entrenamiento",
    title: "Tu resumen semanal",
    body: "Mirá lo que tu constancia construyó esta semana.",
    titleFemale: "Tu resumen semanal",
    bodyFemale: "Mira lo que tu constancia construyo esta semana.",
    route: "/mi-templo",
  },
  {
    templateKey: "program_enrollment",
    category: "programas",
    title: "¡Programa activado!",
    body: "Tu programa fue activado. Entrá para ver tu plan semanal.",
    titleFemale: "¡Programa activado!",
    bodyFemale: "Tu programa fue activado. Entra para ver tu plan semanal.",
    route: "/mi-camino",
  },
  {
    templateKey: "program_week_unlock",
    category: "programas",
    title: "Nueva semana desbloqueada",
    body: "Avanzaste a una nueva semana en tu programa. ¡A por ella!",
    titleFemale: "Nueva semana desbloqueada",
    bodyFemale: "Avanzaste a una nueva semana en tu programa. A por ella!",
    route: "/mi-camino",
  },
  {
    templateKey: "program_renewal_warning",
    category: "programas",
    title: "Tu programa está por vencer",
    body: "Te quedan 7 días de programa. Hablá con tu coach para renovar.",
    titleFemale: "Tu programa está por vencer",
    bodyFemale:
      "Te quedan 7 dias de programa. Habla con tu coach para renovar.",
    route: "/mi-camino",
  },
  {
    templateKey: "waitlist_promoted",
    category: "entrenamiento",
    title: "¡Se liberó tu lugar!",
    body: "Pasaste de la lista de espera a una reserva confirmada. Te esperamos.",
    titleFemale: "¡Se liberó tu lugar!",
    bodyFemale:
      "Pasaste de la lista de espera a una reserva confirmada. Te esperamos.",
    route: "/reservas",
  },
  {
    templateKey: "plan_renewal_warning_7d",
    category: "planes",
    title: "Renová tu membresía",
    body: "Tu membresía vence en 7 días. Escribinos por WhatsApp para renovarla 💪",
    titleFemale: "Renova tu membresia",
    bodyFemale:
      "Tu membresia vence en 7 dias. Escribinos por WhatsApp para renovarla.",
    route: "/reservas",
  },
  {
    templateKey: "plan_renewal_warning_3d",
    category: "planes",
    title: "Renová tu membresía",
    body: "Tu membresía vence en 3 días. Renovala por WhatsApp y no pierdas tu lugar.",
    titleFemale: "Renova tu membresia",
    bodyFemale:
      "Tu membresia vence en 3 dias. Renovala por WhatsApp y no pierdas tu lugar.",
    route: "/reservas",
  },
  {
    templateKey: "plan_renewal_warning_expired",
    category: "planes",
    title: "Renová tu membresía",
    body: "Tu membresía venció. Renovala por WhatsApp para seguir entrenando.",
    titleFemale: "Renova tu membresia",
    bodyFemale:
      "Tu membresia vencio. Renovala por WhatsApp para seguir entrenando.",
    route: "/reservas",
  },
  {
    templateKey: "referral_link_activated",
    category: "referidos",
    // Fase 194 D-26 (migración 0261): copy de invitaciones. La ruta sigue siendo
    // `/mis-referidos` a propósito: las builds de tienda ≤1.8.1 no tienen
    // `/mis-invitados` y en la 1.8.2 la ruta vieja es un alias que redirige.
    title: "¡Tu invitado se sumó!",
    body: "{Nombre} pagó su primer plan. Ya tenés tu descuento por invitación activo.",
    titleFemale: "¡Tu invitada se sumó!",
    bodyFemale:
      "{Nombre} pagó su primer plan. Ya tenés tu descuento por invitación activo.",
    route: "/mis-referidos",
  },
  {
    // Fase 180 (D-20/D-24): recordatorio ~24h antes de la sesión de prueba
    // reservada (anti no-show). El título/body de acá son el fallback
    // genérico del seed — reserveTrialSelfService encola con bodyOverride
    // (día/hora/sede) en la práctica, pero el seed necesita copy válido.
    templateKey: "trial_session_reminder",
    category: "anuncios",
    title: "Mañana entrenás con nosotros",
    body: "Tu sesión de prueba es mañana. Llegá 10 minutos antes para que te recibamos bien.",
    titleFemale: "Mañana entrenás con nosotros",
    bodyFemale:
      "Tu sesion de prueba es mañana. Llega 10 minutos antes para que te recibamos bien.",
    route: "/reservas",
  },
  {
    // Fix "recordatorio de clase" (2026-09-24, decisión de Franco): reemplaza
    // a `morning_energy` para quien YA tiene una reserva anticipada para hoy
    // (turno mañana: 30 min antes; turno tarde: 60 min antes — ver
    // CLASS_REMINDER_MINUTES_MORNING/AFTERNOON en jobs/notification-cron.ts).
    // El título/body de acá son el fallback genérico del seed — el job
    // SIEMPRE encola con `titleOverride` (hora exacta + minutos de
    // anticipación, mismo mecanismo de bodyOverride/titleOverride que ya usa
    // `trial_session_reminder`, sin motor de variables nuevo). El body NO
    // menciona el check-in de energía a propósito: sale aunque el socio ya
    // haya registrado la suya hoy, y sonar a reclamo sería un bug de copy.
    templateKey: "class_reminder",
    category: "entrenamiento",
    title: "Tu clase arranca pronto",
    body: "Te esperamos. Si podés, registrá cómo llegás antes de entrenar.",
    titleFemale: "Tu clase arranca pronto",
    bodyFemale:
      "Te esperamos. Si podes, registra como llegas antes de entrenar.",
    route: "/reservas",
  },
  {
    // Planes (2026-10-28): aviso al socio cuando el staff le carga una membresía
    // (alta, cambio de plan o renovación anticipada). `notifyMemberPlanLoaded`
    // encola SIEMPRE con titleOverride/bodyOverride (nombre del plan + fechas), el
    // copy de acá es el fallback del seed.
    templateKey: "plan_loaded",
    category: "planes",
    title: "Tu plan ya está cargado",
    body: "Ya cargamos tu membresía. Tocá para verla.",
    titleFemale: "Tu plan ya está cargado",
    bodyFemale: "Ya cargamos tu membresía. Tocá para verla.",
    route: "/planes",
  },
  {
    // Fase 213 (D-12): push de estiramiento post-clase. El texto se edita
    // desde Comunicaciones: el job NO pasa `titleOverride` ni `bodyOverride`.
    // El destino es la sección curada `estirar` (`/training/estirar?from=push`),
    // que sobrevive a la edición porque el PUT deriva `route` del destino.
    //
    // Decisión del planificador: NACE APAGADA (`enabledAtSeed: false`). Los
    // builds de tiendas sin el player no conocen la sección ni la ruta y el
    // toque terminaría en la página de 404. Franco la prende desde
    // Comunicaciones cuando el build con el player esté publicado (anotar la
    // fecha: mueve el experimento D-16). Con la plantilla apagada el job guarda
    // `push_decision = 'plantilla_apagada'` y la card sigue ofreciendo (D-11).
    templateKey: STRETCH_FOLLOWUP_TEMPLATE_KEY,
    category: "entrenamiento",
    title: "¿Estás para un stretch?",
    body: "Unos minutos para aflojar lo que trabajaste hoy. Tocá y arrancamos.",
    titleFemale: "¿Estás para un stretch?",
    bodyFemale:
      "Unos minutos para aflojar lo que trabajaste hoy. Tocá y arrancamos.",
    route: "/training/estirar?from=push",
    enabledAtSeed: false,
  },
];

// ── Fase 219: textos de los avisos de encuentros (D-21, UI-SPEC) ──
//
// [BORRADOR] Franco puede cambiar estos textos acá sin tocar lógica. Reciben
// strings ya formateados (fecha larga, hora, lugar) y devuelven título y cuerpo.
// Nunca llevan nombres de otros alumnos (T-219-07) ni "evento"/"ranking" (D-25).

export interface EncuentroNotice {
  title: string;
  body: string;
}

function upperFirst(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1);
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
    const arrival = input.arrival ? ` Llegá a las ${input.arrival}.` : "";
    return {
      title: `Mañana: ${input.title}`,
      body: `${input.time} en ${input.place}.${arrival}`,
    };
  },

  /** Cambio de fecha, hora o lugar (`fields` en cualquier orden, sin repetir). */
  change(input: {
    title: string;
    fields: Array<"fecha" | "hora" | "lugar">;
    place: string;
    time: string;
    dateLong: string;
  }): EncuentroNotice {
    if (input.fields.length === 1) {
      const [field] = input.fields;
      if (field === "lugar") {
        return {
          title: `Cambió el lugar: ${input.title}`,
          body: `Ahora es en ${input.place}.`,
        };
      }
      if (field === "hora") {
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
      body: "Revisá la fecha, la hora y el lugar.",
    };
  },

  /** Cancelación de una fecha. */
  cancelled(input: { title: string; dateLong: string }): EncuentroNotice {
    return {
      title: `Se canceló: ${input.title}`,
      body: `El encuentro del ${input.dateLong} no se hace.`,
    };
  },

  /** Último llamado, 3 días antes a las 10:00. */
  lastCall(input: {
    title: string;
    weekdayDay: string;
    going: number;
  }): EncuentroNotice {
    return {
      title: `${input.title}, el ${input.weekdayDay}`,
      body:
        input.going > 0
          ? `Ya hay ${input.going} en lista. ¿Te sumás?`
          : "Todavía hay lugar. ¿Te sumás?",
    };
  },

  /** Quien estaba en la lista de espera y consiguió lugar. */
  promoted(input: { title: string; weekdayDay: string }): EncuentroNotice {
    return {
      title: "¡Conseguiste lugar!",
      body: `Se liberó un lugar en ${input.title} del ${input.weekdayDay}. Ya tenés tu lugar.`,
    };
  },
};

// ── Fase 221: aviso del lunes a quienes llegaron al Olimpo (D-19, D-20) ──
//
// [BORRADOR] texto del UI-SPEC (Propuesta 13), Franco puede cambiarlo acá sin
// tocar lógica. No nombra a nadie, no promete premios, no dice cuánto faltó y
// no usa la palabra prohibida. Recibe solo dos números.

export const OLIMPO_NOTICE_COPY = {
  /** Lunes: el puesto con el que cerró la semana entre todas las sedes del país. */
  weekly(input: { rank: number; aura: number }): EncuentroNotice {
    return {
      title: "Llegaste al Olimpo",
      body: `Terminaste la semana en el puesto ${input.rank} entre todas las sedes, con ${input.aura} de Aura. Mirá cómo quedó.`,
    };
  },
};
