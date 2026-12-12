/**
 * Ajustes de "compartir" del admin (fase 223, plan 05, D-16).
 *
 * Wrapper delgado sobre `/api/admin/share/*`
 * (el-templo-api/src/modules/share/admin-routes.ts): la cuenta de Instagram de
 * cada sede y, desde la fase 227 (D-15), el acceso a compartir (interruptor
 * «abrir a todos» + alumnos del grupo de prueba). Solo el dueño o un admin
 * pueden usarlo (el servidor responde 403 al resto).
 *
 * Mismo patrón que `useCommunicationsApi.ts`: refs `loading`/`error`, `api` de
 * `boot/axios`, `extractError` y `cleanup()` sin `onUnmounted`.
 */

import { ref } from 'vue';
import { api } from 'src/boot/axios';
import { extractError } from 'src/utils/extract-error';

export interface BranchInstagram {
  branchId: number;
  name: string;
  address: string | null;
  isVirtual: boolean;
  instagramHandle: string | null;
}

/** Alumno del grupo de prueba de compartir (fase 227, D-15). */
export interface ShareAccessMember {
  id: number;
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
}

/** Vista del acceso a compartir: interruptor «abrir a todos» + alumnos de prueba. */
export interface ShareAccessView {
  open: boolean;
  members: ShareAccessMember[];
}

export function useShareSettingsApi() {
  const loading = ref(false);
  const error = ref<string | null>(null);

  /** Sedes activas del gimnasio con su cuenta de Instagram. */
  async function getBranchInstagram(): Promise<BranchInstagram[]> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<{ branches: BranchInstagram[] }>('/admin/share/instagram');
      return data.branches;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudieron cargar las cuentas de Instagram');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /** Guarda la cuenta de una sede. `null` la borra. */
  async function updateBranchInstagram(
    branchId: number,
    handle: string | null
  ): Promise<BranchInstagram> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.put<BranchInstagram>(`/admin/share/instagram/${branchId}`, {
        handle,
      });
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo guardar la cuenta de Instagram');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /** Acceso a compartir del gimnasio: interruptor y alumnos de prueba (fase 227, D-15). */
  async function getShareAccess(): Promise<ShareAccessView> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<ShareAccessView>('/admin/share/access');
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudieron cargar los ajustes de compartir');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * Guarda el interruptor y/o la lista de alumnos de prueba (al menos uno de los
   * dos; hasta 200 alumnos). Devuelve la vista guardada.
   */
  async function updateShareAccess(input: {
    open?: boolean;
    userIds?: number[];
  }): Promise<ShareAccessView> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.put<ShareAccessView>('/admin/share/access', input);
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo guardar el grupo de prueba');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  function cleanup() {
    loading.value = false;
    error.value = null;
  }

  return {
    loading,
    error,
    getBranchInstagram,
    updateBranchInstagram,
    getShareAccess,
    updateShareAccess,
    cleanup,
  };
}
