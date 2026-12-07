/**
 * "Tu camino empieza acá" (fase 222.1; internamente `comienzo`) — contenido de los siete capítulos, de la
 * tarjeta de Mi Templo y de la tarjeta "El método" del Oráculo.
 *
 * Desde 222.1-11 la guía es UNA sola: los siete capítulos de acá, mezclados con las láminas de "Empezá acá"
 * (`comienzo-sections.ts` arma la guía completa). Para el alumno el nombre "El comienzo" ya no existe: la
 * tarjeta de Mi Templo se titula "Tu camino empieza acá" y el Oráculo muestra "El método".
 *
 * ARCHIVO DE DATOS ÚNICO (DP-1): todo el texto de El comienzo que ve el alumno vive acá. Ningún componente ni
 * util escribe un texto suelto. Corregir el texto después del UAT es editar SOLO este archivo (y el caso de
 * `__tests__/comienzo-content.test.ts` que fija esa línea).
 *
 * ESTADO [BORRADOR]: el texto es el de `222.1-CONTENIDO.md`, escrito por Claude, copiado letra por letra, a la
 * espera de que Franco lo revise. Tres ajustes de FORMA (no de letra, DP-1):
 *  - las negritas dentro de un párrafo se pierden (el visor solo pone en negrita el comienzo de una viñeta);
 *  - las fuentes entre corchetes del borrador no son texto de la lámina y no se copian;
 *  - los montos de Aura de la sección VII salen del espejo `AURA_AMOUNTS_UI`, atado a la API por un test.
 *
 * Las láminas de "Empezá acá" (`EMPEZA_ACA_SLIDES`) no se copian: los capítulos las reusan por referencia
 * (`app`, `clase`, `semana`, `niveles`, `avanzar`, ver `comienzo-sections.ts`) y les suman las suyas. Los tipos
 * de lámina son los de `empeza-aca-content.ts`.
 */
import type { ComienzoSectionNumber } from 'src/types/comienzo'
import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'
import { AGORA_ROUTE_NAME } from 'src/utils/nav-tabs'
import type { EmpezaAcaSlide } from './empeza-aca-content'

const TAP_HINT = 'Tocá para seguir'

/** Tabla "En la tarjeta": título y línea de cada paso. */
export const COMIENZO_STEP_TEXTS: Readonly<
  Record<ComienzoSectionNumber, { title: string; line: string }>
> = {
  1: { title: 'Tu app', line: 'Reservar, dar el presente y el registro del día.' },
  2: { title: 'Cómo es una clase', line: 'Una hora, cuatro bloques.' },
  3: { title: 'Tu semana', line: 'Por qué cada día y cada semana entrenás algo distinto.' },
  4: {
    title: 'Niveles y rutas',
    line: 'Cómo se sube de nivel y la versión de cada ejercicio para vos.',
  },
  5: { title: 'Los formatos', line: 'AMRAP, EMOM, Tabata: cómo se trabaja cada bloque.' },
  6: { title: 'Tus músculos', line: 'Qué trabaja cada ejercicio.' },
  7: {
    title: 'El Aura y la comunidad',
    line: 'Cómo se suma, el Olimpo, los encuentros y regalar Aura.',
  },
}

