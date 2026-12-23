import { describe, it, expect } from 'vitest'
import { YEAR_CARD_COUNT, YEAR_CARD_N, YEAR_ENTRY_REF } from '../year-types'
import type { ExerciseLine, YearCard, YearCardSpec } from '../year-types'
import {
  YEAR_SCREEN_COPY,
  formatYearHour,
  welcomeCardSpec,
  yearCardSpec,
  yearCardSpecs,
} from '../year-copy'

// Fase 225, plan 06: las palabras de cada tarjeta y de las pantallas del resumen del año. Alumnos
// del sketch 057 (ronda 4): el del medio, el antiguo y el que justo llega al piso.

type Card<N extends YearCard['n']> = Extract<YearCard, { n: N }>

const KICKER = 'MI 2026 EN EL TEMPLO'

// Alumno del medio: 36 sesiones, 23 semanas, récord 4, 7:00, miércoles, 22 antes de las 8.
const MEDIO = {
  c1: { n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 } as Card<1>,
  c2: {
    n: 2,
    ref: 20262,
    hour: '07:00',
    band: null,
    atHeroCount: 14,
    weekday: 2,
    earlyLate: { kind: 'early', count: 22 },
  } as Card<2>,
  c3: {
    n: 3,
    ref: 20263,
    branch: { percent: 10, name: 'Moreno' },
    all: 15,
  } as Card<3>,
  c4: {
    n: 4,
    ref: 20264,
    lines: [
      { family: 'pullUps', unit: 'reps', atLeast: 200 },
      { family: 'vertical', unit: 'minutes', atLeast: 10 },
      { family: 'plank', unit: 'minutes', atLeast: 10 },
      { family: 'squats', unit: 'reps', atLeast: 1000 },
    ],
  } as Card<4>,
  c5: {
    n: 5,
    ref: 20265,
    aura: 229,
    activities: 3,
    checkIns: 14,
    auraGiven: 12,
    auraReceived: 18,
  } as Card<5>,
  c6: {
    n: 6,
    ref: 20266,
    sessions: 36,
    weeks: 23,
    hour: '07:00',
    aura: 229,
  } as Card<6>,
}

// Alumno antiguo: 91 sesiones, 19:00, sin día.
const ANTIGUO_C2: Card<2> = {
  n: 2,
  ref: 20262,
  hour: '19:00',
  band: null,
  atHeroCount: 40,
  weekday: null,
  earlyLate: null,
}
function spec(card: YearCard): YearCardSpec {
  const result = yearCardSpec(card)
  if (result === null) throw new Error('la tarjeta debería tener spec')
  return result
}

describe('tarjeta 1 · Mi entrenamiento', () => {
  it('hero con las sesiones y los dos datos', () => {
    expect(spec(MEDIO.c1)).toEqual({
      ref: 20261,
      n: 1,
      kicker: KICKER,
      title: 'Mi entrenamiento',
      hero: { value: '36', unit: 'sesiones', mode: 'number' },
      facts: [
        { value: '23', label: 'semanas entrenando' },
        { value: '4', label: 'en mi semana más fuerte' },
      ],
    })
  })

  it('sin semana récord no hay renglón del récord', () => {
    const facts = spec({ ...MEDIO.c1, recordWeek: null }).facts
    expect(facts.map((f) => f.label)).toEqual(['semanas entrenando'])
  })

  it('1 semana va en singular y 0 semanas no genera renglón', () => {
    expect(spec({ ...MEDIO.c1, weeks: 1, recordWeek: null }).facts).toEqual([
      { value: '1', label: 'semana entrenando' },
    ])
    expect(spec({ ...MEDIO.c1, weeks: 0, recordWeek: null }).facts).toEqual([])
  })
})

