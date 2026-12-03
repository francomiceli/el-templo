/**
 * Cliente de los encuentros del admin (fase 219, D-24).
 *
 * Mirrors el-templo-api/src/modules/encuentros/admin-routes.ts. Los errores se propagan: quien llama
 * decide qué mostrar (el mensaje en español del servidor viaja en `response.data.message`; ver
 * `extractError`). Lectura: owner, admin y admin_sede (solo encuentros de sus sedes). Escritura: owner y
 * admin. Un reservable no tiene lista propia (`attendees` da 400): sus anotados salen de `slotDetail`.
 */

import { api } from 'src/boot/axios';
import { createLogger } from 'src/utils/logger';
import type { SlotDetailView } from 'src/types/scheduling';
import type {
  AddDatesResult,
  AdminEncuentroAttendees,
  AdminEncuentroDetail,
  AdminEncuentroSummary,
  CancelEncuentroResult,
  CreateEncuentroBody,
  CreateEncuentroResult,
  EncuentroDraftDetail,
  EncuentroDraftListItem,
  ReservableSchedule,
  UpdateEncuentroBody,
} from 'src/types/encuentros';

const log = createLogger('useEncuentrosApi');

export function useEncuentrosApi() {
  /** Endpoint de subida de la portada, para `useImageUpload().uploadImage(file, coverUploadEndpoint)`. */
  const coverUploadEndpoint = '/admin/encuentros/cover-upload-url';

  async function list(from: string, to: string): Promise<AdminEncuentroSummary[]> {
    try {
      const { data } = await api.get<{ encuentros: AdminEncuentroSummary[] }>('/admin/encuentros', {
        params: { from, to },
      });
      return data.encuentros;
    } catch (err: unknown) {
      log.error('No se pudieron cargar los encuentros', { from, to, error: errorText(err) });
      throw err;
    }
  }

  async function listSchedules(): Promise<ReservableSchedule[]> {
    try {
      const { data } = await api.get<{ schedules: ReservableSchedule[] }>(
        '/admin/encuentros/schedules'
      );
      return data.schedules;
    } catch (err: unknown) {
      log.error('No se pudieron cargar los horarios de Reservas', { error: errorText(err) });
      throw err;
    }
  }

  async function get(id: number): Promise<AdminEncuentroDetail> {
    try {
      const { data } = await api.get<AdminEncuentroDetail>(`/admin/encuentros/${id}`);
      return data;
    } catch (err: unknown) {
      log.error('No se pudo cargar el encuentro', { id, error: errorText(err) });
      throw err;
    }
  }

  async function create(body: CreateEncuentroBody): Promise<CreateEncuentroResult> {
    try {
      const { data } = await api.post<CreateEncuentroResult>('/admin/encuentros', body);
      return data;
    } catch (err: unknown) {
      log.error('No se pudo publicar el encuentro', { error: errorText(err) });
      throw err;
    }
  }

  async function update(id: number, body: UpdateEncuentroBody): Promise<AdminEncuentroDetail> {
    try {
      const { data } = await api.patch<AdminEncuentroDetail>(`/admin/encuentros/${id}`, body);
      return data;
    } catch (err: unknown) {
      log.error('No se pudo guardar el encuentro', { id, error: errorText(err) });
      throw err;
    }
  }

  async function cancel(id: number): Promise<CancelEncuentroResult> {
    try {
      const { data } = await api.post<CancelEncuentroResult>(`/admin/encuentros/${id}/cancel`);
      return data;
    } catch (err: unknown) {
      log.error('No se pudo cancelar el encuentro', { id, error: errorText(err) });
      throw err;
    }
  }

  /** Suma fechas a un grupo (hasta 5 por pedido; el servidor cuida el tope de 6 en total). */
  async function addDates(id: number, dates: string[]): Promise<AddDatesResult> {
    try {
      const { data } = await api.post<AddDatesResult>(`/admin/encuentros/${id}/dates`, { dates });
      return data;
    } catch (err: unknown) {
      log.error('No se pudieron sumar las fechas', { id, error: errorText(err) });
      throw err;
    }
  }

  /** Anotados de un encuentro "Asisto". Un reservable da 400: usar `slotDetail`. */
  async function attendees(id: number): Promise<AdminEncuentroAttendees> {
    try {
      const { data } = await api.get<AdminEncuentroAttendees>(`/admin/encuentros/${id}/attendees`);
      return data;
    } catch (err: unknown) {
      log.error('No se pudieron cargar los anotados', { id, error: errorText(err) });
      throw err;
    }
  }

  /** Reservas de un horario en una fecha (anotados de un encuentro reservable). */
  async function slotDetail(scheduleId: number, date: string): Promise<SlotDetailView> {
    try {
      const { data } = await api.get<SlotDetailView>(
        `/admin/scheduling/schedules/${scheduleId}/detail`,
        { params: { date } }
      );
      return data;
    } catch (err: unknown) {
      log.error('No se pudo cargar el detalle del horario', {
        scheduleId,
        date,
        error: errorText(err),
      });
      throw err;
    }
  }

  // ── Borradores del asistente (mig 0374): solo owner y admin; un id ajeno o inexistente da 404 ──

  /** Borradores del gimnasio, el último guardado primero. */
  async function listDrafts(): Promise<EncuentroDraftListItem[]> {
    try {
      const { data } = await api.get<EncuentroDraftListItem[]>('/admin/encuentros/borradores');
      return data;
    } catch (err: unknown) {
      log.error('No se pudieron cargar los borradores', { error: errorText(err) });
      throw err;
    }
  }

  async function getDraft(id: number): Promise<EncuentroDraftDetail> {
    try {
      const { data } = await api.get<EncuentroDraftDetail>(`/admin/encuentros/borradores/${id}`);
      return data;
    } catch (err: unknown) {
      log.error('No se pudo cargar el borrador', { id, error: errorText(err) });
      throw err;
    }
  }

  /** Guarda un borrador nuevo; devuelve su id. */
  async function createDraft(form: Record<string, unknown>): Promise<number> {
    try {
      const { data } = await api.post<{ id: number }>('/admin/encuentros/borradores', { form });
      return data.id;
    } catch (err: unknown) {
      log.error('No se pudo guardar el borrador', { error: errorText(err) });
      throw err;
    }
  }

  /** Pisa el formulario de un borrador ya guardado. */
  async function updateDraft(id: number, form: Record<string, unknown>): Promise<number> {
    try {
      const { data } = await api.put<{ id: number }>(`/admin/encuentros/borradores/${id}`, {
        form,
      });
      return data.id;
    } catch (err: unknown) {
      log.error('No se pudo guardar el borrador', { id, error: errorText(err) });
      throw err;
    }
  }

  async function deleteDraft(id: number): Promise<void> {
    try {
      await api.delete(`/admin/encuentros/borradores/${id}`);
    } catch (err: unknown) {
      log.error('No se pudo borrar el borrador', { id, error: errorText(err) });
      throw err;
    }
  }

  /** Sin estado ni suscripciones que soltar: existe para cumplir el contrato de los composables. */
  function cleanup(): void {
    // nada que liberar
  }

  return {
    coverUploadEndpoint,
    list,
    listSchedules,
    get,
    create,
    update,
    cancel,
    addDates,
    attendees,
    slotDetail,
    listDrafts,
    getDraft,
    createDraft,
    updateDraft,
    deleteDraft,
    cleanup,
  };
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