export const COMIENZO_SLIDES: {
  /** I: Tu app (5 láminas, a continuación de la lámina `app` de "Empezá acá"). La última es solo del capítulo suelto. */
  tuApp: readonly EmpezaAcaSlide[]
  /** II: la que sigue a la lámina `clase` de "Empezá acá". */
  claseCierre: EmpezaAcaSlide
  /** III: la que sigue a la lámina `semana` de "Empezá acá". */
  semanaDistinta: EmpezaAcaSlide
  /** IV: las rutas (3), a continuación de `niveles` y `avanzar` de "Empezá acá". */
  rutas: readonly EmpezaAcaSlide[]
  /** V: Los formatos (3). */
  formatos: readonly EmpezaAcaSlide[]
  /** VII: El Aura y la comunidad (5). */
  aura: readonly EmpezaAcaSlide[]
} = {
  tuApp: [
    {
      id: 'comienzo-app-reservar',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'TU APP',
      title: 'Reservá tu lugar',
      body: [
        'En Reservas elegís el día y el horario. Podés reservar desde hoy hasta 2 días en adelante, hasta 5 minutos antes de que empiece la clase.',
        'Si no podés venir, cancelá con al menos 20 minutos de anticipación: así el lugar le queda a otro.',
        '¿El horario está completo? Anotate en la lista de espera. Si se libera un lugar, entrás y te avisamos.',
      ],
    },
    {
      id: 'comienzo-app-avisos',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'TU APP',
      title: 'Te avisamos antes',
      body: [
        'Si reservás antes del día de la clase, te llega una notificación un rato antes de que empiece, a modo de recordatorio.',
        'Activá las notificaciones de la app para no perdértelas.',
      ],
    },
    {
      id: 'comienzo-app-qr',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'TU APP',
      title: 'Al llegar, el QR',
      body: [
        'Cuando llegás a la sede, en Mi Templo aparece el botón Marcar asistencia. Tocalo y escaneá el QR que está en la entrada.',
        'Así queda tu presente y sumás Aura por venir.',
      ],
    },
    {
      id: 'comienzo-app-registro',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'TU APP',
      title: 'El registro del día',
      body: [
        'En Mi Templo vas a ver tres preguntas rápidas: cómo te sentís, si tenés alguna molestia y cómo dormiste.',
        'Respondelas antes de entrenar. Tus profes las ven en la lista de la clase y, si hace falta, te adaptan el trabajo.',
      ],
    },
    {
      id: 'comienzo-app-listo',
      type: 'cta',
      theme: 'noche',
      kicker: 'LISTO',
      title: 'Nos vemos en clase',
      body: ['Con tu primera clase se abre el paso siguiente.'],
      // Habla del ritmo de la tarjeta de Mi Templo: en la guía completa no va.
      soloCapitulo: true,
      cta: { label: 'Reservá tu clase', routeName: 'reservas' },
    },
  ],

  claseCierre: {
    id: 'comienzo-clase-porque',
    type: 'cta',
    theme: 'noche',
    // En la guía completa no es la última: se puede pasar tocando.
    tapHint: TAP_HINT,
    kicker: 'CADA CLASE',
    title: 'Cada bloque tiene su porqué',
    body: ['En Entrenar, cada bloque tiene un ícono de ayuda que explica para qué sirve.'],
    cta: { label: 'Ir a Entrenar', routeName: 'training' },
  },

  semanaDistinta: {
    id: 'comienzo-semana-distinta',
    type: 'text',
    theme: 'dia',
    tapHint: TAP_HINT,
    kicker: 'TU SEMANA',
    title: 'Ninguna semana es igual',
    body: [
      'Las clases siguen un plan de todo el año, el mismo en todas las sedes. Cada semana cambian los movimientos principales y la intensidad: hay semanas que aprietan más y otras que dejan que el cuerpo asimile.',
      'En Entrenar, cada bloque muestra la intensidad de la semana (INT %). Y el bloque final se alterna: una semana Athlos, la otra Epikos.',
      'Por eso conviene venir seguido: el plan está pensado para que cada semana se apoye en la anterior.',
    ],
  },

  rutas: [
    {
      id: 'comienzo-rutas-familia',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'LAS RUTAS',
      title: 'Cada ejercicio es parte de una ruta',
      body: [
        'Una ruta es una familia de movimientos que va de lo más simple a lo más difícil. Por ejemplo, las dominadas, los fondos, el handstand o el pistol squat.',
        'En Entrenar, cada bloque dice qué ruta trabajás ese día.',
      ],
    },
    {
      id: 'comienzo-rutas-version',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'LAS RUTAS',
      title: 'Siempre hay una versión que podés hacer',
      body: [
        'Cada ruta tiene escalones. Si el ejercicio del día todavía no te sale, hay una versión más simple que trabaja lo mismo: se llama regresión.',
        'Hacer bien la regresión es cumplir con la ruta. No es hacer menos: es el camino para llegar.',
      ],
    },
    {
      id: 'comienzo-rutas-profe',
      type: 'text',
      theme: 'noche',
      tapHint: TAP_HINT,
      kicker: 'LAS RUTAS',
      title: 'Tu profe te muestra cuál',
      body: [
        'En clase, tu profe te indica qué versión va para vos ese día. Con el tiempo vas subiendo de escalón.',
      ],
    },
  ],

  formatos: [
    {
      id: 'comienzo-formatos-regla',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'LOS FORMATOS',
      title: 'Cada bloque tiene su regla',
      body: [
        'El formato dice cómo se trabaja un bloque: contra el reloj, por rondas, por minuto o por calidad.',
        'Es lo que hace que el mismo ejercicio se sienta distinto de un día al otro.',
      ],
    },
    {
      id: 'comienzo-formatos-lista',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'LOS FORMATOS',
      title: 'Los que más vas a ver',
      bullets: [
        { bold: 'AMRAP', rest: ' — tantas rondas como puedas en el tiempo asignado.' },
        {
          bold: 'EMOM',
          rest: ' — un ejercicio por minuto; lo que te sobra del minuto es descanso.',
        },
        {
          bold: 'Tabata',
          rest: ' — 20 segundos de trabajo al máximo y 10 de descanso, 8 rondas.',
        },
        { bold: 'For Time', rest: ' — completás todo lo más rápido posible.' },
        { bold: 'Ladder', rest: ' — las repeticiones suben o bajan con cada ronda.' },
      ],
    },
    {
      id: 'comienzo-formatos-bien',
      type: 'text',
      theme: 'noche',
      tapHint: TAP_HINT,
      kicker: 'LOS FORMATOS',
      title: 'Rápido, pero bien hecho',
      body: [
        'Hay muchos más. En Entrenar, cada bloque explica su formato debajo del nombre.',
        'Cuando hay reloj, la técnica va primero: una repetición bien hecha vale más que dos apuradas.',
      ],
    },
  ],

  aura: [
    {
      id: 'comienzo-aura-energia',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'EL AURA',
      title: 'La energía que sumás entrenando',
      bullets: [
        {
          bold: 'Venir a clase',
          rest: ` — ${AURA_AMOUNTS_UI.attendance} ✦ cuando das el presente.`,
        },
        {
          bold: 'Entrenar en la app',
          rest: ` — ${AURA_AMOUNTS_UI.training} ✦ si ese día no viniste.`,
        },
        { bold: 'Estirar y bloques libres', rest: ' — un poco más cada vez.' },
        {
          bold: 'Premios de una vez',
          rest: ' — tu foto de perfil, tus días seguidos y tus meses en El Templo.',
        },
      ],
    },
    {
      id: 'comienzo-aura-olimpo',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'EL OLIMPO',
      title: 'Tu Aura, a la vista de todos',
      body: [
        'En el Ágora está el Olimpo: las tablas con el Aura de la semana y del mes. La semana se reinicia cada lunes y el mes, el día 1.',
        'Para ser parte, activá la comunidad desde tu Perfil. Si no participás, tampoco ves a los demás.',
      ],
    },
    {
      id: 'comienzo-aura-encuentros',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'LOS ENCUENTROS',
      title: 'Más allá de la clase',
      body: [
        'En el Ágora también están los encuentros de la comunidad. Tocá Quiero ir para sumarte, y si está lleno, anotate en la lista de espera.',
        'El próximo encuentro también aparece en Mi Templo.',
      ],
    },
    {
      id: 'comienzo-aura-regalar',
      type: 'text',
      theme: 'dia',
      tapHint: TAP_HINT,
      kicker: 'REGALAR AURA',
      title: 'Reconocé a un compañero',
      body: [
        'Después de una clase, desde la tarjeta de hoy podés darle Aura a alguien de tu clase: por su técnica, su constancia, su energía o porque te ayudó. ' +
          `Tu compañero suma ${AURA_AMOUNTS_UI.giftMember} ✦ ` +
          `y vos, ${AURA_AMOUNTS_UI.giftGiver}.`,
        'Tenés tiempo hasta el día siguiente a la noche.',
      ],
    },
    {
      id: 'comienzo-aura-comunidad',
      type: 'cta',
      theme: 'noche',
      // En la guía completa no es la última: se puede pasar tocando.
      tapHint: TAP_HINT,
      kicker: 'LA COMUNIDAD',
      title: 'Entrenar juntos suma',
      cta: { label: 'Ir al Ágora', routeName: AGORA_ROUTE_NAME },
    },
  ],
}