describe('tarjeta 2 · Mi momento (D-28)', () => {
  it('hora: hero sin cero a la izquierda y primer dato con las sesiones a esa hora', () => {
    const s = spec(MEDIO.c2)
    expect(s.title).toBe('Mi momento')
    expect(s.kicker).toBe(KICKER)
    expect(s.hero).toEqual({ value: '7:00', unit: 'mi hora de entrenar', mode: 'number' })
    expect(s.facts).toEqual([
      { value: '14', label: 'sesiones a las 7' },
      { value: 'Miércoles', label: 'mi día', wide: true },
      { value: '22', label: 'sesiones antes de las 8' },
    ])
  })

  it('hora con minutos: «sesiones a las 7:30»; en punto de tarde queda «a las 19»', () => {
    const media = spec({ ...MEDIO.c2, hour: '07:30', weekday: null, earlyLate: null })
    expect(media.hero?.value).toBe('7:30')
    expect(media.facts).toEqual([{ value: '14', label: 'sesiones a las 7:30' }])
    const tarde = spec(ANTIGUO_C2)
    expect(tarde.hero?.value).toBe('19:00')
    expect(tarde.facts).toEqual([{ value: '40', label: 'sesiones a las 19' }])
  })

  it('atHeroCount 1 va en singular', () => {
    const s = spec({ ...ANTIGUO_C2, atHeroCount: 1 })
    expect(s.facts).toEqual([{ value: '1', label: 'sesión a las 19' }])
  })

  it('franja: hero en modo línea y datos «a la mañana / tarde / noche»', () => {
    const manana = spec({ ...ANTIGUO_C2, hour: null, band: 'manana', atHeroCount: 12 })
    expect(manana.hero).toEqual({ value: 'MAÑANA', unit: 'mi momento de entrenar', mode: 'line' })
    expect(manana.facts).toEqual([{ value: '12', label: 'sesiones a la mañana' }])
    const tarde = spec({ ...ANTIGUO_C2, hour: null, band: 'tarde', atHeroCount: 9 })
    expect(tarde.hero?.value).toBe('TARDE')
    expect(tarde.facts[0]).toEqual({ value: '9', label: 'sesiones a la tarde' })
    const noche = spec({ ...ANTIGUO_C2, hour: null, band: 'noche', atHeroCount: 1 })
    expect(noche.hero?.value).toBe('NOCHE')
    expect(noche.facts[0]).toEqual({ value: '1', label: 'sesión a la noche' })
  })

  it('nocturno: «sesiones desde las 20»', () => {
    const s = spec({ ...ANTIGUO_C2, hour: '18:00', earlyLate: { kind: 'late', count: 5 } })
    expect(s.facts.at(-1)).toEqual({ value: '5', label: 'sesiones desde las 20' })
    const uno = spec({ ...ANTIGUO_C2, hour: '18:00', earlyLate: { kind: 'late', count: 1 } })
    expect(uno.facts.at(-1)).toEqual({ value: '1', label: 'sesión desde las 20' })
  })

  it('sin día ni madrugador/nocturno basta con la hora', () => {
    expect(spec(ANTIGUO_C2).facts).toHaveLength(1)
  })

  it('sin hora ni franja no hay tarjeta', () => {
    expect(yearCardSpec({ ...ANTIGUO_C2, hour: null, band: null })).toBeNull()
  })

  it('un atHeroCount de 0 no genera renglón', () => {
    expect(spec({ ...ANTIGUO_C2, atHeroCount: 0 }).facts).toEqual([])
  })

  it('el día sale en español con mayúscula inicial', () => {
    const dias = [0, 1, 2, 3, 4, 5, 6].map(
      (weekday) => spec({ ...ANTIGUO_C2, weekday }).facts.find((f) => f.label === 'mi día')?.value,
    )
    expect(dias).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'])
  })

  it('un día fuera de rango no genera renglón', () => {
    expect(spec({ ...ANTIGUO_C2, weekday: 9 }).facts.some((f) => f.label === 'mi día')).toBe(false)
  })
})

describe('numeración (D-35)', () => {
  it('YEAR_CARD_N es el mismo literal que el de la API', () => {
    expect(YEAR_CARD_N).toEqual({
      training: 1,
      moment: 2,
      percent: 3,
      exercises: 4,
      moreThanTraining: 5,
      general: 6,
    })
    expect(YEAR_CARD_COUNT).toBe(6)
  })
})

