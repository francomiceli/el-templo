import { describe, expect, it } from 'vitest'
import {
  buildAgoraCover,
  coverCardState,
  coverEncuentrosLink,
  monthNameFromStart,
  type AgoraCoverBoardView,
  type AgoraCoverGateView,
  type AgoraCoverInput,
  type CoverPlace,
} from '../agora-cover'
import type { OlimpoBoardData, OlimpoMe, OlimpoRow } from 'src/types/agora'

// Sketch 048 (variante D): la portada de Ágora como función pura, un caso por cada estado del sketch.

const NAMES = ['Martina', 'Joaquín', 'Lucía', 'Tomás', 'Sofía', 'Nicolás', 'Camila', 'Bruno']

/** Una fila como la manda el servidor: puesto, empate y Aura ya calculados. */
function row(over: Partial<OlimpoRow> & { rank: number; aura: number }, i = 0): OlimpoRow {
  return {
    shared: false,
    repeat: false,
    firstName: NAMES[i % NAMES.length],
    lastInitial: 'G',
    photoUrl: null,
    isMe: false,
    ...over,
  }
}

/** Filas por Auras descendentes, con puesto deportivo (1, 1, 3) y la marca de empate. */
function rowsOf(auras: number[]): OlimpoRow[] {
  return auras.map((aura, i) => {
    const rank = 1 + auras.filter((a) => a > aura).length
    const same = auras.filter((a) => a === aura).length
    return row({ rank, aura, shared: same > 1, repeat: i > 0 && auras[i - 1] === aura }, i)
  })
}

const ME_OUT: OlimpoMe = {
  kind: 'puesto',
  rank: 34,
  aura: 38,
  tiedWith: 2,
  above: { rank: 33, aura: 40 },
  branchName: null,
}
const ME_NONE: OlimpoMe = {
  kind: 'sin_aura',
  rank: null,
  aura: 0,
  tiedWith: 0,
  above: null,
  branchName: null,
}

function board(rows: OlimpoRow[], me: OlimpoMe | null, cut: OlimpoBoardData['cut'] = null) {
  return { rows, cut, me } satisfies OlimpoBoardData
}

function input(over: Partial<AgoraCoverInput> = {}): AgoraCoverInput {
  return {
    access: { canSee: true, reason: 'ok' },
    board: board(rowsOf([124, 118, 117, 115, 109]), ME_OUT),
    scopeName: 'Mario Bravo',
    monthStart: '2026-12-01',
    firstVisit: false,
    ...over,
  }
}

function boardView(over: Partial<AgoraCoverInput> = {}): AgoraCoverBoardView {
  const view = buildAgoraCover(input(over))
  expect(view?.kind).toBe('board')
  return view as AgoraCoverBoardView
}

function gateView(over: Partial<AgoraCoverInput> = {}): AgoraCoverGateView {
  const view = buildAgoraCover(input(over))
  expect(view?.kind).toBe('gate')
  return view as AgoraCoverGateView
}

const text = (v: AgoraCoverBoardView) => v.sub.map((p) => p.text).join('')
const names = (v: AgoraCoverBoardView) => v.places.map((p) => (p.empty ? null : p.name))

describe('monthNameFromStart', () => {
  it('saca el mes del primer día que manda el servidor', () => {
    expect(monthNameFromStart('2026-12-01')).toBe('diciembre')
    expect(monthNameFromStart('2027-01-01')).toBe('enero')
  })
  it('una fecha que no se entiende da null (la tarjeta dice "este mes")', () => {
    expect(monthNameFromStart(null)).toBeNull()
    expect(monthNameFromStart('diciembre')).toBeNull()
  })
})

describe('estado 1: fuera de los 10 (el caso más común)', () => {
  it('número, lugar y a cuánto del puesto de arriba, con lo fuerte aparte', () => {
    const v = boardView()
    expect(v.title).toBe('Tu Aura de diciembre')
    expect(v.auraText).toBe('38')
    expect(v.auraMuted).toBe(false)
    expect(v.head).toBe('Vas 34.º en Mario Bravo.')
    expect(text(v)).toBe('Estás a 2 de Aura del puesto de arriba.')
    expect(v.sub.filter((p) => p.strong).map((p) => p.text)).toEqual(['2 de Aura'])
    expect(v.topLabel).toBe('Este mes en Mario Bravo')
    expect(v.cta).toBe('Ver más')
    expect(v.leader).toBe(false)
  })

  it('el de arriba es un número: ningún texto de la tarjeta nombra a quien está ahí', () => {
    const v = boardView({
      board: board(rowsOf([124, 118, 117]), {
        ...ME_OUT,
        above: { rank: 33, aura: 41 },
      }),
    })
    expect(text(v)).toBe('Estás a 3 de Aura del puesto de arriba.')
    const nombres = v.places.map((p) => (p.empty ? '' : p.name))
    for (const n of nombres) expect(text(v) + (v.head ?? '')).not.toContain(n)
  })

  it('con 1.234 de Aura usa el separador de miles', () => {
    const v = boardView({ board: board(rowsOf([2000]), { ...ME_OUT, aura: 1234 }) })
    expect(v.auraText).toBe('1.234')
  })

  it('sin `above` (servidor viejo) no inventa la distancia', () => {
    const v = boardView({ board: board(rowsOf([124]), { ...ME_OUT, above: null }) })
    expect(text(v)).toBe('Seguí sumando para subir de puesto.')
  })

  it('los tres primeros salen como llegan, con puesto y Aura', () => {
    const v = boardView()
    expect(names(v)).toEqual(['Martina G.', 'Joaquín G.', 'Lucía G.'])
    const first = v.places[0] as Extract<CoverPlace, { empty: false }>
    expect(first.rankText).toBe('1.º')
    expect(first.auraText).toBe('124')
    expect(first.group).toBe(false)
  })
})