/** Textos de la tarjeta de Mi Templo (plan 08). El número de Aura llega por argumento: sale del servidor. */
export const COMIENZO_CARD_COPY = {
  header: 'Tu camino empieza acá',
  subtitle: 'Conceptos para entrenar en El Templo',
  read: 'Leer',
  waiting: 'Se abre después de tu próxima clase.',
  /** El símbolo del Aura en toda la app (chip de Mi Templo, celebración del presente). */
  auraSpark: '✦',
  loadingCard: 'Cargando tu guía',
  finaleKicker: 'EL TEMPLO ESTÁ EN PIE',
  finaleTitle: 'Ya sabés lo básico',
  finaleTail: 'Todo queda en el Oráculo para volver a leer.',
  stateRead: 'leído',
  stateReady: 'disponible',
  stateLocked: 'bloqueado',
  /** "PASO IV · DE VII" */
  stepLabel: (roman: string): string => `PASO ${roman} · DE VII`,
  /** "Paso 4 de 7" */
  stepAria: (n: number): string => `Paso ${n} de 7`,
  /** "Paso 4 de 7, leído" */
  columnAria: (n: number, state: string): string => `Paso ${n} de 7, ${state}`,
  /** "Sumaste +20 de Aura." */
  finaleAura: (amount: number): string => `Sumaste +${amount} de Aura.`,
  /** "+20 de Aura al terminar", y ya terminada "Sumaste +20 de Aura" */
  tagAria: (amount: number, done: boolean): string =>
    done ? `Sumaste +${amount} de Aura` : `+${amount} de Aura al terminar`,
} as const

/**
 * Tarjeta oscura "El método" de la portada del Oráculo (222.1-11): la guía única con su índice I a VII y el
 * botón que abre la guía completa. [BORRADOR]: no está en el CONTENIDO.
 */
export const COMIENZO_METODO_COPY = {
  kicker: 'El método',
  /** El título va en dos renglones (222.1-12): "El Templo" queda solo en el segundo. Se unen con un espacio al leerse. */
  titleLine1: 'Cómo es entrenar en',
  titleLine2: 'El Templo',
  txt: 'Conceptos para entrenar en El Templo',
  cta: 'Ver la guía completa',
} as const

/** [BORRADOR] Botón del final de una sección sin botón propio en el visor (plan 07). No es del CONTENIDO. */
export const COMIENZO_VIEWER_COPY = { back: 'Volver' } as const
