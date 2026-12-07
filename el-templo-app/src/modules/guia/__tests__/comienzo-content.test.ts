import { describe, it, expect } from 'vitest'
import { EMPEZA_ACA_SLIDES, type EmpezaAcaSlide } from '../empeza-aca-content'
import {
  COMIENZO_CARD_COPY,
  COMIENZO_METODO_COPY,
  COMIENZO_SLIDES,
  COMIENZO_STEP_TEXTS,
  COMIENZO_VIEWER_COPY,
} from '../comienzo-content'

// Fase 222.1 (plan 06, DP-1): el texto de El comienzo vive en comienzo-content.ts, copiado letra por letra
// de 222.1-CONTENIDO.md ([BORRADOR]). Estos casos fijan esa letra: si se corrige un texto después del UAT,
// se edita el archivo de datos y el caso correspondiente de acá.

const FORBIDDEN = ['ran', 'king'].join('')

// Las cta que en la guía completa quedan en el medio: se pasan tocando y por eso llevan la pista.
const INTERMEDIATE_CTAS = new Set(['comienzo-clase-porque', 'comienzo-aura-comunidad'])

const NEW_SLIDES: EmpezaAcaSlide[] = [
  ...COMIENZO_SLIDES.tuApp,
  COMIENZO_SLIDES.claseCierre,
  COMIENZO_SLIDES.semanaDistinta,
  ...COMIENZO_SLIDES.rutas,
  ...COMIENZO_SLIDES.formatos,
  ...COMIENZO_SLIDES.aura,
]

function slideById(id: string): EmpezaAcaSlide {
  const slide = NEW_SLIDES.find((s) => s.id === id)
  if (!slide) throw new Error(`No existe la lámina "${id}"`)
  return slide
}

function allTexts(slide: EmpezaAcaSlide): string[] {
  const texts: string[] = [slide.kicker, slide.title]
  if (slide.footnote) texts.push(slide.footnote)
  if (slide.tapHint) texts.push(slide.tapHint)
  if (slide.type === 'text') {
    texts.push(...(slide.body ?? []))
    for (const b of slide.bullets ?? []) texts.push(b.bold, b.rest)
  } else if (slide.type === 'cta') {
    texts.push(...(slide.body ?? []), slide.cta.label)
    if (slide.secondaryCta) texts.push(slide.secondaryCta.label)
  } else {
    throw new Error(`La lámina "${slide.id}" no debería ser de tipo ${slide.type}`)
  }
  return texts
}

describe('comienzo-content: tabla "En la tarjeta"', () => {
  it('título y línea de los siete pasos, letra por letra', () => {
    expect(COMIENZO_STEP_TEXTS).toEqual({
      1: { title: 'Tu app', line: 'Reservar, dar el presente y el registro del día.' },
      2: { title: 'Cómo es una clase', line: 'Una hora, cuatro bloques.' },
      3: {
        title: 'Tu semana',
        line: 'Por qué cada día y cada semana entrenás algo distinto.',
      },
      4: {
        title: 'Niveles y rutas',
        line: 'Cómo se sube de nivel y la versión de cada ejercicio para vos.',
      },
      5: {
        title: 'Los formatos',
        line: 'AMRAP, EMOM, Tabata: cómo se trabaja cada bloque.',
      },
      6: { title: 'Tus músculos', line: 'Qué trabaja cada ejercicio.' },
      7: {
        title: 'El Aura y la comunidad',
        line: 'Cómo se suma, el Olimpo, los encuentros y regalar Aura.',
      },
    })
  })
})

