import { describe, expect, it } from 'vitest'
import { AGORA_NOTICE_TABLE, isAgoraPushRoute, parseAgoraDeepLink } from '../agora-deep-link'

// Fase 221 (D-20, Propuesta 14, D-29, DP-29, T-221-76/77): la dirección de Ágora que trae el aviso del lunes. La
// validación es exacta: dos formas y ninguna más (misma cautela que T-219-45 con la ruta de un encuentro).

describe('isAgoraPushRoute', () => {
  it.each(['/agora', '/agora?semana=pasada&sedes=todas', '/agora?semana=esta&sedes=todas'])(
    'acepta %s',
    (route) => {
      expect(isAgoraPushRoute(route)).toBe(true)
    },
  )

  it.each([
    '/agora/',
    '/agora?semana=pasada',
    '/agora?sedes=todas',
    '/agora?sedes=todas&semana=pasada',
    '/agora?semana=otra&sedes=todas',
    '/agora?semana=pasada&sedes=12',
    '/agora?semana=pasada&sedes=todas&x=1',
    '/agora?semana=pasada&sedes=todas#x',
    '/agora/../profile',
    '//agora',
    '/agoraX',
    'https://otro.sitio/agora',
    ' /agora',
    '/agora\n',
    '',
  ])('rechaza %j', (route) => {
    expect(isAgoraPushRoute(route)).toBe(false)
  })
})

describe('AGORA_NOTICE_TABLE', () => {
  it('es la tabla semanal: la que el servidor usa para el aviso (olimpoTable("semana"))', () => {
    expect(AGORA_NOTICE_TABLE).toBe('semana')
  })
})

describe('parseAgoraDeepLink', () => {
  it('la semana pasada en todas las sedes, de la tabla semanal', () => {
    expect(parseAgoraDeepLink({ semana: 'pasada', sedes: 'todas' })).toEqual({
      table: 'semana',
      period: 'pasada',
      scope: 'todas',
    })
  })

  it('esta semana en todas las sedes', () => {
    expect(parseAgoraDeepLink({ semana: 'esta', sedes: 'todas' })).toEqual({
      table: 'semana',
      period: 'esta',
      scope: 'todas',
    })
  })

  it.each([
    ['query vacía', {}],
    ['solo semana', { semana: 'pasada' }],
    ['solo sedes', { sedes: 'todas' }],
    ['semana desconocida', { semana: 'otra', sedes: 'todas' }],
    ['sedes distinto de todas', { semana: 'pasada', sedes: '12' }],
    ['semana como arreglo', { semana: ['pasada', 'esta'], sedes: 'todas' }],
    ['sedes como arreglo', { semana: 'pasada', sedes: ['todas'] }],
    ['valores numéricos', { semana: 1, sedes: 'todas' }],
    ['null', null],
    ['undefined', undefined],
    ['un texto', 'semana=pasada'],
    ['un número', 3],
    ['un arreglo', ['pasada', 'todas']],
  ])('da null con %s', (_name, query) => {
    expect(parseAgoraDeepLink(query)).toBeNull()
  })

  it('ignora parámetros de más, sin romper', () => {
    expect(parseAgoraDeepLink({ semana: 'pasada', sedes: 'todas', x: '1' })).toEqual({
      table: 'semana',
      period: 'pasada',
      scope: 'todas',
    })
  })
})