describe('tarjeta 3 · Mi constancia (D-30)', () => {
  it('sede y gimnasio: lead, número, unidad sin calle y un dato; la imagen no lleva título', () => {
    expect(spec(MEDIO.c3)).toEqual({
      ref: 20263,
      n: 3,
      kicker: KICKER,
      title: 'Mi constancia',
      hero: {
        value: '10%',
        unit: 'que más entrenó en su sede',
        mode: 'number',
        lead: 'Dentro del',
      },
      facts: [{ value: '15%', label: 'de todas las sedes' }],
      hideTitle: true,
    })
  })

  it('solo sede: sin datos y sin la calle en ningún texto', () => {
    const s = spec({ ...MEDIO.c3, branch: { percent: 5, name: 'Mario Bravo' }, all: null })
    expect(s.hero?.value).toBe('5%')
    expect(s.hero?.unit).toBe('que más entrenó en su sede')
    expect(JSON.stringify(s)).not.toContain('Mario Bravo')
    expect(s.facts).toEqual([])
  })

  it('solo gimnasio: «que más entrenó en todas las sedes»', () => {
    const s = spec({ ...MEDIO.c3, branch: null, all: 25 })
    expect(s.hero?.value).toBe('25%')
    expect(s.hero?.unit).toBe('que más entrenó en todas las sedes')
    expect(s.hero?.lead).toBe('Dentro del')
    expect(s.facts).toEqual([])
  })

  it('el título «Mi constancia» queda como nombre de pantalla y la imagen no lo dibuja', () => {
    const s = spec(MEDIO.c3)
    expect(s.title).toBe('Mi constancia')
    expect(s.hideTitle).toBe(true)
  })

  it('sin sede ni gimnasio, o con valores ilegibles, no hay tarjeta', () => {
    expect(yearCardSpec({ ...MEDIO.c3, branch: null, all: null })).toBeNull()
    expect(yearCardSpec({ ...MEDIO.c3, branch: { percent: 0, name: 'Moreno' }, all: 0 })).toBeNull()
  })
})

describe('tarjeta 4 · Lo que entrené (D-31)', () => {
  it('cuatro líneas: lista en orden, sin hero ni datos', () => {
    const s = spec(MEDIO.c4)
    expect(s.title).toBe('Lo que entrené')
    expect(s.hero).toBeNull()
    expect(s.facts).toEqual([])
    expect(s.welcome).toBeUndefined()
    expect(s.list).toEqual([
      { prefix: '+ de', value: '200', label: 'dominadas' },
      { prefix: '+ de', value: '10', label: 'minutos de vertical' },
      { prefix: '+ de', value: '10', label: 'minutos de plancha' },
      { prefix: '+ de', value: '1000', label: 'squats' },
    ])
  })

  it('dos líneas dan dos filas', () => {
    const s = spec({ ...MEDIO.c4, lines: MEDIO.c4.lines.slice(2) })
    expect(s.list?.map((r) => r.label)).toEqual(['minutos de plancha', 'squats'])
  })

  it('una línea con la unidad que no corresponde o un monto en 0 se saltea', () => {
    const s = spec({
      ...MEDIO.c4,
      lines: [
        { family: 'vertical', unit: 'reps', atLeast: 10 },
        { family: 'pullUps', unit: 'reps', atLeast: 0 },
        { family: 'squats', unit: 'reps', atLeast: 300 },
      ],
    })
    expect(s.list).toEqual([{ prefix: '+ de', value: '300', label: 'squats' }])
  })

  it('las familias de relleno de semana y mes no entran a la tarjeta del año', () => {
    const s = spec({
      ...MEDIO.c4,
      lines: [
        { family: 'rows', unit: 'reps', atLeast: 100 },
        { family: 'frontLever', unit: 'minutes', atLeast: 5 },
        { family: 'squats', unit: 'reps', atLeast: 300 },
      ],
    })
    expect(s.list).toEqual([{ prefix: '+ de', value: '300', label: 'squats' }])
    expect(
      yearCardSpec({ ...MEDIO.c4, lines: [{ family: 'pushUps', unit: 'reps', atLeast: 9 }] }),
    ).toBeNull()
  })

  it('una familia desconocida se saltea y sin filas no hay tarjeta', () => {
    const rara = { family: 'burpees', unit: 'reps', atLeast: 100 } as unknown as ExerciseLine
    expect(yearCardSpec({ ...MEDIO.c4, lines: [rara] })).toBeNull()
    expect(yearCardSpec({ ...MEDIO.c4, lines: [] })).toBeNull()
  })
})

