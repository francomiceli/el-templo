/**
 * D-25: los textos que ve quien usa los encuentros van acá, en un solo lugar. Los marcados
 * [BORRADOR] son propuestas del UI-SPEC de la fase 219 que Franco todavía no confirmó.
 *
 * Vocabulario (D-15 del milestone): siempre "encuentro", sin las palabras prohibidas por el milestone.
 * Los textos con parámetros son funciones puras (con test en `encuentro-view.test.ts`).
 */

export const ENCUENTROS_COPY = {
  // Tarjeta de Mi Templo
  kicker: 'Próximo encuentro',
  loadingCard: 'Cargando el próximo encuentro',

  // Texto subrayado de la tarjeta, bajo los datos: abre la página del encuentro
  seeAllInfo: 'Ver toda la información',

  // Botones y estados
  // Palabra del botón de anotarse por defecto: el admin puede escribir otra por encuentro (`goingLabel`).
  attend: 'Quiero ir',
  // Botón ya anotado (la cortina salvia): con Aura "Sumaste ✦N", sin Aura "Te sumaste"
  joinedWithAura: 'Sumaste',
  joined: 'Te sumaste',
  waitlistCard: 'Lista de espera',
  waitlistPage: 'Anotarme en la lista de espera',
  going: 'En lista',
  reserve: 'Reservar',
  reserved: 'Reservado',
  seeInReservas: 'Ver en Reservas',
  leave: 'Darme de baja',
  leaveWaitlist: 'Salir de la lista',

  // Notas bajo los botones
  waitlistNote: 'Si alguien se baja, entra el primero de la lista y le avisamos.',
  reserveNote: 'Te lleva a Reservas, con el horario ya ubicado.',

  // Estados sin botón
  startedNote: 'Este encuentro ya empezó.', // [BORRADOR]
  notAllowedNote: 'Este encuentro es solo con plan activo.', // [BORRADOR]
  cancelledNote: 'Este encuentro se canceló.',

  // Datos de la página
  arriveAt: 'Llegá a las',
  howToGet: 'Cómo llegar',
  about: 'De qué se trata',
  whatToBring: 'Qué llevar',
  // Enlace externo de la página del encuentro (texto del botón si el admin no escribió uno)
  linkButtonDefault: 'Comprar entradas',
  // Lo que acompaña al número de anotados ("23 en lista") o va solo si el admin apagó "Mostrar cuántos van"
  goingNoCount: 'en lista',
  namesAndOthers: 'y otros',
  hiddenNoteNoCount: 'Estás oculto en las listas, por eso no ves quiénes están en lista.',
  noPlanNoticeNoCount: 'Para ver los nombres necesitás un plan vigente.',
  hiddenSheetNoticeNoCount: 'Estás oculto en las listas, por eso no ves quiénes están en lista.',
  otherDates: 'Otras fechas',
  whoIsGoing: 'En lista',
  seeAll: 'Ver todos',
  fullCapacity: 'Cupo completo',

  // A quién está abierto
  whoEveryone: 'Abierto a toda la comunidad',
  whoActive: 'Solo con plan activo',
  whoReservable: 'Con tu plan o con un pase',

  // Chips de otras fechas
  chipCurrent: 'Esta',
  chipGoing: 'En lista',
  chipWaiting: 'En espera', // [BORRADOR]
  chipFull: 'Lleno', // [BORRADOR]
  chipCancelled: 'Se canceló', // [BORRADOR]
  chipNone: 'Sin anotarte',

  // Estados vacíos y avisos de lista
  emptyHeading: 'Todavía no se anotó nadie', // [BORRADOR]
  emptySheet: 'Sé el primero en lista.', // [BORRADOR]
  hiddenNote: 'Estás oculto en las listas, por eso ves solo el número.',
  changeInProfile: 'Cambialo en Perfil',

  // Pie de la página y de la hoja
  back: 'Volver',
  retry: 'Reintentar',
  goToMiTemplo: 'Ir a Mi Templo',

  // Errores de carga
  loadError: 'No pudimos cargar el encuentro.', // [BORRADOR]
  unavailable: 'Este encuentro ya no está disponible.', // [BORRADOR]
  sheetLoadError: 'No pudimos cargar la lista.',

  // Errores de acciones
  attendError: 'No pudimos anotarte. Probá de nuevo.', // [BORRADOR]
  leaveError: 'No pudimos darte de baja. Probá de nuevo.', // [BORRADOR]
  fullJustNow: 'Se llenó justo. Podés anotarte en la lista de espera.', // [BORRADOR]
  leaveTooLate: 'El encuentro ya empezó: no podés darte de baja.', // [BORRADOR]
  reservableViaReservas: 'Este encuentro se reserva desde Reservas.', // [BORRADOR]

  // Confirmaciones de éxito
  waitlisted: 'Quedaste en la lista de espera. Te avisamos si se libera un lugar.',
  leftWaitlist: 'Saliste de la lista de espera.',

  // Avisos sobre la tarjeta y la página
  noticeChangedPlace: 'Cambió el lugar',
  noticeChangedTime: 'Cambió la hora', // [BORRADOR]
  noticeChangedDate: 'Cambió la fecha', // [BORRADOR]
  noticeChangedMany: 'Cambiaron los datos', // [BORRADOR]
  noticeCancelledCard: 'Se canceló este encuentro',
  noticeCancelledDetail: 'Te avisamos porque estabas en lista.',

  // Diálogos de confirmación (D-17)
  leaveWaitlistConfirm: {
    title: '¿Salís de la lista de espera?',
    message: 'Perdés tu lugar en la fila.',
    ok: 'Salir de la lista',
    cancel: 'Me quedo',
  },
} as const

