import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 223, plan 11 (D-13, T-223-45, T-223-48): el cliente de la API de compartir. Lo que fija: las
// rutas y los cuerpos son los del contrato del plan 06, `target` se limpia antes de salir, los
// errores no se atrapan, y NINGÚN pedido lleva la foto.

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import {
  cleanShareBackground,
  cleanShareTarget,
  fetchShareContext,
  postShareEvent,
} from '../share-api'
import type { ShareContext } from '../types'

const CONTEXT: ShareContext = {
  eligible: true,
  code: 'FRAN-7K2Q',
  shareUrl: 'https://example.test/invitacion/FRAN-7K2Q',
  instagramHandle: 'eltemplomdp',
  accessesPerInvitation: 3,
  auraOffer: 2,
}

// Una foto de verdad pesa megas: cualquier cosa que se le parezca en un pedido hace fallar el test.
const PHOTO = `data:image/jpeg;base64,${'QUJD'.repeat(50)}`

/** Todo lo que fue a la red en los pedidos simulados, como texto. */
function everythingSent(): string {
  const calls = [...vi.mocked(api.get).mock.calls, ...vi.mocked(api.post).mock.calls]
  return JSON.stringify(calls)
}

describe('fetchShareContext', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
  })

  it('con pieza pide el contexto con kind y ref', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: CONTEXT })
    const result = await fetchShareContext({ kind: 'week', ref: 20261130 })
    expect(api.get).toHaveBeenCalledWith('/members/share/context', {
      params: { kind: 'week', ref: 20261130 },
    })
    expect(result).toEqual(CONTEXT)
  })

  it('sin pieza pide el contexto sin kind ni ref', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: CONTEXT })
    await fetchShareContext(null)
    const [url, config] = vi.mocked(api.get).mock.calls[0]
    expect(url).toBe('/members/share/context')
    expect(config?.params).toBeUndefined()
  })

  it('expone tal cual un contexto no elegible (menores)', async () => {
    const notEligible: ShareContext = {
      eligible: false,
      code: null,
      shareUrl: null,
      instagramHandle: null,
      accessesPerInvitation: null,
      auraOffer: null,
    }
    vi.mocked(api.get).mockResolvedValue({ data: notEligible })
    expect(await fetchShareContext(null)).toEqual(notEligible)
  })

  it('no atrapa errores: los deja pasar a quien llama', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('sin red'))
    await expect(fetchShareContext(null)).rejects.toThrow('sin red')
  })
})

describe('postShareEvent', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    vi.mocked(api.post).mockResolvedValue({ data: { auraAwarded: 2 } })
  })

  it('manda kind, ref y event, y devuelve el Aura acreditada', async () => {
    const result = await postShareEvent({ kind: 'week', ref: 20261130 }, 'shared')
    expect(api.post).toHaveBeenCalledWith('/members/share/events', {
      kind: 'week',
      ref: 20261130,
      event: 'shared',
    })
    expect(result).toEqual({ auraAwarded: 2 })
  })

  it('manda cada uno de los cuatro eventos del contrato', async () => {
    for (const event of ['presented', 'opened', 'shared', 'shared_result'] as const) {
      await postShareEvent({ kind: 'invite', ref: 0 }, event)
    }
    const events = vi.mocked(api.post).mock.calls.map((c) => (c[1] as { event: string }).event)
    expect(events).toEqual(['presented', 'opened', 'shared', 'shared_result'])
  })

  it('manda target limpio solo si queda algo', async () => {
    await postShareEvent({ kind: 'invite', ref: 0 }, 'shared_result', 'com.instagram.android')
    expect(vi.mocked(api.post).mock.calls[0][1]).toMatchObject({ target: 'com.instagram.android' })
  })

  it('no manda target si es null, vacío o queda vacío al limpiarlo', async () => {
    await postShareEvent({ kind: 'invite', ref: 0 }, 'shared', null)
    await postShareEvent({ kind: 'invite', ref: 0 }, 'shared', '')
    await postShareEvent({ kind: 'invite', ref: 0 }, 'shared', '  ')
    await postShareEvent({ kind: 'invite', ref: 0 }, 'shared', '!!! ???')
    for (const call of vi.mocked(api.post).mock.calls) {
      expect(call[1]).not.toHaveProperty('target')
    }
  })

  it('no atrapa errores: los deja pasar a quien llama', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('500'))
    await expect(postShareEvent({ kind: 'invite', ref: 0 }, 'presented')).rejects.toThrow('500')
  })
})

