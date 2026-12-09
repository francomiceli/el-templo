// Module: share — link que viaja con la pieza (fase 223, plan 06, D-19 y D-32)
//
// El link de una pieza es el de invitación del alumno (`/invitacion/<CODIGO>`)
// más la marca de qué pieza era, con los mismos nombres `utm_*` que ya captura la
// app (`attribution.ts`). Nada más: ni el nombre, ni una tienda de apps (D-19).
// Lo arma SIEMPRE el servidor.

import { buildInviteUrl } from "../referrals/invitation-overview";
import type { PieceKey } from "./types";

/**
 * Link base de invitación; con una pieza agrega, en este orden, `utm_source`,
 * `utm_medium`, `utm_campaign` (el tipo) y `utm_content` (tipo y referencia).
 */
export function buildPieceShareUrl(code: string, key: PieceKey | null): string {
  const base = buildInviteUrl(code);
  if (key === null) return base;
  const params = new URLSearchParams();
  params.set("utm_source", "app");
  params.set("utm_medium", "compartir");
  params.set("utm_campaign", key.kind);
  params.set("utm_content", `${key.kind}-${key.ref}`);
  return `${base}?${params.toString()}`;
}
