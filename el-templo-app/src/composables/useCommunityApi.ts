import { api } from 'src/boot/axios'
import type { EncuentroAttendeesView } from 'src/types/encuentros'
import type {
  CommunityVisibilityChange,
  CommunityVisibilityResponse,
  ConsentAnswer,
  DayAttendees,
  SlotAttendees,
} from 'src/types/community'

/**
 * Cliente de la comunidad (fase 214): anotados de un horario, visibilidad propia, aviso visto y
 * reporte de foto. Los errores se propagan: cada pantalla mapea 404 / 429 a su texto.
 * Las listas de anotados no se guardan en ningún store.
 */
export function useCommunityApi() {
  async function getSlotAttendees(scheduleId: number, date: string): Promise<SlotAttendees> {
    const response = await api.get<SlotAttendees>(
      `/members/scheduling/slots/${scheduleId}/${date}/attendees`,
    )
    return response.data
  }

  /** Fase 219: anotados de un encuentro en modo "Asisto" (un reservable da 404: usa la hoja del horario). */
  async function getEncuentroAttendees(encuentroId: number): Promise<EncuentroAttendeesView> {
    const response = await api.get<EncuentroAttendeesView>(
      `/members/encuentros/${encuentroId}/attendees`,
    )
    return response.data
  }

  /**
   * Primeras caras de los anotados de todos los horarios de una sede en un día (fila de la
   * Reservas). No cuenta como "abrir la lista". Sin `branchId` el servidor usa la sede del alumno.
   */
  async function getDayAttendees(date: string, branchId?: number): Promise<DayAttendees> {
    const params: Record<string, string | number> = { date }
    if (branchId) params.branchId = branchId
    const response = await api.get<DayAttendees>('/members/scheduling/day-attendees', { params })
    return response.data
  }

  /**
   * Fase 218: guarda UN interruptor (`general`, `attendees` u `olimpo`) y devuelve el estado
   * completo que decide el servidor. Nunca se manda el `visible` heredado en el mismo cuerpo.
   */
  async function setVisibility(
    change: CommunityVisibilityChange,
  ): Promise<CommunityVisibilityResponse> {
    const response = await api.put<CommunityVisibilityResponse>(
      '/members/scheduling/attendees/visibility',
      change,
    )
    return response.data
  }

  /**
   * Fase 219.1: responde el pop-up de la comunidad. La app manda solo la versión del texto que vio:
   * la huella la calcula el servidor. Devuelve la misma forma que `setVisibility`.
   */
  async function answerConsent(body: {
    answer: ConsentAnswer
    textVersion: string
    appVersion: string | null
  }): Promise<CommunityVisibilityResponse> {
    const response = await api.post<CommunityVisibilityResponse>(
      '/members/scheduling/attendees/consent',
      body,
    )
    return response.data
  }

  async function markNoticeSeen(): Promise<void> {
    await api.post('/members/scheduling/attendees/notice-seen')
  }

  async function reportPhoto(photoId: number): Promise<void> {
    await api.post(`/members/profile-photos/${photoId}/report`)
  }

  /** Fase 219.1 (DP-22): el alumno quita la foto de la ficha de la comunidad (no borra ninguna foto). */
  async function hideFichaPhoto(): Promise<void> {
    await api.delete('/members/profile-photo/ficha')
  }

  function cleanup() {
    // No subscriptions or timers to clean up
  }

  return {
    getSlotAttendees,
    getEncuentroAttendees,
    getDayAttendees,
    setVisibility,
    answerConsent,
    hideFichaPhoto,
    markNoticeSeen,
    reportPhoto,
    cleanup,
  }
}