describe('estado 2: primera visita', () => {
  it('la segunda frase pasa a explicar de dónde sale el Aura; el lugar sigue igual', () => {
    const v = boardView({ firstVisit: true })
    expect(v.head).toBe('Vas 34.º en Mario Bravo.')
    expect(text(v)).toBe('El Aura la sumás con cada clase y cada entrenamiento.')
  })
  it('sin Aura todavía también cambia la frase', () => {
    const v = boardView({ firstVisit: true, board: board(rowsOf([8, 5]), ME_NONE) })
    expect(v.head).toBe('Todavía no sumaste Aura este mes.')
    expect(text(v)).toBe('El Aura la sumás con cada clase y cada entrenamiento.')
  })
  it('en una sede vacía sigue diciendo qué lugar le espera (la frase sirve más)', () => {
    const v = boardView({ firstVisit: true, board: board([], ME_NONE) })
    expect(text(v)).toBe('Tu próxima clase te deja 1.º en Mario Bravo.')
  })
})

describe('estado 3: día 2 del mes (empates y casi sin datos)', () => {
  // Dos van 1.º con 8 y 21 comparten el 3.º con 5: 8 de esos 21 en la lista y 13 más por el corte.
  const auras = [8, 8, 5, 5, 5, 5, 5, 5, 5, 5]
  const dia2 = board(rowsOf(auras), ME_NONE, { more: 13, aura: 5 })

  it('sin Aura: el número va atenuado en 0 y la frase dice qué falta', () => {
    const v = boardView({ board: dia2 })
    expect(v.auraText).toBe('0')
    expect(v.auraMuted).toBe(true)
    expect(v.head).toBe('Todavía no sumaste Aura este mes.')
    expect(text(v)).toBe('Con tu próxima clase entrás al Olimpo.')
  })

  it('los dos primeros comparten el 1.º y se ven con su nombre', () => {
    const v = boardView({ board: dia2 })
    expect(v.places[0]).toMatchObject({ rankText: '1.º', name: 'Martina G.', group: false })
    expect(v.places[1]).toMatchObject({ rankText: '1.º', name: 'Joaquín G.', group: false })
  })

  it('el 3.º lo comparten 21: dice "21 comparten" con tres caras', () => {
    const v = boardView({ board: dia2 })
    const third = v.places[2]
    expect(third).toMatchObject({ rankText: '3.º', name: '21 comparten', group: true, auraText: '5' })
    expect(third.empty ? [] : third.faces).toHaveLength(3)
  })

  it('si dos del mismo puesto ya van con nombre, el último cuenta solo a los que no tienen lugar', () => {
    // 2.º, 2.º y 2.º con 10 en total: dos con nombre, el tercer lugar cuenta a los 8 restantes más él.
    const b = board(rowsOf([9, 7, 7, 7, 7, 7, 7, 7, 7, 7]), ME_NONE)
    const v = boardView({ board: b })
    expect(names(v)).toEqual(['Martina G.', 'Joaquín G.', '8 comparten'])
    expect(v.places[2]).toMatchObject({ rankText: '2.º', group: true })
  })

  it('un empate que entra entero en la tarjeta no se agrupa', () => {
    const v = boardView({ board: board(rowsOf([9, 9, 9, 4]), ME_NONE) })
    expect(names(v)).toEqual(['Martina G.', 'Joaquín G.', 'Lucía G.'])
    expect(v.places.every((p) => !p.empty && !p.group)).toBe(true)
  })

  it('el corte no se mezcla con otra Aura: quien quedó afuera con menos no suma al grupo', () => {
    // La última fila tiene 5; el corte es de 5. El 1.º (8) no es afectado.
    const v = boardView({ board: dia2 })
    expect(v.places[0]).toMatchObject({ group: false, name: 'Martina G.' })
  })
})

