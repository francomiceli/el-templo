/**
 * D-25 (fase 219): todos los textos del admin de encuentros viven acá. Los componentes y las reglas puras
 * (`utils/encuentro-wizard.ts`, `utils/encuentro-calendar.ts`) los importan; nada de texto suelto en una
 * plantilla. Origen: 219-UI-SPEC.md, "Copywriting Contract → Admin" y las pantallas 4 a 6. Lo que el
 * UI-SPEC marca [BORRADOR] está igual acá, a la espera de la revisión de Franco.
 *
 * Fase 221 (D-22, Propuesta 22): un encuentro es siempre para todas las sedes de su país. Textos nuevos
 * o cambiados, todos [BORRADOR]: `audience.help`, `audience.countryQuestion`, `countries`,
 * `publish.notifyOnPublishHelp`, `autoNotices.onPublish`, `autoNotices.lastCall`, `summary.missingCountry`,
 * `errors.country` y la pregunta del paso "Para quiénes".
 *
 * Hotfix de textos de avisos y borradores: `avisos`, `drafts`, `nav.saveDraft`, `errors.pushTitle` y
 * `errors.pushBody` son nuevos. Los textos automáticos de los avisos (lo que recibe el alumno) NO viven acá:
 * están replicados en `utils/encuentro-notice-copy.ts`.
 *
 * Los textos que ve el alumno (app y avisos) viven en la app y en la API; esto es solo del admin.
 * Las funciones reciben los datos YA formateados (fecha larga, lista corta, etc.).
 */

/** Un paso del riel: nombre, pregunta y ayuda debajo de la pregunta. */
export interface WizardStepCopy {
  label: string;
  question: string;
  help: string;
}