describe('tarjeta 5 · Más que entrenar (D-34)', () => {
  it('hero con el Aura y los cuatro datos', () => {
    expect(spec(MEDIO.c5)).toEqual({
      ref: 20265,
      n: 5,
      kicker: KICKER,
      title: 'Más que entrenar',
      hero: { value: '229', unit: 'de Aura', mode: 'number', aura: true },
      facts: [
        { value: '3', label: 'actividades con Aura' },
        { value: '14', label: 'registros del día' },
        { value: '12', label: 'de Aura que di', aura: true },
        { value: '18', label: 'de Aura que recibí', aura: true },
      ],
    })
  })

  it('solo Aura: hero y ningún dato', () => {
    const s = spec({
      ...MEDIO.c5,
      aura: 4,
      activities: null,
      checkIns: null,
      auraGiven: null,
      auraReceived: null,
    })
    expect(s.hero).toEqual({ value: '4', unit: 'de Aura', mode: 'number', aura: true })
    expect(s.facts).toEqual([])
  })

  it('1 actividad y 1 registro van en singular', () => {
    const s = spec({ ...MEDIO.c5, activities: 1, checkIns: 1, auraGiven: null, auraReceived: null })
    expect(s.facts.map((f) => f.label)).toEqual(['actividad con Aura', 'registro del día'])
  })

  it('sin Aura ganada no hay tarjeta aunque haya actividades', () => {
    expect(yearCardSpec({ ...MEDIO.c5, aura: 0 })).toBeNull()
  })
})

describe('tarjeta 6 · Mi 2026 en El Templo (D-29)', () => {
  it('sin sobretítulo, hero con las sesiones y datos sin antigüedad', () => {
    expect(spec(MEDIO.c6)).toEqual({
      ref: 20266,
      n: 6,
      kicker: '',
      title: 'Mi 2026 en El Templo',
      hero: { value: '36', unit: 'sesiones', mode: 'number' },
      facts: [
        { value: '23', label: 'semanas entrenando' },
        { value: '7:00', label: 'mi hora' },
        { value: '229', label: 'de Aura', aura: true },
      ],
    })
  })

  it('nunca trae un dato «en El Templo» y los nulls no dan renglón', () => {
    const s = spec({ ...MEDIO.c6, hour: null, aura: null })
    expect(s.facts).toEqual([{ value: '23', label: 'semanas entrenando' }])
    expect(
      spec(MEDIO.c6)
        .facts.map((f) => f.label)
        .join(' '),
    ).not.toContain('en El Templo')
  })
})

describe('bienvenida', () => {
  it('semanas en El Templo, sin número grande', () => {
    expect(welcomeCardSpec({ months: 0, weeks: 3 })).toEqual({
      ref: YEAR_ENTRY_REF,
      n: 0,
      kicker: KICKER,
      title: 'Mi camino recién empieza',
      hero: null,
      facts: [{ value: '3', label: 'semanas en El Templo' }],
      welcome: true,
    })
  })

  it('1 semana va en singular', () => {
    expect(welcomeCardSpec({ months: 0, weeks: 1 }).facts).toEqual([
      { value: '1', label: 'semana en El Templo' },
    ])
  })

  it('desde 2 meses cuenta meses', () => {
    expect(welcomeCardSpec({ months: 2, weeks: 9 }).facts).toEqual([
      { value: '2', label: 'meses en El Templo' },
    ])
  })

  it('con 1 mes sigue contando semanas', () => {
    expect(welcomeCardSpec({ months: 1, weeks: 5 }).facts).toEqual([
      { value: '5', label: 'semanas en El Templo' },
    ])
  })

  it('sin antigüedad o con 0 semanas no hay dato', () => {
    expect(welcomeCardSpec(null).facts).toEqual([])
    expect(welcomeCardSpec({ months: 0, weeks: 0 }).facts).toEqual([])
  })

  it('la tarjeta de bienvenida va en primera persona; la entrada de Mi Templo ya no tiene título propio', () => {
    expect(YEAR_SCREEN_COPY.welcome.cardTitle).toBe('Mi camino recién empieza')
    // Sketch 060: con o sin piso la entrada dice «Tu 2026» / «en El Templo».
    expect(Object.keys(YEAR_SCREEN_COPY.welcome)).not.toContain('entryTitle')
  })
})