describe('estado 4: sede sin nadie', () => {
  const vacia = board([], ME_NONE)

  it('número en 0 atenuado y qué lugar le espera; tres lugares vacíos', () => {
    const v = boardView({ board: vacia, scopeName: 'Av. Diagonal' })
    expect(v.auraText).toBe('0')
    expect(v.auraMuted).toBe(true)
    expect(v.head).toBe('Todavía no hay nadie este mes.')
    expect(text(v)).toBe('Tu próxima clase te deja 1.º en Av. Diagonal.')
    expect(v.sub.filter((p) => p.strong).map((p) => p.text)).toEqual(['1.º en Av. Diagonal'])
    expect(v.topLabel).toBe('Este mes en Av. Diagonal')
    expect(v.places).toEqual([
      { empty: true, rankText: '1.º' },
      { empty: true, rankText: '2.º' },
      { empty: true, rankText: '3.º' },
    ])
  })
  it('con uno solo, los otros dos lugares quedan vacíos', () => {
    const v = boardView({ board: board(rowsOf([40]), ME_NONE) })
    expect(v.places.map((p) => p.empty)).toEqual([false, true, true])
    expect(v.places[1]).toEqual({ empty: true, rankText: '2.º' })
  })
})

describe('estado 5: va 1.º', () => {
  const primero = (rows: OlimpoRow[], over: Partial<OlimpoMe> = {}) =>
    board(rows, {
      kind: 'puesto',
      rank: 1,
      aura: rows[0]?.aura ?? 0,
      tiedWith: 0,
      above: null,
      branchName: null,
      ...over,
    })

  it('le lleva X de Aura a quien le sigue, y su lugar dice "Vos"', () => {
    const rows = rowsOf([124, 118, 117]).map((r, i) => (i === 0 ? { ...r, isMe: true } : r))
    const v = boardView({ board: primero(rows) })
    expect(v.head).toBe('Vas 1.º en Mario Bravo.')
    expect(text(v)).toBe('Le llevás 6 de Aura a quien te sigue.')
    expect(v.leader).toBe(true)
    expect(names(v)[0]).toBe('Vos')
    expect((v.places[0] as { isMe: boolean }).isMe).toBe(true)
  })
  it('compartiendo el 1.º no hay distancia: dice con cuántos lo comparte', () => {
    const rows = rowsOf([30, 30, 25])
    const v = boardView({ board: primero(rows, { tiedWith: 1 }) })
    expect(text(v)).toBe('Compartís el puesto con 1 más.')
  })
  it('lo compartido usa "N más" (nada de nombres)', () => {
    const v = boardView({ board: primero(rowsOf([30, 30, 30]), { tiedWith: 2 }) })
    expect(text(v)).toBe('Compartís el puesto con 2 más.')
  })
  it('solo en la lista: nadie a quien llevarle Aura', () => {
    const v = boardView({ board: primero(rowsOf([30])) })
    expect(text(v)).toBe('Todavía nadie más sumó Aura este mes.')
  })
})

describe('estado 6: no puede ver el Olimpo (oculto, menor, sin plan)', () => {
  it('oculto: cartel con botón al Perfil, sin número, sin puestos y sin nombres', () => {
    const v = gateView({
      access: { canSee: false, reason: 'oculto' },
      board: null,
    })
    expect(v.title).toBe('El Olimpo de El Templo')
    expect(v.cta).toBe('Ir a mi Perfil')
    expect(v.action).toBe('perfil')
    expect('auraText' in v).toBe(false)
    expect('places' in v).toBe(false)
  })
  it('aunque la respuesta trajera una lista, el cartel no la usa', () => {
    const v = gateView({ access: { canSee: false, reason: 'oculto' } })
    expect(JSON.stringify(v)).not.toContain('Martina')
    expect(JSON.stringify(v)).not.toContain('124')
  })
  it('menor: sin botón (la tarjeta no es tocable)', () => {
    const v = gateView({ access: { canSee: false, reason: 'menor' }, board: null })
    expect(v.cta).toBeNull()
    expect(v.action).toBeNull()
  })
  it('sin plan: lleva a los planes', () => {
    const v = gateView({ access: { canSee: false, reason: 'sin_plan' }, board: null })
    expect(v.action).toBe('planes')
    expect(v.cta).toBe('Ver planes')
  })
  it('ningún cartel nombra a quien se ocultó ni usa la palabra prohibida', () => {
    for (const reason of ['oculto', 'menor', 'sin_plan'] as const) {
      const v = gateView({ access: { canSee: false, reason }, board: null })
      const todo = `${v.title} ${v.body} ${v.cta ?? ''} ${v.aria}`.toLowerCase()
      expect(todo).not.toContain(['ran', 'king'].join(''))
      expect(todo).not.toContain('ocult')
    }
  })
})

