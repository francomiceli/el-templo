/**
 * Cliente del Aura que da el gimnasio (2026-12-08).
 *
 * Mirrors el-templo-api/src/modules/aura/grant-schemas.ts. Solo dueño y admin pueden dar, listar
 * y anular. Los errores se propagan: quien llama muestra `grantErrorMessage(err)`. Códigos:
 * `AURA_GRANT_ALUMNOS_INVALIDOS` (400, con `memberIds`), `AURA_GRANT_YA_ANULADA` (409) y 404 si la
 * entrega no existe.
 */

import axios from 'axios';
import { api } from 'src/boot/axios';

export type GrantStatus = 'vigente' | 'anulado';

export interface CreateGrantInput {
  memberIds: number[];
  amount: number;
  reason: string;
}

export interface CreateGrantResult {
  batchKey: string;
  count: number;
  amount: number;
}

export interface GrantRecipient {
  grantId: number;
  userId: number;
  name: string;
  status: GrantStatus;
}

export interface GrantBatch {
  batchKey: string;
  /** ISO 8601. */
  createdAt: string;
  amount: number;
  reason: string;
  /** Quién del staff la dio (solo lo ve el staff; el alumno ve al gimnasio). */
  grantedBy: { id: number; name: string } | null;
  recipients: GrantRecipient[];
}

/** Largos que valida el servidor (mirror de `grant-rules.ts`). */
export const GRANT_LIMITS = {
  minAmount: 1,
  maxAmount: 10000,
  minReason: 3,
  maxReason: 150,
  maxMembers: 200,
} as const;

interface GrantErrorBody {
  code?: unknown;
  message?: unknown;
  memberIds?: unknown;
}

function errorBody(err: unknown): GrantErrorBody | null {
  if (!axios.isAxiosError(err)) return null;
  const data: unknown = err.response?.data;
  return typeof data === 'object' && data !== null ? (data as GrantErrorBody) : null;
}

/** `code` del error de la API, o null si no es un error HTTP con código. */
export function grantErrorCode(err: unknown): string | null {
  const code = errorBody(err)?.code;
  return typeof code === 'string' ? code : null;
}

/** Ids rechazados por `AURA_GRANT_ALUMNOS_INVALIDOS` (vacío si el error no los trae). */
export function grantInvalidMemberIds(err: unknown): number[] {
  const ids = errorBody(err)?.memberIds;
  return Array.isArray(ids) ? ids.filter((id): id is number => typeof id === 'number') : [];
}

/** Mensaje en español para mostrar: el del servidor si lo mandó, si no uno genérico. */
export function grantErrorMessage(err: unknown, fallback: string): string {
  const message = errorBody(err)?.message;
  return typeof message === 'string' && message.length > 0 ? message : fallback;
}

export function useAuraGrantsApi() {
  async function createGrant(input: CreateGrantInput): Promise<CreateGrantResult> {
    const { data } = await api.post<CreateGrantResult>('/admin/aura/grants', input);
    return data;
  }

  async function listGrants(limit?: number): Promise<GrantBatch[]> {
    const { data } = await api.get<{ items: GrantBatch[] }>('/admin/aura/grants', {
      params: limit !== undefined ? { limit } : {},
    });
    return data.items;
  }

  /** Sin `memberIds` anula todo lo vigente de la entrega. */
  async function voidGrant(batchKey: string, memberIds?: number[]): Promise<void> {
    await api.post(`/admin/aura/grants/${batchKey}/void`, memberIds ? { memberIds } : {});
  }

  return { createGrant, listGrants, voidGrant };
}
