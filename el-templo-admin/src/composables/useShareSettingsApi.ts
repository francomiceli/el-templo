/**
 * Ajustes de "compartir" del admin (fase 223, plan 05, D-16).
 *
 * Wrapper delgado sobre `/api/admin/share/*`
 * (el-templo-api/src/modules/share/admin-routes.ts): hoy, la cuenta de
 * Instagram de cada sede. Solo el dueño o un admin pueden usarlo (el servidor
 * responde 403 al resto).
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

  function cleanup() {
    loading.value = false;
    error.value = null;
  }

  return { loading, error, getBranchInstagram, updateBranchInstagram, cleanup };
}
