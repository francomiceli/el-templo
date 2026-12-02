import { ref } from 'vue'

/**
 * Sketch 047: aviso de "el contador de Aura tiene que latir y contar N puntos" entre Mi Templo (que
 * anota al alumno) y el encabezado de Mi Templo (que vive en MainLayout, fuera de la página, así que la
 * página no tiene una referencia a él). La página llama a `requestAuraBump`; el encabezado mira
 * `useAuraBumpRequest`, anima y lo deja en null. Es un pedido de un solo uso: cada llamada trae un `id`
 * nuevo, así dos anotaciones seguidas de la misma cantidad también disparan.
 */
export interface AuraBumpRequest {
  amount: number
  id: number
}

const request = ref<AuraBumpRequest | null>(null)
let lastId = 0

/** Pide que el contador cuente `amount` puntos. Una cantidad que no es positiva se ignora. */
export function requestAuraBump(amount: number): void {
  if (!(amount > 0)) return
  lastId += 1
  request.value = { amount, id: lastId }
}

/** El pedido pendiente (quien lo atiende lo deja en null). */
export function useAuraBumpRequest() {
  return request
}