describe('comienzo-content: estructura de las láminas', () => {
  it('cuántas láminas tiene cada sección', () => {
    expect(COMIENZO_SLIDES.tuApp).toHaveLength(5)
    expect(COMIENZO_SLIDES.rutas).toHaveLength(3)
    expect(COMIENZO_SLIDES.formatos).toHaveLength(3)
    expect(COMIENZO_SLIDES.aura).toHaveLength(5)
  })

  it('los ids, en orden, y no chocan entre sí ni con los de "Empezá acá"', () => {
    const ids = NEW_SLIDES.map((s) => s.id)
    expect(ids).toEqual([
      'comienzo-app-reservar',
      'comienzo-app-avisos',
      'comienzo-app-qr',
      'comienzo-app-registro',
      'comienzo-app-listo',
      'comienzo-clase-porque',
      'comienzo-semana-distinta',
      'comienzo-rutas-familia',
      'comienzo-rutas-version',
      'comienzo-rutas-profe',
      'comienzo-formatos-regla',
      'comienzo-formatos-lista',
      'comienzo-formatos-bien',
      'comienzo-aura-energia',
      'comienzo-aura-olimpo',
      'comienzo-aura-encuentros',
      'comienzo-aura-regalar',
      'comienzo-aura-comunidad',
    ])
    expect(new Set(ids).size).toBe(ids.length)
    const empezaIds = new Set(EMPEZA_ACA_SLIDES.map((s) => s.id))
    for (const id of ids) expect(empezaIds.has(id)).toBe(false)
  })

  it.each([
    ['comienzo-app-reservar', 'text', 'dia', 'TU APP', 'Reservá tu lugar'],
    ['comienzo-app-avisos', 'text', 'dia', 'TU APP', 'Te avisamos antes'],
    ['comienzo-app-qr', 'text', 'dia', 'TU APP', 'Al llegar, el QR'],
    ['comienzo-app-registro', 'text', 'dia', 'TU APP', 'El registro del día'],
    ['comienzo-app-listo', 'cta', 'noche', 'LISTO', 'Nos vemos en clase'],
    ['comienzo-clase-porque', 'cta', 'noche', 'CADA CLASE', 'Cada bloque tiene su porqué'],
    ['comienzo-semana-distinta', 'text', 'dia', 'TU SEMANA', 'Ninguna semana es igual'],
    ['comienzo-rutas-familia', 'text', 'dia', 'LAS RUTAS', 'Cada ejercicio es parte de una ruta'],
    [
      'comienzo-rutas-version',
      'text',
      'dia',
      'LAS RUTAS',
      'Siempre hay una versión que podés hacer',
    ],
    ['comienzo-rutas-profe', 'text', 'noche', 'LAS RUTAS', 'Tu profe te muestra cuál'],
    ['comienzo-formatos-regla', 'text', 'dia', 'LOS FORMATOS', 'Cada bloque tiene su regla'],
    ['comienzo-formatos-lista', 'text', 'dia', 'LOS FORMATOS', 'Los que más vas a ver'],
    ['comienzo-formatos-bien', 'text', 'noche', 'LOS FORMATOS', 'Rápido, pero bien hecho'],
    ['comienzo-aura-energia', 'text', 'dia', 'EL AURA', 'La energía que sumás entrenando'],
    ['comienzo-aura-olimpo', 'text', 'dia', 'EL OLIMPO', 'Tu Aura, a la vista de todos'],
    ['comienzo-aura-encuentros', 'text', 'dia', 'LOS ENCUENTROS', 'Más allá de la clase'],
    ['comienzo-aura-regalar', 'text', 'dia', 'REGALAR AURA', 'Reconocé a un compañero'],
    ['comienzo-aura-comunidad', 'cta', 'noche', 'LA COMUNIDAD', 'Entrenar juntos suma'],
  ])('%s: tipo %s, tema %s, kicker "%s", título "%s"', (id, type, theme, kicker, title) => {
    const slide = slideById(id)
    expect(slide.type).toBe(type)
    expect(slide.theme).toBe(theme)
    expect(slide.kicker).toBe(kicker)
    expect(slide.title).toBe(title)
  })

  it('las láminas de texto llevan "Tocá para seguir"; de las cta, solo las que no son la última de la guía completa', () => {
    for (const slide of NEW_SLIDES) {
      if (slide.type === 'text') expect(slide.tapHint).toBe('Tocá para seguir')
      else if (INTERMEDIATE_CTAS.has(slide.id)) expect(slide.tapHint).toBe('Tocá para seguir')
      else expect(slide.tapHint).toBeUndefined()
    }
  })

  it('solo la última lámina del capítulo I (el ritmo de la tarjeta) es `soloCapitulo`', () => {
    expect(NEW_SLIDES.filter((s) => s.soloCapitulo).map((s) => s.id)).toEqual([
      'comienzo-app-listo',
    ])
  })

  it('ninguna lámina lleva negritas de markdown, fuentes entre corchetes ni la palabra vedada', () => {
    for (const slide of NEW_SLIDES) {
      for (const text of allTexts(slide)) {
        expect(text, `${slide.id}: ${text}`).not.toContain('**')
        expect(text, `${slide.id}: ${text}`).not.toMatch(/[[\]]/)
        expect(text.toLowerCase(), `${slide.id}: ${text}`).not.toContain(FORBIDDEN)
      }
    }
  })
})

