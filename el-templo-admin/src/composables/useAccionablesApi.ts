/**
 * Cliente de los textos de accionables del profe y de la preferencia "Ocultar viñetas" (fase 222).
 *
 * Mirrors el-templo-api/src/modules/accionables/routes.ts. Los errores se propagan: quien llama
 * decide qué mostrar. Los textos son solo de admin y dueño (la API responde 403 al resto); la
 * preferencia la guarda cualquier rol de asistencia y la toma del token, no manda ids.
 */

import { api } from 'src/boot/axios';
import type { AccionableGroupKey, AccionableText, AccionableTextItem } from 'src/types/accionables';

const BASE = '/admin/attendance/accionables';

export function useAccionablesApi() {
  async function listTexts(): Promise<AccionableTextItem[]> {
    const { data } = await api.get<{ groups: AccionableTextItem[] }>(`${BASE}/texts`);
    return data.groups;
  }

  async function saveText(
    key: AccionableGroupKey,
    text: AccionableText
  ): Promise<AccionableTextItem> {
    const { data } = await api.put<AccionableTextItem>(`${BASE}/texts/${key}`, text);
    return data;
  }

  /** Vuelve al texto original: la API borra el texto propio y devuelve el de fábrica. */
  async function resetText(key: AccionableGroupKey): Promise<AccionableTextItem> {
    const { data } = await api.delete<AccionableTextItem>(`${BASE}/texts/${key}`);
    return data;
  }

  /** Guarda la preferencia por profe y devuelve el valor guardado. */
  async function saveHideBullets(hide: boolean): Promise<boolean> {
    const { data } = await api.put<{ hideBullets: boolean }>(`${BASE}/preference`, {
      hideBullets: hide,
    });
    return data.hideBullets;
  }

  return { listTexts, saveText, resetText, saveHideBullets };
}
