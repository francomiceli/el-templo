import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from 'src/boot/axios';
import { createLogger } from 'src/utils/logger';
import type { Revision3d, Veredicto3d } from 'src/utils/ejercicios3d-revision';

const log = createLogger('ejercicios3dRevisionStore');

export interface NuevaRevision3d {
  exerciseKey: string;
  revision: number;
  verdict: Veredicto3d;
  comment: string | null;
}

/**
 * Revisión de los ejercicios con cuerpo 3D: lo que dijo cada revisor (pasa / no pasa y su
 * comentario). GET y PUT /api/admin/exercises-3d/reviews.
 */
export const useEjercicios3dRevisionStore = defineStore('ejercicios3dRevision', () => {
  const revisiones = ref<Revision3d[]>([]);
  const cargado = ref(false);
  const loading = ref(false);
  const guardando = ref(false);
  const error = ref<string | null>(null);

  async function cargar(): Promise<void> {
    if (loading.value) return;
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<{ reviews: Revision3d[] }>('/admin/exercises-3d/reviews');
      revisiones.value = data.reviews;
      cargado.value = true;
    } catch (err: unknown) {
      log.error('No se pudieron cargar las revisiones de ejercicios 3D', {
        error: err instanceof Error ? err.message : String(err),
      });
      error.value = 'No pudimos cargar las revisiones.';
    } finally {
      loading.value = false;
    }
  }

  /** Guarda (o cambia) mi revisión de un ejercicio. Devuelve si se guardó. */
  async function guardar(nueva: NuevaRevision3d): Promise<boolean> {
    if (guardando.value) return false;
    guardando.value = true;
    error.value = null;
    try {
      const { data } = await api.put<{ review: Revision3d }>('/admin/exercises-3d/reviews', nueva);
      const guardada = data.review;
      // Una sola revisión por persona, ejercicio y versión: la nueva reemplaza a la que había.
      revisiones.value = [
        guardada,
        ...revisiones.value.filter(
          (r) =>
            r.id !== guardada.id &&
            !(
              r.exerciseKey === guardada.exerciseKey &&
              r.revision === guardada.revision &&
              r.reviewerUserId === guardada.reviewerUserId
            )
        ),
      ];
      return true;
    } catch (err: unknown) {
      log.error('No se pudo guardar la revisión del ejercicio 3D', {
        error: err instanceof Error ? err.message : String(err),
        ejercicio: nueva.exerciseKey,
      });
      error.value = 'No pudimos guardar tu revisión. Probá de nuevo.';
      return false;
    } finally {
      guardando.value = false;
    }
  }

  return { revisiones, cargado, loading, guardando, error, cargar, guardar };
});
