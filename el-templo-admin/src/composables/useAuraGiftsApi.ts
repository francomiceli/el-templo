/**
 * Cliente de los regalos de Aura del staff (fase 215, planes 08 a 10 de la API).
 *
 * Mirrors el-templo-api/src/modules/aura/gift-schemas.ts. Los errores se propagan: quien llama
 * decide qué mostrar según el estado y el `code` (ver `giftErrorCode`). Códigos 409 posibles:
 * `REGALO_YA_DADO`, `REGALO_VENCIDO`, `REGALO_NO_DISPONIBLE` (dar) y `REGALO_YA_ANULADO` (anular).
 * Un 404 sin `code` significa módulo apagado, regalo inexistente o fuera de las sedes del usuario.
 */

import axios from 'axios';
import { api } from 'src/boot/axios';
import type { GiftReasonCode } from 'src/config/gift-reasons';

export type GiftGiverKind = 'alumno' | 'profe';

export type GiftStatus = 'vigente' | 'anulado';

export interface AdminGiftItem {
  id: number;
  /** YYYY-MM-DD de la clase. */
  sessionDate: string;
  startTime: string | null;
  giverName: string;
  giverKind: GiftGiverKind;
  receiverName: string;
  reason: GiftReasonCode;
  amount: number;
  status: GiftStatus;
  voidCause: string | null;
  voidedByName: string | null;
}

export interface GiftWeek {
  /** Lunes de la semana, YYYY-MM-DD. La semana actual viene primero. */
  weekStart: string;
  studentGifts: number;
  coachGifts: number;
  attendees: number;
  /** Porcentaje de asistentes que regalaron (0 a 100). */
  giversPct: number;
}

export interface AdminGiftsResponse {
  items: AdminGiftItem[];
  /** true si la lista se cortó en el tope y faltan los regalos más viejos. */
  truncated: boolean;
  weeks: GiftWeek[];
}

/** Sesión en la que el profe dio más regalos vigentes que el umbral (la calcula el servidor). */
export interface CoachOverSession {
  /** YYYY-MM-DD de la clase, hora de la sede. */
  sessionDate: string;
  startTime: string | null;
  gifts: number;
}

export interface GiftsByCoachRow {
  userId: number;
  name: string;
  gifts: number;
  /** Sesiones que pasaron el umbral. Una API vieja puede no mandarlo. */
  overSessions: CoachOverSession[];
}

/** Regalos vigentes de cada profe en una semana de lunes a domingo (hora de la sede). */
export interface GiftsByCoach {
  /** Lunes de la semana, YYYY-MM-DD. */
  weekStart: string;
  /** Domingo de la semana, YYYY-MM-DD. */
  weekEnd: string;
  /** Umbral del aviso al profe de este gimnasio (ajuste "Aviso al profe"). */
  warnAfter: number;
  total: number;
  /** Del que más regaló al que menos. Los profes sin regalos esa semana no salen. */
  coaches: GiftsByCoachRow[];
}

export interface GiftSettings {
  coachGiftAmount: number;
  /** Cuántos regalos por sesión antes de que el profe vea el aviso (1 a 50, default 3). */
  coachGiftWarnAfter: number;
}

export interface GiftSettingsPatch {
  coachGiftAmount?: number;
  coachGiftWarnAfter?: number;
}

export interface ListGiftsParams {
  branchId?: number;
  days: 7 | 30 | 90;
  includeVoided: boolean;
}

/** Lee el `code` de un error de la API de regalos, o null si no es un error HTTP con código. */
export function giftErrorCode(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const data: unknown = err.response?.data;
  if (typeof data !== 'object' || data === null || !('code' in data)) return null;
  const code = (data as { code: unknown }).code;
  return typeof code === 'string' ? code : null;
}

export function useAuraGiftsApi() {
  async function giveAsCoach(
    attendanceId: number,
    reason: GiftReasonCode
  ): Promise<{ amount: number; giftsInSession?: number }> {
    const { data } = await api.post<{ amount: number; giftsInSession?: number }>(
      '/admin/aura/gifts',
      {
        attendanceId,
        reason,
      }
    );
    return data;
  }

  async function listGifts(params: ListGiftsParams): Promise<AdminGiftsResponse> {
    const query: Record<string, unknown> = {
      days: params.days,
      includeVoided: params.includeVoided,
    };
    if (params.branchId !== undefined) query.branchId = params.branchId;
    const { data } = await api.get<AdminGiftsResponse>('/admin/aura/gifts', { params: query });
    return data;
  }

  /** `weeksBack`: 0 = la semana actual, 1 = la anterior, etc. (el servidor admite hasta 52). */
  async function giftsByCoach(params: {
    branchId?: number;
    weeksBack: number;
  }): Promise<GiftsByCoach> {
    const query: Record<string, unknown> = { weeksBack: params.weeksBack };
    if (params.branchId !== undefined) query.branchId = params.branchId;
    const { data } = await api.get<GiftsByCoach>('/admin/aura/gifts/by-coach', {
      params: query,
    });
    return data;
  }

  async function voidGift(id: number): Promise<void> {
    await api.post(`/admin/aura/gifts/${id}/void`);
  }

  async function getSettings(): Promise<GiftSettings> {
    const { data } = await api.get<GiftSettings>('/admin/aura/gift-settings');
    return data;
  }

  /** Manda solo los campos que cambiaron; la respuesta trae siempre los dos valores. */
  async function saveSettings(patch: GiftSettingsPatch): Promise<GiftSettings> {
    const { data } = await api.put<GiftSettings>('/admin/aura/gift-settings', patch);
    return data;
  }

  return { giveAsCoach, listGifts, giftsByCoach, voidGift, getSettings, saveSettings };
}