describe('yearCardSpecs y datos inesperados', () => {
  it('arma las seis tarjetas en orden, con n 1..6 y ref 20261..20266', () => {
    const specs = yearCardSpecs([MEDIO.c1, MEDIO.c2, MEDIO.c3, MEDIO.c4, MEDIO.c5, MEDIO.c6])
    expect(specs.map((s) => s.title)).toEqual([
      'Mi entrenamiento',
      'Mi momento',
      'Mi constancia',
      'Lo que entrené',
      'Más que entrenar',
      'Mi 2026 en El Templo',
    ])
    expect(specs.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6])
    expect(specs.map((s) => s.ref)).toEqual([20261, 20262, 20263, 20264, 20265, 20266])
  })

  it('solo la tarjeta 3 trae lead', () => {
    const specs = yearCardSpecs([MEDIO.c1, MEDIO.c2, MEDIO.c3, MEDIO.c4, MEDIO.c5, MEDIO.c6])
    expect(specs.filter((s) => s.hero?.lead !== undefined).map((s) => s.n)).toEqual([3])
  })

  it('un n desconocido no genera tarjeta', () => {
    const rara = { n: 9, ref: 20269 } as unknown as YearCard
    expect(yearCardSpec(rara)).toBeNull()
    expect(yearCardSpecs([MEDIO.c1, rara])).toHaveLength(1)
  })
})

describe('reglas de texto de todas las tarjetas', () => {
  const todas: YearCardSpec[] = [
    ...yearCardSpecs([MEDIO.c1, MEDIO.c2, MEDIO.c3, MEDIO.c4, MEDIO.c5, MEDIO.c6]),
    ...yearCardSpecs([MEDIO.c2, ANTIGUO_C2]),
    ...yearCardSpecs([{ ...MEDIO.c3, branch: null, all: 25 }]),
    welcomeCardSpec({ months: 0, weeks: 3 }),
    welcomeCardSpec(null),
  ]

  function textosDe(s: YearCardSpec): string[] {
    return [
      s.kicker,
      s.title,
      s.hero?.value ?? '',
      s.hero?.unit ?? '',
      s.hero?.lead ?? '',
      ...s.facts.flatMap((f) => [f.value, f.label]),
      ...(s.list ?? []).flatMap((r) => [r.prefix, r.value, r.label]),
    ]
  }

  it('ningún dato dice 0 ni hay valores vacíos', () => {
    for (const s of todas) {
      for (const f of s.facts) {
        expect(f.value).not.toBe('0')
        expect(f.value).not.toBe('')
      }
      if (s.hero) expect(s.hero.value).not.toBe('0')
    }
  })

  it('nunca dice «clase» ni «desde mayo» y ningún dato lleva nombres de personas', () => {
    for (const s of todas) {
      const junto = textosDe(s).join(' | ')
      expect(junto.toLowerCase()).not.toContain('clase')
      expect(junto.toLowerCase()).not.toContain('desde mayo')
      expect(junto).not.toMatch(/ranking|puesto|posición/i)
    }
  })

  it('la spec no tiene campo de nombre del alumno', () => {
    for (const s of todas) {
      expect(Object.keys(s)).not.toContain('name')
      expect(Object.keys(s)).not.toContain('userName')
    }
  })
})

describe('formatYearHour', () => {
  it('saca el cero a la izquierda y respeta los minutos', () => {
    expect(formatYearHour('07:00')).toBe('7:00')
    expect(formatYearHour('19:00')).toBe('19:00')
    expect(formatYearHour('07:30')).toBe('7:30')
  })

  it('un texto que no es hora da null', () => {
    expect(formatYearHour('mañana')).toBeNull()
    expect(formatYearHour('')).toBeNull()
  })
})

