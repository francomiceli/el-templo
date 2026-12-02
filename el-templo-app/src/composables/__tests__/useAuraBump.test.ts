import { describe, expect, it } from 'vitest'
import { requestAuraBump, useAuraBumpRequest } from '../useAuraBump'

describe('useAuraBump (el aviso de página a encabezado)', () => {
  it('deja un pedido con la cantidad y un id', () => {
    const request = useAuraBumpRequest()
    request.value = null

    requestAuraBump(5)

    expect(request.value).toMatchObject({ amount: 5 })
    expect(typeof request.value?.id).toBe('number')
  })

  it('dos pedidos iguales seguidos traen ids distintos (los dos disparan al mirar)', () => {
    const request = useAuraBumpRequest()
    requestAuraBump(2)
    const first = request.value?.id
    requestAuraBump(2)
    expect(request.value?.id).not.toBe(first)
  })

  it('una cantidad que no es positiva se ignora y no pisa un pedido pendiente', () => {
    const request = useAuraBumpRequest()
    request.value = null
    requestAuraBump(3)
    const pending = request.value

    requestAuraBump(0)
    requestAuraBump(-1)
    requestAuraBump(Number.NaN)

    expect(request.value).toBe(pending)
  })

  it('quien lo atiende lo deja en null', () => {
    const request = useAuraBumpRequest()
    requestAuraBump(1)
    request.value = null
    expect(useAuraBumpRequest().value).toBeNull()
  })
})
