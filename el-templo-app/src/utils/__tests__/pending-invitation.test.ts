import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import {
  PENDING_INVITATION_KEY,
  PENDING_INVITATION_MAX_AGE_MS,
  clearPendingInvitation,
  isDefinitiveInvitationReason,
  normalizeInvitationCode,
  readPendingInvitation,
  readPendingInvitationPiece,
  rememberPhoneForActivation,
  savePendingInvitation,
  takeRememberedPhone,
  type PendingInvitationStorage,
} from '../pending-invitation'

function memoryStorage(): PendingInvitationStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

describe('pending-invitation (Fase 194-28)', () => {
  let storage: ReturnType<typeof memoryStorage>
  beforeEach(() => {
    storage = memoryStorage()
  })

  it('guarda normalizado (mayúsculas, trim) y lo lee de vuelta', () => {
    expect(savePendingInvitation(storage, '  abc-123 ', 1_000)).toBe(true)
    expect(readPendingInvitation(storage, 1_000)).toBe('ABC-123')
  })

  it('lo guarda con timestamp: expira pasados 7 días y se borra al leerlo', () => {
    savePendingInvitation(storage, 'ABC-123', 0)
    expect(readPendingInvitation(storage, PENDING_INVITATION_MAX_AGE_MS)).toBe('ABC-123')
    expect(readPendingInvitation(storage, PENDING_INVITATION_MAX_AGE_MS + 1)).toBeNull()
    expect(storage.data.has(PENDING_INVITATION_KEY)).toBe(false)
  })

  it('clearPendingInvitation lo borra', () => {
    savePendingInvitation(storage, 'ABC-123')
    clearPendingInvitation(storage)
    expect(readPendingInvitation(storage)).toBeNull()
  })

  it('un código inválido no se guarda (vacío, > 24, caracteres raros, no string)', () => {
    expect(savePendingInvitation(storage, '')).toBe(false)
    expect(savePendingInvitation(storage, '   ')).toBe(false)
    expect(savePendingInvitation(storage, 'A'.repeat(25))).toBe(false)
    expect(savePendingInvitation(storage, 'AB CD')).toBe(false)
    expect(savePendingInvitation(storage, 'AB<script>')).toBe(false)
    expect(savePendingInvitation(storage, undefined)).toBe(false)
    expect(savePendingInvitation(storage, 123)).toBe(false)
    expect(storage.data.size).toBe(0)
  })

  it('un código inválido NO pisa uno válido ya guardado', () => {
    savePendingInvitation(storage, 'ABC-123')
    savePendingInvitation(storage, 'mal código!')
    expect(readPendingInvitation(storage)).toBe('ABC-123')
  })

  it('un valor corrupto o manipulado se trata como vacío y se limpia', () => {
    storage.setItem(PENDING_INVITATION_KEY, 'no es json')
    expect(readPendingInvitation(storage)).toBeNull()
    expect(storage.data.has(PENDING_INVITATION_KEY)).toBe(false)

    storage.setItem(PENDING_INVITATION_KEY, JSON.stringify({ code: '<x>', savedAt: Date.now() }))
    expect(readPendingInvitation(storage)).toBeNull()

    storage.setItem(PENDING_INVITATION_KEY, JSON.stringify({ code: 'ABC' }))
    expect(readPendingInvitation(storage)).toBeNull()
  })

  describe('pieza del pendiente (fase 224-10, D-03)', () => {
    const week = { kind: 'week' as const, ref: 1 }

    it('guarda código y pieza, y la lee con el mismo código', () => {
      savePendingInvitation(storage, 'fran-7k2q', 1_000, week)
      expect(readPendingInvitation(storage, 1_000)).toBe('FRAN-7K2Q')
      expect(readPendingInvitationPiece(storage, 1_000, 'FRAN-7K2Q')).toEqual(week)
      expect(readPendingInvitationPiece(storage, 1_000, 'fran-7k2q')).toEqual(week)
    })

    it('guardar el mismo código sin pieza conserva la pieza', () => {
      savePendingInvitation(storage, 'FRAN-7K2Q', 1_000, week)
      savePendingInvitation(storage, 'FRAN-7K2Q', 2_000)
      expect(readPendingInvitationPiece(storage, 2_000, 'FRAN-7K2Q')).toEqual(week)
    })

    it('guardar con null borra la pieza', () => {
      savePendingInvitation(storage, 'FRAN-7K2Q', 1_000, week)
      savePendingInvitation(storage, 'FRAN-7K2Q', 2_000, null)
      expect(readPendingInvitationPiece(storage, 2_000, 'FRAN-7K2Q')).toBeNull()
      expect(readPendingInvitation(storage, 2_000)).toBe('FRAN-7K2Q')
    })

    it('guardar otro código sin pieza no hereda la anterior', () => {
      savePendingInvitation(storage, 'FRAN-7K2Q', 1_000, week)
      savePendingInvitation(storage, 'OTRO-1234', 2_000)
      expect(readPendingInvitationPiece(storage, 2_000, 'OTRO-1234')).toBeNull()
      expect(readPendingInvitationPiece(storage, 2_000, 'FRAN-7K2Q')).toBeNull()
    })

    it('otro código, vencido o sin pendiente da null', () => {
      expect(readPendingInvitationPiece(storage, 0, 'FRAN-7K2Q')).toBeNull()
      savePendingInvitation(storage, 'FRAN-7K2Q', 0, week)
      expect(readPendingInvitationPiece(storage, 0, 'OTRO-1234')).toBeNull()
      expect(readPendingInvitationPiece(storage, 0, 'mal código!')).toBeNull()
      expect(readPendingInvitationPiece(storage, PENDING_INVITATION_MAX_AGE_MS, 'FRAN-7K2Q')).toEqual(
        week,
      )
      expect(
        readPendingInvitationPiece(storage, PENDING_INVITATION_MAX_AGE_MS + 1, 'FRAN-7K2Q'),
      ).toBeNull()
    })

    it('una pieza corrupta o inventada da null, pero el código se sigue leyendo', () => {
      for (const piece of [{ kind: 'story', ref: 1 }, { kind: 'week', ref: -3 }, 'week', 7, null]) {
        storage.setItem(
          PENDING_INVITATION_KEY,
          JSON.stringify({ code: 'FRAN-7K2Q', savedAt: 1_000, piece }),
        )
        expect(readPendingInvitationPiece(storage, 1_000, 'FRAN-7K2Q')).toBeNull()
        expect(readPendingInvitation(storage, 1_000)).toBe('FRAN-7K2Q')
      }
    })

    it('lo guardado antes de la fase (code y savedAt) se lee igual, sin pieza', () => {
      storage.setItem(PENDING_INVITATION_KEY, JSON.stringify({ code: 'FRAN-7K2Q', savedAt: 1_000 }))
      expect(readPendingInvitation(storage, 1_000)).toBe('FRAN-7K2Q')
      expect(readPendingInvitationPiece(storage, 1_000, 'FRAN-7K2Q')).toBeNull()
    })

    it('guardar sobre un valor viejo sin pieza no inventa una', () => {
      storage.setItem(PENDING_INVITATION_KEY, JSON.stringify({ code: 'FRAN-7K2Q', savedAt: 1_000 }))
      savePendingInvitation(storage, 'FRAN-7K2Q', 2_000)
      expect(readPendingInvitationPiece(storage, 2_000, 'FRAN-7K2Q')).toBeNull()
      expect(JSON.parse(storage.getItem(PENDING_INVITATION_KEY) ?? '{}')).toEqual({
        code: 'FRAN-7K2Q',
        savedAt: 2_000,
      })
    })

    it('una pieza inválida pasada a save no se guarda', () => {
      savePendingInvitation(storage, 'FRAN-7K2Q', 1_000, { kind: 'week', ref: -1 })
      expect(readPendingInvitationPiece(storage, 1_000, 'FRAN-7K2Q')).toBeNull()
      expect(readPendingInvitation(storage, 1_000)).toBe('FRAN-7K2Q')
    })
  })

  it('normalizeInvitationCode acepta el formato PREFIJO-XXXX', () => {
    expect(normalizeInvitationCode('fran-a3b2')).toBe('FRAN-A3B2')
    expect(normalizeInvitationCode('A'.repeat(24))).toBe('A'.repeat(24))
  })

  it('motivos definitivos vs. dependientes del invitador', () => {
    for (const reason of [
      'invitee_is_member',
      'invitee_recent_member',
      'invitee_recent_invitation',
      'self_invite',
      'inviter_not_found',
      'invitee_other_country',
    ]) {
      expect(isDefinitiveInvitationReason(reason)).toBe(true)
    }
    expect(isDefinitiveInvitationReason('inviter_quota_exhausted')).toBe(false)
    expect(isDefinitiveInvitationReason('inviter_not_member')).toBe(false)
    expect(isDefinitiveInvitationReason('phone_taken')).toBe(false)
    expect(isDefinitiveInvitationReason(null)).toBe(false)
    expect(isDefinitiveInvitationReason(undefined)).toBe(false)
  })

  it('el teléfono del registro se recuerda en memoria y se consume una sola vez', () => {
    expect(takeRememberedPhone()).toBeNull()
    rememberPhoneForActivation(' 11 5555-1234 ')
    expect(takeRememberedPhone()).toBe('11 5555-1234')
    expect(takeRememberedPhone()).toBeNull()
    rememberPhoneForActivation('   ')
    expect(takeRememberedPhone()).toBeNull()
    rememberPhoneForActivation(undefined)
    expect(takeRememberedPhone()).toBeNull()
  })
})