describe('comienzo-content: texto de las láminas, letra por letra', () => {
  const BODIES: Record<string, string[]> = {
    'comienzo-app-reservar': [
      'En Reservas elegís el día y el horario. Podés reservar desde hoy hasta 2 días en adelante, hasta 5 minutos antes de que empiece la clase.',
      'Si no podés venir, cancelá con al menos 20 minutos de anticipación: así el lugar le queda a otro.',
      '¿El horario está completo? Anotate en la lista de espera. Si se libera un lugar, entrás y te avisamos.',
    ],
    'comienzo-app-avisos': [
      'Si reservás antes del día de la clase, te llega una notificación un rato antes de que empiece, a modo de recordatorio.',
      'Activá las notificaciones de la app para no perdértelas.',
    ],
    'comienzo-app-qr': [
      'Cuando llegás a la sede, en Mi Templo aparece el botón Marcar asistencia. Tocalo y escaneá el QR que está en la entrada.',
      'Así queda tu presente y sumás Aura por venir.',
    ],
    'comienzo-app-registro': [
      'En Mi Templo vas a ver tres preguntas rápidas: cómo te sentís, si tenés alguna molestia y cómo dormiste.',
      'Respondelas antes de entrenar. Tus profes las ven en la lista de la clase y, si hace falta, te adaptan el trabajo.',
    ],
    'comienzo-app-listo': ['Con tu primera clase se abre el paso siguiente.'],
    'comienzo-clase-porque': [
      'En Entrenar, cada bloque tiene un ícono de ayuda que explica para qué sirve.',
    ],
    'comienzo-semana-distinta': [
      'Las clases siguen un plan de todo el año, el mismo en todas las sedes. Cada semana cambian los movimientos principales y la intensidad: hay semanas que aprietan más y otras que dejan que el cuerpo asimile.',
      'En Entrenar, cada bloque muestra la intensidad de la semana (INT %). Y el bloque final se alterna: una semana Athlos, la otra Epikos.',
      'Por eso conviene venir seguido: el plan está pensado para que cada semana se apoye en la anterior.',
    ],
    'comienzo-rutas-familia': [
      'Una ruta es una familia de movimientos que va de lo más simple a lo más difícil. Por ejemplo, las dominadas, los fondos, el handstand o el pistol squat.',
      'En Entrenar, cada bloque dice qué ruta trabajás ese día.',
    ],
    'comienzo-rutas-version': [
      'Cada ruta tiene escalones. Si el ejercicio del día todavía no te sale, hay una versión más simple que trabaja lo mismo: se llama regresión.',
      'Hacer bien la regresión es cumplir con la ruta. No es hacer menos: es el camino para llegar.',
    ],
    'comienzo-rutas-profe': [
      'En clase, tu profe te indica qué versión va para vos ese día. Con el tiempo vas subiendo de escalón.',
    ],
    'comienzo-formatos-regla': [
      'El formato dice cómo se trabaja un bloque: contra el reloj, por rondas, por minuto o por calidad.',
      'Es lo que hace que el mismo ejercicio se sienta distinto de un día al otro.',
    ],
    'comienzo-formatos-bien': [
      'Hay muchos más. En Entrenar, cada bloque explica su formato debajo del nombre.',
      'Cuando hay reloj, la técnica va primero: una repetición bien hecha vale más que dos apuradas.',
    ],
    'comienzo-aura-olimpo': [
      'En el Ágora está el Olimpo: las tablas con el Aura de la semana y del mes. La semana se reinicia cada lunes y el mes, el día 1.',
      'Para ser parte, activá la comunidad desde tu Perfil. Si no participás, tampoco ves a los demás.',
    ],
    'comienzo-aura-encuentros': [
      'En el Ágora también están los encuentros de la comunidad. Tocá Quiero ir para sumarte, y si está lleno, anotate en la lista de espera.',
      'El próximo encuentro también aparece en Mi Templo.',
    ],
    'comienzo-aura-regalar': [
      'Después de una clase, desde la tarjeta de hoy podés darle Aura a alguien de tu clase: por su técnica, su constancia, su energía o porque te ayudó. Tu compañero suma 2 ✦ y vos, 1.',
      'Tenés tiempo hasta el día siguiente a la noche.',
    ],
  }

  it.each(Object.entries(BODIES))('%s: párrafos', (id, expected) => {
    const slide = slideById(id)
    if (slide.type === 'blocks' || slide.type === 'levels') throw new Error('tipo inesperado')
    expect(slide.body).toEqual(expected)
  })

  it('las láminas con viñetas no llevan párrafos y las de párrafos no llevan viñetas', () => {
    for (const id of ['comienzo-formatos-lista', 'comienzo-aura-energia']) {
      const slide = slideById(id)
      if (slide.type !== 'text') throw new Error('tipo inesperado')
      expect(slide.body).toBeUndefined()
    }
    for (const id of Object.keys(BODIES)) {
      const slide = slideById(id)
      if (slide.type === 'text') expect(slide.bullets).toBeUndefined()
    }
  })

  it('los cinco formatos de la lámina "Los que más vas a ver"', () => {
    const slide = slideById('comienzo-formatos-lista')
    if (slide.type !== 'text') throw new Error('tipo inesperado')
    expect(slide.bullets).toEqual([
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
    ])
  })

  it('las cuatro viñetas de la lámina de la energía; los montos salen del espejo (5 y 3)', () => {
    const slide = slideById('comienzo-aura-energia')
    if (slide.type !== 'text') throw new Error('tipo inesperado')
    expect(slide.bullets).toEqual([
      { bold: 'Venir a clase', rest: ' — 5 ✦ cuando das el presente.' },
      { bold: 'Entrenar en la app', rest: ' — 3 ✦ si ese día no viniste.' },
      { bold: 'Estirar y bloques libres', rest: ' — un poco más cada vez.' },
      {
        bold: 'Premios de una vez',
        rest: ' — tu foto de perfil, tus días seguidos y tus meses en El Templo.',
      },
    ])
  })

  it('el párrafo de regalar Aura termina en el 2 y el 1 del espejo', () => {
    const slide = slideById('comienzo-aura-regalar')
    if (slide.type !== 'text') throw new Error('tipo inesperado')
    expect(slide.body?.[0]).toMatch(/Tu compañero suma 2 ✦ y vos, 1\.$/)
  })
})

