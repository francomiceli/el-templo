/**
 * Fase 224 (D-13): consulta de un código de invitación para el staff.
 *
 * Wrapper de GET /admin/referrals/code-lookup?code=X. Solo lee: no toca el cupo (D-10).
 * Mismo molde que `useInvitationReportApi`: refs `loading`/`error`, `extractError` y
 * `cleanup()` (sin hook de desmontaje: el caller es dueño del ciclo).
 */

import { ref } from 'vue';
import { api } from 'src/boot/axios';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import type { InvitationCodeLookup } from 'src/types/report';

const log = createLogger('useInvitationCodeLookupApi');

export function useInvitationCodeLookupApi() {
  const loading = ref(false);
  const error = ref<string | null>(null);

  /** Devuelve el resultado o null si el servidor rechazó el pedido (el motivo queda en `error`). */
  async function lookupCode(code: string): Promise<InvitationCodeLookup | null> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<InvitationCodeLookup>('/admin/referrals/code-lookup', {
        params: { code },
      });
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo consultar el código');
      log.warn('No se pudo consultar el código de invitación', { error: error.value });
      return null;
    } finally {
      loading.value = false;
    }
  }

  function cleanup() {
    loading.value = false;
    error.value = null;
  }

  return { loading, error, lookupCode, cleanup };
}
