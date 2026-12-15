import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setActivePinia, createPinia } from 'pinia'

const resume = vi.hoisted(() => ({ clearResumePoint: vi.fn(() => Promise.resolve()) }))
vi.mock('src/modules/share/share-resume', () => resume)

import { useSharePieceStore } from '../useSharePieceStore'
import type { PendingPiece } from 'src/modules/share/piece-spec'

// Fase 223, plan 11 (D-13): el store solo recuerda qué pieza se va a compartir. La foto no pasa por
// acá.

const PIECE: PendingPiece = {
  key: { kind: 'invite', ref: 0 },
  content: {
    kicker: 'Invitá a alguien',
    hero: { value: '3', unit: 'sesiones gratis' },
    exercises: [],
    messageLead: 'Vení a entrenar conmigo',
  },
  compact: true,
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

describe('useSharePieceStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resume.clearResumePoint.mockClear()
  })

  it('arranca sin pieza', () => {
    expect(useSharePieceStore().pending).toBeNull()
  })

  it('open(pieza) la guarda', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    expect(store.pending?.key).toEqual({ kind: 'invite', ref: 0 })
    expect(store.pending?.compact).toBe(true)
  })

  it('open() con otra pieza reemplaza a la anterior', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    store.open({ ...PIECE, key: { kind: 'week', ref: 20261130 }, compact: false })
    expect(store.pending?.key.kind).toBe('week')
  })

  it('clear() la saca', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    store.clear()
    expect(store.pending).toBeNull()
  })

  it('reset() la saca', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    store.reset()
    expect(store.pending).toBeNull()
  })

  it('markShared() anota la pieza una sola vez y wasShared() la reconoce', () => {
    const store = useSharePieceStore()
    store.markShared({ kind: 'week', ref: 20261207 })
    store.markShared({ kind: 'week', ref: 20261207 })
    expect(store.sharedKeys).toHaveLength(1)
    expect(store.wasShared({ kind: 'week', ref: 20261207 })).toBe(true)
    expect(store.wasShared({ kind: 'month', ref: 20261207 })).toBe(false)
    expect(store.wasShared({ kind: 'week', ref: 20261130 })).toBe(false)
  })

  it('clear() NO borra lo compartido; reset() sí (T-227-30)', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    store.markShared({ kind: 'month', ref: 202611 })
    store.clear()
    expect(store.wasShared({ kind: 'month', ref: 202611 })).toBe(true)
    store.reset()
    expect(store.wasShared({ kind: 'month', ref: 202611 })).toBe(false)
    expect(store.sharedKeys).toEqual([])
  })

  it('arranca sin marca de haber vuelto de la cámara; open() no la pone', () => {
    const store = useSharePieceStore()
    expect(store.resumed).toBe(false)
    store.open(PIECE)
    expect(store.resumed).toBe(false)
  })

  it('resume(pieza) repone la pieza y deja la marca para toda la apertura', () => {
    const store = useSharePieceStore()
    store.resume(PIECE)
    expect(store.pending?.key).toEqual({ kind: 'invite', ref: 0 })
    expect(store.resumed).toBe(true)
    // La pantalla de compartir limpia la pieza al salir: la marca sigue (el layout la mira después).
    store.clear()
    expect(store.pending).toBeNull()
    expect(store.resumed).toBe(true)
  })

  it('reset() baja la marca y borra lo anotado en el teléfono; clear() no lo toca', () => {
    const store = useSharePieceStore()
    store.resume(PIECE)
    store.clear()
    expect(resume.clearResumePoint).not.toHaveBeenCalled()
    store.reset()
    expect(store.resumed).toBe(false)
    expect(resume.clearResumePoint).toHaveBeenCalledTimes(1)
  })

  it('el estado del store no tiene ningún campo de foto', () => {
    const store = useSharePieceStore()
    store.open(PIECE)
    expect(Object.keys(store.$state)).toEqual(['pending', 'sharedKeys', 'resumed'])
    expect(JSON.stringify(store.$state)).not.toMatch(/photo|foto/i)
  })

  it('el texto del store no menciona photo ni foto fuera de los comentarios', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../useSharePieceStore.ts', import.meta.url)),
      'utf8',
    )
    expect(stripComments(source)).not.toMatch(/photo|foto/i)
  })

  it('el store no persiste nada: sin almacenamiento ni plugin de persistencia', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../useSharePieceStore.ts', import.meta.url)),
      'utf8',
    )
    expect(stripComments(source)).not.toMatch(/localStorage|sessionStorage|Preferences|persist/)
  })
})