describe('comienzo-content: el nombre viejo ya no se ve (222.1-11)', () => {
  it('ninguna lámina ni texto de la tarjeta o del Oráculo dice "El comienzo"', () => {
    const copy = [
      ...Object.values(COMIENZO_METODO_COPY),
      COMIENZO_CARD_COPY.header,
      COMIENZO_CARD_COPY.subtitle,
      COMIENZO_CARD_COPY.loadingCard,
      COMIENZO_CARD_COPY.finaleTail,
      ...Object.values(COMIENZO_STEP_TEXTS).flatMap((t) => [t.title, t.line]),
    ]
    const slides = [...NEW_SLIDES, ...EMPEZA_ACA_SLIDES].flatMap((s) =>
      s.type === 'blocks' || s.type === 'levels' ? [s.kicker, s.title] : allTexts(s),
    )
    for (const text of [...copy, ...slides]) expect(text).not.toMatch(/El comienzo/i)
  })

  it('la tarjeta de Mi Templo se titula "Tu camino empieza acá"', () => {
    expect(COMIENZO_CARD_COPY.header).toBe('Tu camino empieza acá')
  })
})

describe('comienzo-content: botones de las láminas de cierre', () => {
  it.each([
    ['comienzo-app-listo', 'Reservá tu clase', 'reservas'],
    ['comienzo-clase-porque', 'Ir a Entrenar', 'training'],
    ['comienzo-aura-comunidad', 'Ir al Ágora', 'agora'],
  ])('%s: botón "%s" → %s', (id, label, routeName) => {
    const slide = slideById(id)
    if (slide.type !== 'cta') throw new Error('tipo inesperado')
    expect(slide.cta).toEqual({ label, routeName })
    expect(slide.secondaryCta).toBeUndefined()
  })

  it('la lámina de la comunidad no lleva párrafos', () => {
    const slide = slideById('comienzo-aura-comunidad')
    if (slide.type !== 'cta') throw new Error('tipo inesperado')
    expect(slide.body).toBeUndefined()
  })
})