describe('YEAR_SCREEN_COPY (D-27, carácter a carácter)', () => {
  const c = YEAR_SCREEN_COPY

  it('presentación', () => {
    expect(c.presentation.kicker).toBe('TU 2026 EN EL TEMPLO')
    expect(c.presentation.title).toBe('Este 2026 lograste más de lo que creés.')
    expect(c.presentation.body).toBe(
      'Clase a clase fuiste armando tu camino en El Templo. Te presentamos este resumen para que compartas tus logros.',
    )
    expect(c.presentation.button).toBe('Ver mi 2026')
  })

  it('la entrada de Mi Templo dice «Tu 2026» / «en El Templo» y lleva solo la ficha de Aura (sketch 060)', () => {
    expect(c.entry.title).toBe('Tu 2026')
    expect(c.entry.sub).toBe('en El Templo')
    expect(c.entry.label).toBe('Tu 2026 en El Templo')
    expect(c.entry.loading).toBe('Cargando tu 2026')
    // Sin compartir nada: lo que se puede sumar. Con compartidas: lo sumado sobre el total.
    expect(c.entry.aura(6, 0)).toBe('✦ +12')
    expect(c.entry.aura(6, 2)).toBe('✦ 4 de 12')
    expect(c.entry.aura(6, 6)).toBe('✦ 12 de 12')
    expect(c.entry.aura(4, 0)).toBe('✦ +8')
    // Franco, 2026-12-12: ni «6 tarjetas» ni «2 de 6».
    for (const text of [c.entry.aura(6, 0), c.entry.aura(6, 2), c.entry.title, c.entry.sub]) {
      expect(text.toLowerCase()).not.toContain('tarjeta')
      expect(text).not.toContain('2 de 6')
    }
    expect(Object.keys(c.entry)).not.toContain('line')
  })

  it('la presentación cuenta las tarjetas en singular y plural', () => {
    expect(c.presentation.sub(1)).toBe('1 tarjeta · compartí la que más te guste y sumá ✦2 de Aura')
    expect(c.presentation.sub(5)).toBe(
      '5 tarjetas · compartí la que más te guste y sumá ✦2 de Aura',
    )
  })

  it('cierre', () => {
    expect(c.closing.kicker).toBe('HACIA EL 2027')
    expect(c.closing.title).toBe('Que el 2027 nos encuentre entrenando.')
    expect(c.closing.body).toBe(
      'Por más entrenamientos, más aventuras y más encuentros al aire libre. Gracias por ser parte de esta comunidad.',
    )
    expect(c.closing.button).toBe('Compartir mi 2026')
    expect(c.closing.back).toBe('Volver a Mi Templo')
  })

  it('barra, botones y bienvenida', () => {
    expect(c.barTitle).toBe('Mi 2026 en El Templo')
    expect(c.buttons).toEqual({
      share: 'Compartir',
      shareAgain: 'Compartir de nuevo',
      earned: 'Sumaste ✦2',
    })
    expect(c.welcome.notice).toBe('Tu resumen se arma sesión a sesión')
    // El mínimo de sesiones es información interna: ningún texto de la bienvenida lo nombra.
    for (const text of [c.welcome.notice, c.welcome.footer, c.welcome.cardTitle]) {
      expect(text).not.toMatch(/\d+\s+sesiones|no llegás/i)
    }
    expect(c.welcome.button).toBe('Invitar a entrenar')
    expect(c.welcome.footer).toBe(
      'Seguí entrenando: tu resumen del año va a tener una tarjeta por cada cosa que hiciste.',
    )
  })

  it('título de la pantalla de una tarjeta', () => {
    expect(c.screenTitle('Mi momento', 2, 6)).toBe('Mi momento · 2 de 6')
  })

  it('pie del Aura: las tres frases del sketch con sus números', () => {
    expect(c.auraFooter({ total: 5, shared: 2, currentShared: false, justShared: false })).toBe(
      'Cada tarjeta suma ✦2 de Aura la primera vez que la compartís. Llevás ✦4 de 10.',
    )
    expect(c.auraFooter({ total: 5, shared: 2, currentShared: true, justShared: false })).toBe(
      'Con esta tarjeta ya sumaste ✦2. Te quedan ✦6 en las otras.',
    )
    expect(c.auraFooter({ total: 5, shared: 5, currentShared: true, justShared: false })).toBe(
      'Compartiste todas tus tarjetas. Sumaste ✦10 de Aura.',
    )
  })

  it('pie del Aura recién compartida: vuelve a la frase general con lo acumulado', () => {
    expect(c.auraFooter({ total: 5, shared: 1, currentShared: true, justShared: true })).toBe(
      'Cada tarjeta suma ✦2 de Aura la primera vez que la compartís. Llevás ✦2 de 10.',
    )
  })

  it('el único «clase» de los textos fijos es el de la presentación (D-27)', () => {
    const textos = [
      c.presentation.kicker,
      c.presentation.title,
      c.presentation.sub(3),
      c.presentation.button,
      c.closing.kicker,
      c.closing.title,
      c.closing.body,
      c.closing.button,
      c.closing.back,
      c.barTitle,
      c.welcome.cardTitle,
      c.entry.title,
      c.entry.sub,
      c.entry.label,
      c.entry.loading,
      c.welcome.notice,
      c.welcome.button,
      c.welcome.footer,
      ...Object.values(c.buttons),
      c.auraFooter({ total: 5, shared: 2, currentShared: false, justShared: false }),
    ]
    for (const t of textos) expect(t.toLowerCase()).not.toContain('clase')
    expect(c.presentation.body).toContain('Clase a clase')
  })
})
