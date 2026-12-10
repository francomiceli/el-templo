import { describe, it, expect } from 'vitest'
import { YEAR_ENTRY_REF } from '../year-types'
import type { YearCard, YearCardSpec } from '../year-types'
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
    tenure: { months: 7, unit: 'meses', value: 7 },
    startedMonth: '2026-05',
    branches: null,
  } as Card<3>,
  c4: {
    n: 4,
    ref: 20264,
    aura: 229,
    activities: 3,
    checkIns: 14,
    auraGiven: 12,
    auraReceived: 18,
  } as Card<4>,
  c5: {
    n: 5,
    ref: 20265,
    sessions: 36,
    weeks: 23,
    hour: '07:00',
    tenure: { unit: 'meses', value: 7 },
    aura: 229,
  } as Card<5>,
}

// Alumno antiguo: 91 sesiones, 19:00, sin día, 3 años, dos sedes.
const ANTIGUO_C2: Card<2> = {
  n: 2,
  ref: 20262,
  hour: '19:00',
  band: null,
  atHeroCount: 40,
  weekday: null,
  earlyLate: null,
}
const ANTIGUO_C3: Card<3> = {
  n: 3,
  ref: 20263,
  tenure: { months: 38, unit: 'años', value: 3 },
  startedMonth: '2023-11',
  branches: { count: 2, names: ['Moreno', 'Juan B. Justo'] },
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

describe('tarjeta 3 · Mi camino', () => {
  it('«7 MESES» en modo línea y «Mayo 2026» sin sedes (una sola)', () => {
    expect(spec(MEDIO.c3)).toEqual({
      ref: 20263,
      n: 3,
      kicker: KICKER,
      title: 'Mi camino',
      hero: { value: '7 MESES', unit: 'en El Templo', mode: 'line' },
      facts: [{ value: 'Mayo 2026', label: 'cuando empecé', wide: true }],
    })
  })

  it('antiguo: «3 AÑOS», «Nov 2023» y las dos sedes por su calle', () => {
    const s = spec(ANTIGUO_C3)
    expect(s.hero).toEqual({ value: '3 AÑOS', unit: 'en El Templo', mode: 'line' })
    expect(s.facts).toEqual([
      { value: 'Nov 2023', label: 'cuando empecé', wide: true },
      { value: '2', label: 'sedes: Moreno y Juan B. Justo' },
    ])
  })

  it('tres sedes se unen con coma y «y»; sin nombres queda solo «sedes»', () => {
    const tres = spec({
      ...ANTIGUO_C3,
      branches: { count: 3, names: ['Moreno', 'Juan B. Justo', 'Constitución'] },
    })
    expect(tres.facts[1]).toEqual({
      value: '3',
      label: 'sedes: Moreno, Juan B. Justo y Constitución',
    })
    const sinNombres = spec({ ...ANTIGUO_C3, branches: { count: 4, names: [] } })
    expect(sinNombres.facts[1]).toEqual({ value: '4', label: 'sedes' })
  })

  it('los meses de hasta 5 letras van completos y los demás en 3 sin punto', () => {
    const mes = (startedMonth: string) => spec({ ...MEDIO.c3, startedMonth }).facts[0].value
    expect(
      ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((m) =>
        mes(`2026-${m}`),
      ),
    ).toEqual([
      'Enero 2026',
      'Feb 2026',
      'Marzo 2026',
      'Abril 2026',
      'Mayo 2026',
      'Junio 2026',
      'Julio 2026',
      'Ago 2026',
      'Sep 2026',
      'Oct 2026',
      'Nov 2026',
      'Dic 2026',
    ])
  })

  it('un mes de inicio ilegible no genera el renglón «cuando empecé»', () => {
    expect(spec({ ...MEDIO.c3, startedMonth: 'raro' }).facts).toEqual([])
  })

  it('1 año va en singular', () => {
    const s = spec({ ...MEDIO.c3, tenure: { months: 24, unit: 'años', value: 1 } })
    expect(s.hero?.value).toBe('1 AÑO')
  })
})

describe('tarjeta 4 · Más que entrenar', () => {
  it('hero con el Aura y los cuatro datos', () => {
    expect(spec(MEDIO.c4)).toEqual({
      ref: 20264,
      n: 4,
      kicker: KICKER,
      title: 'Más que entrenar',
      hero: { value: '229', unit: 'de Aura', aura: true, mode: 'number' },
      facts: [
        { value: '3', label: 'actividades con Aura' },
        { value: '14', label: 'registros del día' },
        { value: '12', label: 'de Aura que di', aura: true },
        { value: '18', label: 'de Aura que recibí', aura: true },
      ],
    })
  })

  it('los datos en null no generan renglón', () => {
    const s = spec({ ...MEDIO.c4, activities: null, auraGiven: null })
    expect(s.facts.map((f) => f.label)).toEqual(['registros del día', 'de Aura que recibí'])
  })

  it('1 actividad y 1 registro van en singular', () => {
    const s = spec({ ...MEDIO.c4, activities: 1, checkIns: 1, auraGiven: null, auraReceived: null })
    expect(s.facts.map((f) => f.label)).toEqual(['actividad con Aura', 'registro del día'])
  })

  it('sin Aura ganada, el hero pasa a la primera actividad que haya', () => {
    const s = spec({ ...MEDIO.c4, aura: null })
    expect(s.hero).toEqual({ value: '3', unit: 'actividades con Aura', mode: 'number' })
    expect(s.facts.map((f) => f.label)).toEqual([
      'registros del día',
      'de Aura que di',
      'de Aura que recibí',
    ])
  })

  it('sin nada que mostrar no hay tarjeta', () => {
    const vacia: Card<4> = {
      n: 4,
      ref: 20264,
      aura: null,
      activities: null,
      checkIns: null,
      auraGiven: null,
      auraReceived: null,
    }
    expect(yearCardSpec(vacia)).toBeNull()
  })
})

describe('tarjeta 5 · Mi 2026 en El Templo', () => {
  it('sin sobretítulo, hero con las sesiones y cuatro datos', () => {
    expect(spec(MEDIO.c5)).toEqual({
      ref: 20265,
      n: 5,
      kicker: '',
      title: 'Mi 2026 en El Templo',
      hero: { value: '36', unit: 'sesiones', mode: 'number' },
      facts: [
        { value: '23', label: 'semanas entrenando' },
        { value: '7:00', label: 'mi hora' },
        { value: '7', label: 'meses en El Templo' },
        { value: '229', label: 'de Aura', aura: true },
      ],
    })
  })

  it('años en El Templo y datos en null sin renglón', () => {
    const s = spec({
      ...MEDIO.c5,
      weeks: 0,
      hour: null,
      tenure: { unit: 'años', value: 3 },
      aura: null,
    })
    expect(s.facts).toEqual([{ value: '3', label: 'años en El Templo' }])
  })

  it('1 año en singular', () => {
    const s = spec({
      ...MEDIO.c5,
      weeks: 0,
      hour: null,
      aura: null,
      tenure: { unit: 'años', value: 1 },
    })
    expect(s.facts).toEqual([{ value: '1', label: 'año en El Templo' }])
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

  it('las dos frases difieren a propósito: la tarjeta en primera persona, la entrada de vos', () => {
    expect(YEAR_SCREEN_COPY.welcome.cardTitle).toBe('Mi camino recién empieza')
    expect(YEAR_SCREEN_COPY.welcome.entryTitle).toBe('Tu camino en El Templo recién empieza')
  })
})

describe('yearCardSpecs y datos inesperados', () => {
  it('arma las cinco tarjetas en orden', () => {
    const specs = yearCardSpecs([MEDIO.c1, MEDIO.c2, MEDIO.c3, MEDIO.c4, MEDIO.c5])
    expect(specs.map((s) => s.title)).toEqual([
      'Mi entrenamiento',
      'Mi momento',
      'Mi camino',
      'Más que entrenar',
      'Mi 2026 en El Templo',
    ])
  })

  it('un n desconocido no genera tarjeta', () => {
    const rara = { n: 9, ref: 20269 } as unknown as YearCard
    expect(yearCardSpec(rara)).toBeNull()
    expect(yearCardSpecs([MEDIO.c1, rara])).toHaveLength(1)
  })
})

describe('reglas de texto de todas las tarjetas', () => {
  const todas: YearCardSpec[] = [
    ...yearCardSpecs([MEDIO.c1, MEDIO.c2, MEDIO.c3, MEDIO.c4, MEDIO.c5]),
    ...yearCardSpecs([MEDIO.c2, ANTIGUO_C2, ANTIGUO_C3].map((c) => c)),
    welcomeCardSpec({ months: 0, weeks: 3 }),
    welcomeCardSpec(null),
  ]

  function textosDe(s: YearCardSpec): string[] {
    return [
      s.kicker,
      s.title,
      s.hero?.value ?? '',
      s.hero?.unit ?? '',
      ...s.facts.flatMap((f) => [f.value, f.label]),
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

  it('la entrada de Mi Templo cuenta las tarjetas en singular y plural', () => {
    expect(c.entry.line(1)).toBe('1 tarjeta para compartir')
    expect(c.entry.line(5)).toBe('5 tarjetas para compartir')
    expect(c.entry.line(5).toLowerCase()).not.toContain('clase')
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
    expect(c.welcome.notice).toBe('Todavía no llegás a las 10 sesiones del resumen')
    expect(c.welcome.button).toBe('Invitar a entrenar')
    expect(c.welcome.footer).toBe(
      'Cuando llegues a 10 sesiones vas a tener tu resumen del año, con una tarjeta por cada cosa que hiciste.',
    )
  })

  it('título de la pantalla de una tarjeta', () => {
    expect(c.screenTitle('Mi momento', 2, 5)).toBe('Mi momento · 2 de 5')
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
      c.welcome.entryTitle,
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
