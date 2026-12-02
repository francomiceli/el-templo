import { describe, expect, it } from 'vitest'
import { requestAuraBump, useAuraBumpRequest, type AuraBumpRequest } from '../useAuraBump'

/** Lee el pedido sin que TypeScript lo dé por null tras haberlo dejado en null. */
function pending(): AuraBumpRequest | null {
  return useAuraBumpRequest().value
}

describe('useAuraBump (el aviso de página a encabezado)', () => {
  it('deja un pedido con la cantidad y un id', () => {
    const request = useAuraBumpRequest()
    request.value = null

    requestAuraBump(5)

    expect(pending()).toMatchObject({ amount: 5 })
    expect(typeof pending()?.id).toBe('number')
  })

  it('dos pedidos iguales seguidos traen ids distintos (los dos disparan al mirar)', () => {
    const request = useAuraBumpRequest()
    requestAuraBump(2)
    const first = pending()?.id
    requestAuraBump(2)
    expect(pending()?.id).not.toBe(first)
  })

  it('una cantidad que no es positiva se ignora y no pisa un pedido pendiente', () => {
    const request = useAuraBumpRequest()
    request.value = null
    requestAuraBump(3)
    const before = pending()

    requestAuraBump(0)
    requestAuraBump(-1)
    requestAuraBump(Number.NaN)

    expect(pending()).toBe(before)
  })

  it('quien lo atiende lo deja en null', () => {
    const request = useAuraBumpRequest()
    requestAuraBump(1)
    request.value = null
    expect(useAuraBumpRequest().value).toBeNull()
  })
})