// 2026-12-21: con qué salió la pieza (foto propia, video o un fondo de El Templo), para los informes.
describe('postShareEvent: con qué salió la pieza', () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset()
    vi.mocked(api.post).mockResolvedValue({ data: { auraAwarded: 0 } })
  })

  const KEY = { kind: 'week', ref: 20261130 } as const
  const sentBody = (call = 0) => vi.mocked(api.post).mock.calls[call][1] as Record<string, unknown>

  it('con foto manda media "photo" y nunca el fondo, aunque llegue uno', async () => {
    await postShareEvent(KEY, 'shared', null, { media: 'photo', background: 'anillas' })
    expect(sentBody()).toEqual({ kind: 'week', ref: 20261130, event: 'shared', media: 'photo' })
  })

  it('con video manda media "video" sin fondo', async () => {
    await postShareEvent(KEY, 'shared', null, { media: 'video' })
    expect(sentBody()).toEqual({ kind: 'week', ref: 20261130, event: 'shared', media: 'video' })
  })

  it('sin foto ni video manda media "none" y el fondo elegido', async () => {
    await postShareEvent(KEY, 'shared', null, { media: 'none', background: 'templo' })
    expect(sentBody()).toEqual({
      kind: 'week',
      ref: 20261130,
      event: 'shared',
      media: 'none',
      background: 'templo',
    })
  })

  it('un fondo que el servidor rechazaría no viaja: el compartido no puede dar 400 por eso', async () => {
    await postShareEvent(KEY, 'shared', null, { media: 'none', background: 'Con Espacios' })
    await postShareEvent(KEY, 'shared', null, { media: 'none', background: 'a'.repeat(21) })
    await postShareEvent(KEY, 'shared', null, { media: 'none', background: null })
    await postShareEvent(KEY, 'shared', null, { media: 'none' })
    for (let i = 0; i < 4; i++) {
      expect(sentBody(i)).toEqual({ kind: 'week', ref: 20261130, event: 'shared', media: 'none' })
    }
  })

  it('solo viaja con "shared": los otros eventos no lo llevan', async () => {
    for (const event of ['presented', 'opened', 'shared_result'] as const) {
      await postShareEvent(KEY, event, null, { media: 'photo' })
    }
    for (let i = 0; i < 3; i++) {
      expect(sentBody(i)).not.toHaveProperty('media')
      expect(sentBody(i)).not.toHaveProperty('background')
    }
  })

  it('sin el dato el cuerpo es el de siempre', async () => {
    await postShareEvent(KEY, 'shared', 'com.whatsapp')
    await postShareEvent(KEY, 'shared', 'com.whatsapp', null)
    expect(Object.keys(sentBody(0)).sort()).toEqual(['event', 'kind', 'ref', 'target'])
    expect(Object.keys(sentBody(1)).sort()).toEqual(['event', 'kind', 'ref', 'target'])
  })
})

describe('cleanShareBackground', () => {
  it('deja pasar los fondos de la app', () => {
    for (const id of ['anillas', 'barra', 'templo']) expect(cleanShareBackground(id)).toBe(id)
  })

  it('devuelve null con mayúsculas, espacios, más de 20 caracteres o algo que no es texto', () => {
    expect(cleanShareBackground('Anillas')).toBeNull()
    expect(cleanShareBackground('las anillas')).toBeNull()
    expect(cleanShareBackground('a'.repeat(21))).toBeNull()
    expect(cleanShareBackground('')).toBeNull()
    expect(cleanShareBackground(null)).toBeNull()
    expect(cleanShareBackground(3)).toBeNull()
  })
})

describe('cleanShareTarget', () => {
  it('deja pasar letras, números, punto, guion bajo, dos puntos y guion', () => {
    expect(cleanShareTarget('com.whatsapp:Share_1-a')).toBe('com.whatsapp:Share_1-a')
  })

  it('saca los caracteres raros y los espacios de los bordes', () => {
    expect(cleanShareTarget('  com.insta gram/<b>x  ')).toBe('com.instagrambx')
  })

  it('recorta a 100 caracteres', () => {
    expect(cleanShareTarget('a'.repeat(250))).toHaveLength(100)
  })

  it('devuelve null si no es un string o queda vacío', () => {
    expect(cleanShareTarget(undefined)).toBeNull()
    expect(cleanShareTarget(null)).toBeNull()
    expect(cleanShareTarget(42)).toBeNull()
    expect(cleanShareTarget('???')).toBeNull()
  })
})

describe('la foto no viaja (D-13)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    vi.mocked(api.get).mockResolvedValue({ data: CONTEXT })
    vi.mocked(api.post).mockResolvedValue({ data: { auraAwarded: 0 } })
  })

  it('ningún pedido del cliente lleva la foto', async () => {
    await fetchShareContext({ kind: 'week', ref: 20261130 })
    await fetchShareContext(null)
    for (const event of ['presented', 'opened', 'shared', 'shared_result'] as const) {
      await postShareEvent({ kind: 'week', ref: 20261130 }, event, 'com.whatsapp')
    }
    const sent = everythingSent()
    expect(sent).not.toContain('data:')
    expect(sent).not.toContain('base64')
    expect(sent).not.toContain(PHOTO.slice(40))
  })

  it('aunque algo enorme se cuele en target, sale recortado a 100 caracteres', async () => {
    await postShareEvent({ kind: 'week', ref: 20261130 }, 'shared', PHOTO.repeat(100))
    const body = vi.mocked(api.post).mock.calls[0][1] as { target: string }
    expect(body.target.length).toBeLessThanOrEqual(100)
    expect(everythingSent().length).toBeLessThan(PHOTO.length)
  })

  it('los cuerpos solo tienen las claves del contrato', async () => {
    await postShareEvent({ kind: 'week', ref: 20261130 }, 'shared', 'com.whatsapp')
    const body = vi.mocked(api.post).mock.calls[0][1] as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['event', 'kind', 'ref', 'target'])
  })
})
