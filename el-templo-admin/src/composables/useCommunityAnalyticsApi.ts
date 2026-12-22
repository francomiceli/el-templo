/**
 * Pedidos de Analíticas → Comunidad (fase 231): los números de la pantalla y la lista de
 * personas detrás de cada número. `cleanup()` cancela lo que siga en vuelo.
 */

import { ref } from 'vue';
import { api } from 'src/boot/axios';
import { extractError } from 'src/utils/extract-error';
import type { CommunityFilters, CommunityNumbers, PeopleList } from 'src/types/community-analytics';

function buildParams(filters: CommunityFilters): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  if (filters.branchId !== undefined) params.branchId = filters.branchId;
  if (filters.country !== undefined) params.country = filters.country;
  if (filters.quincena !== undefined) params.quincena = filters.quincena;
  return params;
}

export function useCommunityAnalyticsApi() {
  const loading = ref(false);
  const error = ref<string | null>(null);
  const controllers = new Set<AbortController>();

  async function getNumbers(filters: CommunityFilters = {}): Promise<CommunityNumbers> {
    const controller = new AbortController();
    controllers.add(controller);
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<CommunityNumbers>('/admin/analytics/community/numbers', {
        params: buildParams(filters),
        signal: controller.signal,
      });
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando los números de comunidad');
      throw err;
    } finally {
      controllers.delete(controller);
      loading.value = false;
    }
  }

  /** `listKey` es el que mandó la API en el número que se tocó; no se arma acá. */
  async function getPeople(filters: CommunityFilters, listKey: string): Promise<PeopleList> {
    const controller = new AbortController();
    controllers.add(controller);
    try {
      const { data } = await api.get<PeopleList>('/admin/analytics/community/people', {
        params: { ...buildParams(filters), list: listKey },
        signal: controller.signal,
      });
      return data;
    } finally {
      controllers.delete(controller);
    }
  }

  function cleanup() {
    for (const controller of controllers) controller.abort();
    controllers.clear();
    loading.value = false;
    error.value = null;
  }

  return {
    loading,
    error,
    getNumbers,
    getPeople,
    cleanup,
  };
}