describe('otros casos de la respuesta', () => {
  it('todavía no llegó la lista: no hay nada que dibujar', () => {
    expect(buildAgoraCover(input({ board: null }))).toBeNull()
  })
  it('quien mira es del equipo: sin número ni lugar, solo los primeros', () => {
    const v = boardView({ board: board(rowsOf([30, 20]), null) })
    expect(v.title).toBe('Aura del mes')
    expect(v.auraText).toBeNull()
    expect(v.head).toBeNull()
    expect(v.sub).toEqual([])
    expect(names(v)).toEqual(['Martina G.', 'Joaquín G.', null])
  })
  it('mirando la sede de otro lado: sin número, dice dónde suma', () => {
    const me: OlimpoMe = { ...ME_NONE, kind: 'otra_sede', branchName: 'Mario Bravo' }
    const v = boardView({ board: board(rowsOf([30]), me) })
    expect(v.auraText).toBeNull()
    expect(v.head).toBe('Tu Aura suma en Mario Bravo.')
  })
  it('sin el nombre de la sede no queda un hueco en el texto', () => {
    const v = boardView({ scopeName: null })
    expect(v.head).toBe('Vas 34.º en tu sede.')
    expect(v.topLabel).toBe('Este mes en tu sede')
  })
  it('sin la fecha del mes el título dice "este mes"', () => {
    expect(boardView({ monthStart: null }).title).toBe('Tu Aura de este mes')
  })
  it('el texto para el lector de pantalla junta el número, el lugar y los tres primeros', () => {
    const aria = boardView().aria
    expect(aria).toContain('Tu Aura de diciembre')
    expect(aria).toContain('38 de Aura.')
    expect(aria).toContain('Vas 34.º en Mario Bravo.')
    expect(aria).toContain('Puesto 1: Martina G., 124 de Aura')
    expect(aria.endsWith('Ver más')).toBe(true)
  })
})

describe('estados 7 y 8: encuentros (sin próximos y con novedad)', () => {
  // Sketch 050: el enlace vive en el rótulo ENCUENTROS: texto corto y nombre accesible largo.
  it('con más de un próximo, el enlace cuenta cuántos hay', () => {
    expect(coverEncuentrosLink(2, 5)).toEqual({ text: 'Ver los 2', aria: 'Ver los 2 encuentros' })
    expect(coverEncuentrosLink(30, 0)).toEqual({ text: 'Ver los 30', aria: 'Ver los 30 encuentros' })
  })
  it('con un solo próximo y pasados, el enlace lleva a los que ya pasaron', () => {
    expect(coverEncuentrosLink(1, 3)).toEqual({
      text: 'Ya pasaron',
      aria: 'Encuentros que ya pasaron',
    })
  })
  it('sin próximos pero con pasados, también', () => {
    expect(coverEncuentrosLink(0, 1)).toEqual({
      text: 'Ya pasaron',
      aria: 'Encuentros que ya pasaron',
    })
  })
  it('sin nada que ver no hay enlace', () => {
    expect(coverEncuentrosLink(0, 0)).toBeNull()
    expect(coverEncuentrosLink(1, 0)).toBeNull()
  })
})

describe('coverCardState: tarjeta, esqueleto o aviso de error', () => {
  const view = buildAgoraCover(input())
  it('con la tarjeta armada, listo (aunque haya un error de otra cosa)', () => {
    expect(
      coverCardState({ view, metaLoaded: true, olimpoStatus: 'ok', boardStatus: 'error' }),
    ).toBe('ready')
  })
  it('antes de la primera respuesta: esqueleto, o error si esa carga falló', () => {
    expect(
      coverCardState({ view: null, metaLoaded: false, olimpoStatus: 'loading', boardStatus: undefined }),
    ).toBe('loading')
    expect(
      coverCardState({ view: null, metaLoaded: false, olimpoStatus: 'idle', boardStatus: undefined }),
    ).toBe('loading')
    expect(
      coverCardState({ view: null, metaLoaded: false, olimpoStatus: 'error', boardStatus: undefined }),
    ).toBe('error')
  })
  it('con el acceso ya conocido, falla solo la lista del mes', () => {
    expect(
      coverCardState({ view: null, metaLoaded: true, olimpoStatus: 'ok', boardStatus: 'loading' }),
    ).toBe('loading')
    expect(
      coverCardState({ view: null, metaLoaded: true, olimpoStatus: 'ok', boardStatus: undefined }),
    ).toBe('loading')
    expect(
      coverCardState({ view: null, metaLoaded: true, olimpoStatus: 'ok', boardStatus: 'error' }),
    ).toBe('error')
  })
})