export const ENCUENTROS_ADMIN_COPY = {
  // ── Pestaña y calendario (pantalla 4) ──
  tab: 'Encuentros',
  tabIcon: 'celebration',
  title: 'Encuentros',
  calendarHelp:
    'Tocá un día para crear un encuentro ahí. Tocá uno existente para ver sus anotados o cancelar esa fecha.',
  newButton: 'Nuevo encuentro',
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  weekdaysShort: ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'],
  todaySuffix: ' hoy',
  legend: {
    single: 'Una fecha',
    group: 'Varias fechas',
    reservable: 'Reservable',
    cancelled: 'Cancelada',
  },
  loadError: 'No pudimos cargar los encuentros.',
  retry: 'Reintentar',

  // ── Panel lateral ──
  panel: {
    emptyHeader: 'Encuentros',
    empty: 'Elegí un encuentro del calendario para ver sus anotados.',
    upcomingTitle: 'Próximos 30 días',
    cancelledTag: 'Cancelada',
    ownAttendees: 'Esta fecha tiene sus propios anotados.',
    cancelNotice: 'Al cancelar se avisa a quienes están en lista.',
    readOnly: 'Solo gerencia crea y edita encuentros.',
    goingCounterLabel: 'anotados',
  },
  actions: {
    viewAttendees: 'Ver anotados',
    editDate: 'Editar esta fecha',
    addDates: 'Sumar fechas',
    cancelDate: 'Cancelar esta fecha',
  },

  // ── Paso a paso (pantalla 5) ──
  wizard: {
    kicker: 'NUEVO ENCUENTRO · SE VA ARMANDO MIENTRAS RESPONDÉS',
    editKicker: 'EDITAR ESTA FECHA',
    steps: [
      {
        label: 'Qué',
        question: '¿Cómo se llama y de qué se trata?',
        help: '',
      },
      {
        label: 'Cómo se anotan',
        question: '¿Cómo se anotan?',
        help: '',
      },
      {
        label: 'Cuándo',
        question: '¿Cuándo es?',
        help: 'Elegí una o más fechas, cualquier día de la semana.',
      },
      {
        label: 'Dónde',
        question: '¿Dónde es?',
        help: '',
      },
      {
        label: 'Para quiénes',
        question: '¿Para quiénes es?',
        // La ayuda de este paso depende del país: la dibuja el paso (`audience.help`).
        help: '',
      },
      {
        label: 'Portada',
        question: '¿Qué portada lleva?',
        help: '',
      },
      {
        label: 'Avisos y publicar',
        question: 'Avisos y publicar',
        help: 'Revisá la frase de arriba: es lo que vas a publicar.',
      },
    ] as WizardStepCopy[],
    readOnlyHelp: 'No se puede cambiar después de publicar.',
    stepDoneAria: 'Paso hecho',
    stepWarnAria: 'Paso con datos para completar',
  },

  // Paso 1
  fields: {
    title: 'Nombre del encuentro',
    titlePlaceholder: 'Ej: Fiesta de fin de año',
    description: 'De qué se trata',
    descriptionHelp: 'Lo lee el alumno en la página del encuentro',
    whatToBring: 'Qué llevar (opcional)',
    whatToBringPlaceholder: 'Ej: agua, zapatillas con agarre y abrigo liviano',
    linkToggle: 'Agregar un botón con un enlace',
    linkToggleHelp:
      'Por ejemplo, para comprar entradas. Aparece en el lugar del botón "Quiero ir", en la tarjeta y en la página del encuentro, cuando el alumno ya se anotó (o desde el principio, con «Reemplazar «Quiero ir» por este botón»).',
    linkPremiumToggle: 'Botón destacado',
    linkPremiumHelp:
      'Se ve oscuro, como la tarjeta de arriba de Mi Templo. Apagado se ve claro, con el borde terracota.',
    linkReplacesToggle: 'Reemplazar «Quiero ir» por este botón',
    linkReplacesHelp:
      'El alumno lo toca para abrir el enlace y queda anotado: suma el Aura como con «Quiero ir».',
    linkReplacesNeedsLink: 'Cargá el enlace y el texto del botón para usarla.',
    linkReplacesReservable:
      'No se usa en los encuentros con reserva: ahí el alumno se anota desde Reservas.',
    linkPreviewLabel: 'Así ve el botón el alumno cuando ya está anotado',
    linkDefaultLabel: 'Comprar entradas',
    link: 'Enlace',
    linkPlaceholder: 'https://',
    linkHelp:
      'El alumno lo ve como un botón en la página del encuentro. Tiene que empezar con https://',
    linkLabel: 'Texto del botón',
    linkLabelPlaceholder: 'Ej: Comprar entradas',
    linkLabelHelp: 'Si lo dejás vacío dice "Comprar entradas".',
  },

  // Paso 2
  signup: {
    asistoTitle: 'Con "Quiero ir"',
    asistoHelp: 'Un toque. Sirve para saber quién quiere venir y que los demás lo vean.',
    asistoIcon: 'front_hand',
    reservableTitle: 'Reservable',
    reservableHelp: 'Se anota desde Reservas, con plan o pase. Asistencia y Aura como una clase.',
    reservableIcon: 'event_available',
    hasCapacity: 'Tiene cupo',
    noCapacityHelp: 'Sin cupo: se anota quien quiera.',
    showGoingCount: 'Mostrar cuántos van',
    showGoingCountHelp: 'Si lo apagás, los alumnos ven las caras y «en lista», sin el número.',
    goingLabel: 'Texto del botón',
    goingLabelPlaceholder: 'Quiero ir',
    goingLabelHelp: 'Si lo dejás vacío dice «Quiero ir».',
    capacity: 'Lugares',
    capacityHelp:
      'Cuando se llena, los siguientes quedan en lista de espera y entran solos si alguien se baja.',
    auraTitle: 'Aura por anotarse',
    auraMinusAria: 'Restar un punto de Aura',
    auraPlusAria: 'Sumar un punto de Aura',
    auraHelpOn: 'Se suma al tocar "Quiero ir" y se retira si se da de baja. No se toma asistencia.',
    auraHelpOff: 'Este encuentro no da Aura.',
    schedule: 'Horario de Reservas',
    reservableNote:
      'El botón del alumno dice "Reservar" y lo lleva a Reservas. Pide plan o pase, y el cupo, la lista de espera, la asistencia y el Aura son los de ese horario. "Quiénes van" sale de las reservas.',
    sundayNote: 'Reservas no abre los domingos. Elegí otro día o hacelo con "Quiero ir".',
    schedulesLoadError: 'No pudimos cargar los horarios de Reservas.',
  },

  // Paso 3
  dates: {
    field: 'Fechas',
    pickAria: 'Elegir fechas',
    startsAt: 'Empieza',
    arrivalAt: 'Llegá a las (opcional)',
    sameTimeHelp:
      'La hora es la misma para todas las fechas del grupo. Para cambiar una sola está "Editar esta fecha".',
    reservableTimeHelp: 'La hora es la del horario elegido.',
    sundayAllowed: 'Los encuentros pueden ser en domingo.',
    maxReached: 'Llegaste al tope de 6 fechas. Más que eso es una actividad de Horarios.',
  },

  // Paso 4
  place: {
    sedeTitle: 'En una sede',
    sedeIcon: 'store',
    otherTitle: 'En otro lugar',
    otherHelp: 'Lo escribís a mano: una playa, un salón, una plaza.',
    otherIcon: 'park',
    branch: 'Sede',
    name: 'Lugar, como lo va a leer el alumno',
    namePlaceholder: 'Ej: Playa Varese',
    address: 'Dirección o punto de encuentro (opcional)',
    addressPlaceholder: 'Ej: bajada de Alem, junto al parador',
    writtenNotSede: 'Un lugar escrito no crea una sede.',
    reservableLocked: 'Es reservable: el lugar es la sede del horario elegido.',
  },

  // Paso 5
  audience: {
    whoCanJoin: 'Quién puede anotarse',
    activos: 'Solo alumnos activos',
    todos: 'Toda la comunidad',
    activosHelp: 'Alumnos con plan vigente.',
    todosHelp: 'También ex alumnos e invitados con cuenta.',
    countryQuestion: '¿En qué país?',
    /** Ayuda del paso 5. Sin país todavía habla del país del encuentro. */
    help(country: string | null): string {
      return country === null
        ? 'Lo ven los alumnos de todas las sedes del país del encuentro.'
        : `Lo ven los alumnos de todas las sedes de ${country}.`;
    },
  },

  /** Nombre de cada país que el panel sabe elegir. */
  countries: {
    AR: 'Argentina',
    ES: 'España',
  } as Record<string, string>,

  // Paso 6
  cover: {
    drawingTitle: 'Un dibujo de la casa',
    drawingIcon: 'palette',
    photoTitle: 'Una foto',
    photoIcon: 'photo_camera',
    upload: 'Subir foto',
    change: 'Cambiar foto',
    remove: 'Quitar foto',
    help: 'Se recorta al centro. Usá una foto horizontal, de 1200×640 o más.',
    tooBig: 'La foto pesa más de 5 MB. Elegí una más liviana.',
    uploadError: 'No pudimos subir la foto. Probá de nuevo.',
    uploadUnavailable: 'El almacenamiento de imágenes no está configurado.',
    badType: 'La foto tiene que ser PNG, JPG o WebP.',
    pageLabel: 'Portada de la página',
    cardLabel: 'Tarjeta en Mi Templo',
  },

  // Paso 7
  publish: {
    notifyOnPublish: 'Avisar al publicar',
    /** Debajo del interruptor de avisar al publicar. */
    notifyOnPublishHelp(country: string | null): string {
      return country === null
        ? 'Notificación a los alumnos de todas las sedes del país del encuentro.'
        : `Notificación a los alumnos de todas las sedes de ${country}.`;
    },
    autoTitle: 'Avisos que salen solos',
    previewTitle: 'Así se ve en Mi Templo',
    publishButton: 'Publicar encuentro',
    saveButton: 'Guardar cambios',
    missingTitle: 'Falta para publicar',
  },
  // Paso 7: una tarjeta por aviso con texto editable (hotfix de textos de avisos)
  avisos: {
    /** Título de la lista de avisos que no se editan (cambio, cancelación, lista de espera). */
    fixedTitle: 'Avisos automáticos que no se editan',
    /** Antes de la tarjeta de cada aviso. */
    sectionTitle: 'Avisos que salen solos',
    sectionHelp: 'Mirá qué le llega al alumno y cuándo. Podés cambiar el título y el texto.',
    destination: 'Al tocarla abre la página del encuentro en la app.',
    whenLabel: 'Cuándo sale',
    audienceLabel: 'A quién le llega',
    previewLabel: 'Así se ve en el celular',
    appName: 'El Templo',
    changeText: 'Cambiar texto',
    useAuto: 'Usar el texto automático',
    titleField: 'Título',
    bodyField: 'Texto',
    counter(n: number, max: number): string {
      return `${n}/${max}`;
    },
    /** Dentro de la tarjeta, mientras el texto es el automático. */
    isAuto: 'Texto automático',
    isCustom: 'Texto propio',
    /** Aclaración del último llamado: el automático cambia con los anotados, el propio no. */
    lastCallAutoNote:
      'El texto automático cambia según los anotados. Hoy dice "Todavía hay lugar. ¿Te sumás?" y, si ya hay anotados, "Ya hay N en lista. ¿Te sumás?". Un texto propio sale siempre igual.',
    /** Aclaración del cambio: el automático dice qué cambió, el propio sale siempre igual. */
    changeAutoNote:
      'El texto automático dice qué cambió: "Cambió el lugar", "Cambió la hora", "Cambió la fecha" o "Cambiaron los datos". Un texto propio sale siempre igual.',
    editNote: 'Si ya salió, el cambio no se aplica a ese aviso.',
    manyDates: 'Sale para cada fecha con este mismo texto.',
    lastCallFew: 'En un grupo de fechas, solo sale en las que tienen pocos anotados.',
    lastCallNotSent: 'No sale si el cupo está lleno ni si publicás menos de 48 h antes.',
    publishManyDates: 'Es un solo aviso para todas las fechas.',
    pending: {
      date: 'fecha por definir',
      time: 'hora por definir',
      place: 'lugar por definir',
    },
    publish: {
      label: 'Al publicar',
      short: 'Al publicar',
      when: 'En los 5 minutos siguientes a publicar',
      audience(country: string | null): string {
        return `Alumnos activos de todas las sedes de ${country ?? 'el país del encuentro'} con la app y las notificaciones de anuncios prendidas`;
      },
    },
    lastCall: {
      label: 'Último llamado',
      short: 'Último llamado',
      /** `dateLong` ya viene con mayúscula inicial ("Martes 8 de diciembre"). */
      when(dateLong: string | null, time: string): string {
        return dateLong === null
          ? `Tres días antes de la fecha, a las ${time}`
          : `${dateLong} a las ${time}`;
      },
      audience(country: string | null): string {
        return `Alumnos activos de todas las sedes de ${country ?? 'el país del encuentro'} con la app y las notificaciones de anuncios prendidas, que todavía no se anotaron`;
      },
    },
    reminder: {
      label: 'Recordatorio del día anterior',
      short: 'Recordatorio',
      when(dateLong: string | null, time: string): string {
        return dateLong === null
          ? `El día anterior a la fecha, a las ${time}`
          : `${dateLong} a las ${time}`;
      },
      audience: 'Quienes están en lista',
    },
    /** Los tres avisos que salen cada vez que ocurre el hecho (mig 0380): no tienen día fijo. */
    change: {
      label: 'Si cambia la fecha, la hora o el lugar',
      short: 'Cambio',
      when: 'Al guardar el cambio',
      audience: 'Quienes están en lista y en lista de espera',
    },
    cancelled: {
      label: 'Si se cancela una fecha',
      short: 'Cancelación',
      when: 'Al cancelarla',
      audience: 'Quienes están en lista y en lista de espera',
    },
    promoted: {
      label: 'Cuando alguien consigue lugar',
      short: 'Conseguiste lugar',
      when: 'Cuando se libera un lugar',
      audience: 'El primero de la lista de espera',
    },
  },
  autoNotices: {
    onPublish(country: string | null): string {
      return country === null
        ? 'Al publicar, a los alumnos de todas las sedes del país del encuentro'
        : `Al publicar, a los alumnos de todas las sedes de ${country}`;
    },
    onPublishMany: ' (un solo aviso para todas las fechas)',
    reminder: 'El día anterior, a quienes están en lista',
    reminderReservable: 'Recordatorio: lo manda Reservas, no se duplica',
    change:
      'Si cambia la fecha, la hora o el lugar, o si se cancela: a quienes se anotaron a esa fecha',
    lastCall: 'Último llamado unos días antes, a quienes no se anotaron',
    lastCallMany: ' (por fecha, solo si tiene pocos anotados)',
    lastCallReservable: 'Último llamado: no se manda en un reservable',
    gotSpot: '"Conseguiste lugar" a quien sale de la lista de espera',
  },

  // Réplica de la tarjeta y de la portada de la app (EncuentroCardPreview)
  preview: {
    kicker: 'Próximo encuentro',
    noTitle: 'Nombre del encuentro',
    noDate: 'Falta la fecha',
    attend: 'Quiero ir',
    seeAllInfo: 'Ver toda la información',
    linkNote: 'Cuando el alumno se anota, en el lugar de "Quiero ir" aparece este botón:',
  },

  // Navegación
  nav: {
    exit: 'Salir',
    back: 'Atrás',
    next: 'Siguiente',
    saveDraft: 'Guardar borrador',
  },

  // Borradores del asistente (guardados en el servidor, los ve cualquier owner o admin)
  drafts: {
    title: 'Borradores',
    help: 'Encuentros que quedaron a medias. Tocá uno para seguir donde lo dejaste.',
    noName: 'Sin nombre',
    savedLine(date: string, by: string | null): string {
      return by ? `Guardado el ${date} por ${by}` : `Guardado el ${date}`;
    },
    deleteAria(name: string): string {
      return `Borrar el borrador ${name}`;
    },
    deleteTitle: 'Borrar borrador',
    deleteMessage: '¿Borrar este borrador? No se puede deshacer.',
    deleteOk: 'Borrar',
    deleteBack: 'Volver',
    saved: 'Borrador guardado',
    deleted: 'Borrador borrado.',
    saveError: 'No pudimos guardar el borrador.',
    deleteError: 'No pudimos borrar el borrador.',
    loadError: 'No pudimos cargar los borradores.',
    openError: 'No pudimos abrir el borrador.',
    /** Si el borrador ya no existe (alguien lo borró o lo publicó). */
    gone: 'Ese borrador ya no existe.',
  },

  // Frase que se va armando
  summary: {
    missingName: 'Falta el nombre',
    missingDate: 'falta la fecha',
    missingTime: 'falta la hora',
    missingPlace: 'falta el lugar',
    missingCountry: 'falta el país',
    missingCapacity: 'falta el cupo',
    missingSchedule: 'falta el horario',
    forPrefix: 'Para ',
    audienceActivos: 'alumnos activos',
    audienceTodos: 'toda la comunidad',
    noCapacity: 'Sin cupo',
    reservableSentence:
      'Se anotan por Reservas, con plan o pase: el cupo, la asistencia y el Aura son los de ese horario.',
  },

  // Errores de validación por paso
  errors: {
    name: 'Falta el nombre.',
    description: 'Contá de qué se trata.',
    date: 'Elegí al menos una fecha.',
    startTime: 'Falta la hora de inicio.',
    arrivalBeforeStart: 'La hora de llegada tiene que ser antes de la de inicio.',
    sede: 'Elegí la sede del encuentro.',
    placeName: 'Escribí el lugar.',
    country: 'Elegí el país.',
    schedule: 'Elegí el horario de Reservas.',
    capacity: 'El cupo tiene que ser de al menos 1.',
    linkUrl: 'El enlace tiene que ser una dirección que empiece con https://',
    linkLabel: 'El texto del botón puede tener hasta 40 letras.',
    goingLabel: 'El texto del botón de anotarse puede tener hasta 40 letras.',
    photo: 'Subí una foto o elegí un dibujo.',
    /** Un texto propio de aviso que se pasa del máximo (bloquea publicar y guardar hasta acortarlo). */
    pushTitle(label: string, max: number): string {
      return `${label}: el título puede tener hasta ${max} letras.`;
    },
    pushBody(label: string, max: number): string {
      return `${label}: el texto puede tener hasta ${max} letras.`;
    },
  },

  // Resultado de publicar y guardar
  saved: 'Cambios guardados.',
  cancelled: 'Encuentro cancelado.',
  datesAdded: 'Fechas sumadas.',
  saveError: 'No pudimos guardar los cambios.',
  cancelError: 'No pudimos cancelar el encuentro.',

  // Anotados de una fecha (pantalla 6)
  attendees: {
    help: 'Gerencia ve a todos los anotados, también a los que están ocultos para sus compañeros.',
    goingTitle: 'Anotados',
    waitlistTitle: 'Lista de espera',
    colName: 'Nombre',
    colBranch: 'Sede',
    colSigned: 'Se anotó',
    colPosition: 'Puesto',
    hiddenTooltip: 'Oculto para sus compañeros',
    empty: 'Todavía no se anotó nadie.',
    close: 'Cerrar',
    loadError: 'No pudimos cargar los anotados.',
  },

  // Confirmaciones
  confirm: {
    cancelOk: 'Cancelar esta fecha',
    cancelBack: 'Volver',
    leaveTitle: '¿Salir sin publicar?',
    leaveMessage: 'Se pierde lo que cargaste.',
    leaveOk: 'Salir',
    leaveBack: 'Seguir editando',
  },

  // ── Funciones con parámetros ──

  /** "Publicado: ya está en el calendario." / "Publicado: 3 fechas en el calendario." */
  publishedMessage(n: number): string {
    return n <= 1
      ? 'Publicado: ya está en el calendario.'
      : `Publicado: ${n} fechas en el calendario.`;
  },

  /** `detail` es el mensaje del servidor; si ya trae punto final no se duplica. */
  publishError(detail: string): string {
    return `No pudimos publicar el encuentro: ${detail.trim().replace(/[.\s]+$/, '')}.`;
  },

  /** Error al guardar una edición con el mensaje del servidor. */
  saveErrorDetail(detail: string): string {
    return `No pudimos guardar los cambios: ${detail.trim().replace(/[.\s]+$/, '')}.`;
  },

  cancelConfirmTitle(dateLong: string): string {
    return `¿Cancelar el encuentro del ${dateLong}?`;
  },

  /** La segunda frase ("Las otras fechas siguen en pie.") solo si el grupo tiene más fechas. */
  cancelConfirmMessage(n: number, hasGroup: boolean): string {
    const first =
      n <= 0
        ? 'Nadie se anotó todavía, así que no se avisa a nadie.'
        : n === 1
          ? 'Se avisa a quien está en lista.'
          : `Se avisa a los ${n} que están en lista.`;
    return hasGroup ? `${first} Las otras fechas siguen en pie.` : first;
  },

  /** Reservable: no hay avisos propios (las personas están en Reservas), así que no se promete ninguno. */
  cancelConfirmMessageReservable(hasGroup: boolean): string {
    const first = 'Desde acá no se avisa a nadie: las reservas de ese horario viven en Reservas.';
    return hasGroup ? `${first} Las otras fechas siguen en pie.` : first;
  },

  /** Renglón chico del contador del panel: "+4 en espera". */
  waitlistCaption(n: number): string {
    return `+${n} en espera`;
  },

  /**
   * Debajo del selector de fechas. 1 fecha: "Cae sábado 19 de diciembre." (+ nota del domingo). 2 o más:
   * "3 fechas: sáb 5 dic · sáb 12 dic · sáb 19 dic. Cada fecha es un encuentro aparte…" (+ tope de 6).
   */
  datesHelp(parts: {
    count: number;
    dateLong: string;
    shortList: string;
    isSunday: boolean;
    atMax: boolean;
  }): string {
    const out: string[] = [];
    if (parts.count === 1) {
      out.push(`Cae ${parts.dateLong}.`);
      if (parts.isSunday) out.push(ENCUENTROS_ADMIN_COPY.dates.sundayAllowed);
    } else if (parts.count >= 2) {
      out.push(
        `${parts.count} fechas: ${parts.shortList}. Cada fecha es un encuentro aparte: tiene sus anotados y se cancela sola.`
      );
    }
    if (parts.atMax) out.push(ENCUENTROS_ADMIN_COPY.dates.maxReached);
    return out.join(' ');
  },

  /** Ayuda del paso 3 en un reservable: "Solo los viernes, el día del horario elegido." */
  onlyWeekdayHelp(weekdayPlural: string): string {
    return `Solo los ${weekdayPlural}, el día del horario elegido.`;
  },

  /** Nota al quitar una fecha que no cae el día del horario. */
  removedDateNote(dateLong: string, weekday: string): string {
    return `Quitamos el ${dateLong}: no cae ${weekday}, el día del horario.`;
  },

  capacityTooLow(n: number): string {
    return `Ya hay ${n} anotados: el cupo no puede ser menor.`;
  },

  /** Botón de "Sumar fechas": "Sumar 2 fechas" / "Sumar 1 fecha". */
  addDatesLabel(n: number): string {
    return `Sumar ${n} ${n === 1 ? 'fecha' : 'fechas'}`;
  },

  /** En vez de "Avisar al publicar" cuando se edita una fecha. */
  editNoticeHelp(n: number): string {
    return n <= 0
      ? 'Si cambiás la fecha, la hora o el lugar, avisamos a quienes se anoten en esta fecha.'
      : `Si cambiás la fecha, la hora o el lugar, avisamos a los ${n} anotados de esta fecha.`;
  },

  /** Día vacío del calendario que abre el paso a paso con esa fecha. */
  createOnDayAria(dateLong: string): string {
    return `Crear un encuentro el ${dateLong}`;
  },

  /** Barra del calendario para lectores de pantalla: "19:00 Fiesta, 14/20, cancelada". */
  barAria(label: string, counter: string, cancelled: boolean): string {
    return cancelled ? `${label}, ${counter}, cancelada` : `${label}, ${counter}`;
  },

  calendarAria: 'Calendario de encuentros',

  removeDateAria(dateLong: string): string {
    return `Quitar el ${dateLong}`;
  },

  /** Tablas del panel y de los anotados: "Anotados (14)". */
  countedTitle(title: string, n: number): string {
    return `${title} (${n})`;
  },

  /** Etiqueta de la tarjeta cuando el encuentro tiene varias fechas: "3 fechas". */
  datesCountLabel(n: number): string {
    return `${n} fechas`;
  },

  /** Segundo renglón del contador de la vista previa cuando hay cupo: "Cupo de 20 lugares". */
  capacityLine(n: number): string {
    return `Cupo de ${n} lugares`;
  },

  /** Título del diálogo de anotados: "Fiesta de fin de año · sáb 19 dic". */
  attendeesDialogTitle(title: string, dateShort: string): string {
    return `${title} · ${dateShort}`;
  },

  /** "1.º" de la lista de espera. */
  positionLabel(n: number): string {
    return `${n}.º`;
  },
};
