import { describe, it, expect, beforeEach, vi } from 'vitest'

// Fase 224, plan 10: el cliente de las rutas públicas de la invitación. Fija las rutas y los
// cuerpos del contrato del plan 05, y que los errores no se atrapan.

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { fetchPublicInvitation, postInvitationOpen } from '../invitation-public-api'

describe('fetchPublicInvitation', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
  })

  it('pide la ruta pública del código y devuelve data', async () => {
    const data = { status: 'ok', inviterFirstName: 'Fran', branchLabel: null, accesses: 3 }
    vi.mocked(api.get).mockResolvedValue({ data })
    await expect(fetchPublicInvitation('FRAN-7K2Q')).resolves.toEqual(data)
    expect(api.get).toHaveBeenCalledWith('/public/invitations/FRAN-7K2Q')
  })

  it('codifica el código en la ruta', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { status: 'not_found' } })
    await fetchPublicInvitation('a/b?c')
    expect(api.get).toHaveBeenCalledWith('/public/invitations/a%2Fb%3Fc')
  })

  it('no atrapa los errores', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('red'))
    await expect(fetchPublicInvitation('FRAN-7K2Q')).rejects.toThrow('red')
  })
})

describe('postInvitationOpen', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
  })

  it('manda la pieza en el cuerpo', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: undefined })
    await postInvitationOpen('FRAN-7K2Q', { kind: 'week', ref: 1 })
    expect(api.post).toHaveBeenCalledWith('/public/invitations/FRAN-7K2Q/opens', {
      kind: 'week',
      ref: 1,
    })
  })

  it('sin pieza manda el cuerpo vacío', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: undefined })
    await postInvitationOpen('FRAN-7K2Q', null)
    expect(api.post).toHaveBeenCalledWith('/public/invitations/FRAN-7K2Q/opens', {})
  })

  it('no atrapa los errores', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('429'))
    await expect(postInvitationOpen('FRAN-7K2Q', null)).rejects.toThrow('429')
  })
})