describe('comienzo-content: textos de la tarjeta, del Oráculo y del visor', () => {
  it('textos fijos de la tarjeta', () => {
    expect(COMIENZO_CARD_COPY).toMatchObject({
      header: 'Tu camino empieza acá',
      subtitle: 'Conceptos para entrenar en El Templo',
      read: 'Leer',
      waiting: 'Se abre después de tu próxima clase.',
      auraSpark: '✦',
      loadingCard: 'Cargando tu guía',
      finaleKicker: 'EL TEMPLO ESTÁ EN PIE',
      finaleTitle: 'Ya sabés lo básico',
      finaleTail: 'Todo queda en el Oráculo para volver a leer.',
      stateRead: 'leído',
      stateReady: 'disponible',
      stateLocked: 'bloqueado',
    })
  })

  it('funciones de la tarjeta', () => {
    expect(COMIENZO_CARD_COPY.stepLabel('IV')).toBe('PASO IV · DE VII')
    expect(COMIENZO_CARD_COPY.stepAria(4)).toBe('Paso 4 de 7')
    expect(COMIENZO_CARD_COPY.columnAria(4, 'leído')).toBe('Paso 4 de 7, leído')
    expect(COMIENZO_CARD_COPY.finaleAura(20)).toBe('Sumaste +20 de Aura.')
    expect(COMIENZO_CARD_COPY.tagAria(20, false)).toBe('+20 de Aura al terminar')
    expect(COMIENZO_CARD_COPY.tagAria(20, true)).toBe('Sumaste +20 de Aura')
  })

  it('el número de Aura sale del argumento, no está escrito en la función', () => {
    expect(COMIENZO_CARD_COPY.finaleAura(35)).toBe('Sumaste +35 de Aura.')
    expect(COMIENZO_CARD_COPY.tagAria(35, false)).toBe('+35 de Aura al terminar')
    expect(COMIENZO_CARD_COPY.tagAria(35, true)).toBe('Sumaste +35 de Aura')
  })

  it('tarjeta "El método" del Oráculo y botón del visor', () => {
    expect(COMIENZO_METODO_COPY).toEqual({
      kicker: 'El método',
      titleLine1: 'Cómo es entrenar en',
      titleLine2: 'El Templo',
      txt: 'Conceptos para entrenar en El Templo',
      cta: 'Ver la guía completa',
    })
    expect(COMIENZO_VIEWER_COPY).toEqual({ back: 'Volver' })
  })

  it('222.1-12: el título de "El método" son dos renglones y unidos dicen lo de siempre', () => {
    expect(`${COMIENZO_METODO_COPY.titleLine1} ${COMIENZO_METODO_COPY.titleLine2}`).toBe(
      'Cómo es entrenar en El Templo',
    )
    // El segundo renglón es solo "El Templo": el salto cae justo después de "en".
    expect(COMIENZO_METODO_COPY.titleLine1.endsWith(' en')).toBe(true)
    expect(COMIENZO_METODO_COPY.titleLine2).toBe('El Templo')
    // La frase de apoyo ya no es "Siete capítulos cortos."
    expect(COMIENZO_METODO_COPY.txt).not.toContain('Siete capítulos')
    expect(COMIENZO_METODO_COPY.txt).toBe(COMIENZO_CARD_COPY.subtitle)
  })

  it('ningún texto de la tarjeta, del Oráculo ni de los pasos lleva la palabra vedada', () => {
    const texts: string[] = [
      COMIENZO_CARD_COPY.header,
      COMIENZO_CARD_COPY.subtitle,
      COMIENZO_CARD_COPY.read,
      COMIENZO_CARD_COPY.waiting,
      COMIENZO_CARD_COPY.auraSpark,
      COMIENZO_CARD_COPY.loadingCard,
      COMIENZO_CARD_COPY.finaleKicker,
      COMIENZO_CARD_COPY.finaleTitle,
      COMIENZO_CARD_COPY.finaleTail,
      COMIENZO_CARD_COPY.stateRead,
      COMIENZO_CARD_COPY.stateReady,
      COMIENZO_CARD_COPY.stateLocked,
      COMIENZO_CARD_COPY.stepLabel('IV'),
      COMIENZO_CARD_COPY.stepAria(4),
      COMIENZO_CARD_COPY.columnAria(4, 'leído'),
      COMIENZO_CARD_COPY.finaleAura(20),
      COMIENZO_CARD_COPY.tagAria(20, false),
      COMIENZO_CARD_COPY.tagAria(20, true),
      ...Object.values(COMIENZO_METODO_COPY),
      ...Object.values(COMIENZO_VIEWER_COPY),
      ...Object.values(COMIENZO_STEP_TEXTS).flatMap((t) => [t.title, t.line]),
    ]
    for (const text of texts) expect(text.toLowerCase()).not.toContain(FORBIDDEN)
  })
})
