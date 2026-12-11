import { api } from 'src/boot/axios'
import type { AchievementsResponse } from './achievement-types'

// Fase 226 (plan 10): cliente de `GET /members/share/achievements`. La app llama sin el prefijo
// `/api`, igual que `year-api.ts`.
//
// NO atrapa errores: decide quien llama (la barra de Mi Templo, «Mis hazañas» y el aviso). La ruta
// no lleva parámetros: el alumno sale del token. La respuesta tiene solo números y códigos; las
// palabras las arma `achievement-copy.ts`.

export async function fetchAchievements(): Promise<AchievementsResponse> {
  const { data } = await api.get<AchievementsResponse>('/members/share/achievements')
  return data
}
