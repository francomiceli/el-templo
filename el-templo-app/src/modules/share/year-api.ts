import { api } from 'src/boot/axios'
import type { YearSummaryResponse } from './year-types'

// Fase 225 (plan 06): cliente de `GET /members/share/year`. La app llama sin el prefijo `/api`,
// igual que `share-api.ts`.
//
// NO atrapa errores: decide quien llama (la entrada de Mi Templo y la página del resumen). La ruta
// no lleva parámetros: el alumno sale del token.

export async function fetchYearSummary(): Promise<YearSummaryResponse> {
  const { data } = await api.get<YearSummaryResponse>('/members/share/year')
  return data
}