/** "de 20 lugares" / "de 1 lugar". */
export function capacityLabel(capacity: number): string {
  return `de ${capacity} ${capacity === 1 ? 'lugar' : 'lugares'}`
}

/** "4 en lista de espera". */
export function waitlistCountLabel(count: number): string {
  return `${count} en lista de espera`
}

/** Tarjeta: "Sos el 5.º en espera". */
export function waitPositionLabel(position: number): string {
  return `Sos el ${position}.º en espera`
}

/** Página: "En lista de espera · sos el 5.º". */
export function pageWaitLabel(position: number): string {
  return `En lista de espera · sos el ${position}.º`
}

/**
 * Nombre accesible del botón de anotarse con Aura (sketch 047): la palabra que se ve y el dato de la ficha,
 * "Quiero ir. Sumás 5 de Aura". El "+N" de la ficha es decorativo (aria-hidden): el dato va acá.
 */
export function attendWithAura(label: string, amount: number): string {
  return `${label}. Sumás ${amount} de Aura`
}

/**
 * Nombre accesible del botón de anotarse cuando el del enlace ocupa su lugar: dice el texto del botón, que
 * abre un enlace externo y que anota. "Comprar entrada: abre el enlace y te anota al encuentro. Sumás 5 de
 * Aura" (sin Aura, se corta antes de "Sumás"). La ficha "+N" es decorativa (aria-hidden): el dato va acá.
 */
export function attendViaLinkLabel(label: string, amount: number | null): string {
  const base = `${label}: abre el enlace y te anota al encuentro`
  return amount !== null && amount > 0 ? `${base}. Sumás ${amount} de Aura` : base
}

/** Nombre accesible del botón ya anotado: "En lista. Sumaste 5 de Aura" (sin Aura, "En lista"). */
export function goingWithAura(earned: number): string {
  return earned > 0 ? `${ENCUENTROS_COPY.going}. Sumaste ${earned} de Aura` : ENCUENTROS_COPY.going
}

/** Etiqueta del grupo: "3 fechas". */
export function datesCountLabel(count: number): string {
  return `${count} fechas`
}

/** Notificación al anotarse: con Aura la suma. */
export function attendSuccess(title: string, auraAwarded: number): string {
  return auraAwarded > 0
    ? `Estás en lista: ${title}. Sumaste ${auraAwarded} de Aura.` // [BORRADOR]
    : `Estás en lista: ${title}.`
}

/** Notificación al darse de baja. */
export function leaveSuccess(auraRemoved: number): string {
  return auraRemoved > 0
    ? `Te diste de baja. Se retiró ${auraRemoved} de Aura.`
    : 'Te diste de baja.'
}

export interface ConfirmCopy {
  title: string
  message: string
  ok: string
  cancel: string
}

/** Confirmación de la baja, según el Aura que se retira (la plural es [BORRADOR]). */
export function leaveConfirm(auraEarned: number): ConfirmCopy {
  const base = { title: '¿Te das de baja?', ok: 'Darme de baja', cancel: 'Sigo en lista' }
  if (auraEarned <= 0) return { ...base, message: 'Tu lugar queda libre.' }
  if (auraEarned === 1) {
    return {
      ...base,
      message:
        'Tu lugar queda libre y se retira el punto de Aura que sumaste por anotarte. Si volvés a anotarte, lo recuperás.',
    }
  }
  return {
    ...base,
    message: `Tu lugar queda libre y se retiran los ${auraEarned} puntos de Aura que sumaste por anotarte. Si volvés a anotarte, los recuperás.`,
  }
}

/** Detalle del aviso de cambio en la página. Los argumentos ya vienen formateados. */
export const changeDetail = {
  lugar: (place: string): string => `Ahora es en ${place}.`,
  hora: (time: string): string => `Ahora empieza a las ${time}.`, // [BORRADOR]
  fecha: (longDate: string): string => `Ahora es el ${longDate}.`, // [BORRADOR]
  varios: 'Revisá la fecha, la hora y el lugar.',
}

/** Oculto en la hoja: "Estás oculto en las listas, por eso ves solo el número: 12 en lista." */
export function hiddenSheetNotice(count: number): string {
  return `Estás oculto en las listas, por eso ves solo el número: ${count} en lista.`
}

/** Sin plan vigente en un encuentro abierto a toda la comunidad. */
export function noPlanNotice(count: number): string {
  return `${count} en lista. Para ver los nombres necesitás un plan vigente.`
}
