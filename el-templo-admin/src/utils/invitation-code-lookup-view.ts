/**
 * Fase 224 (D-13): textos del resultado de "Buscar código". Función pura.
 *
 * `INVITATION_LOOKUP_ROLES` es espejo de `INVITATION_ROLES` de la API: solo oculta el botón,
 * la autoridad es el servidor (403).
 */

import type { InvitationCodeLookup } from '../types/report';

export const INVITATION_LOOKUP_ROLES = [
  'owner',
  'admin',
  'gestion',
  'admin_sede',
  'recepcion',
] as const;

export function canLookupInvitationCodes(role: string | undefined): boolean {
  return role !== undefined && (INVITATION_LOOKUP_ROLES as readonly string[]).includes(role);
}

export type LookupView =
  | { found: false; message: string }
  | {
      found: true;
      title: string;
      subtitle: string;
      status: string;
      tone: 'ok' | 'warning';
      inviteUrl: string;
      inviterId: number;
    };

export function invitationCodeLookupView(result: InvitationCodeLookup): LookupView {
  if (!result.found) {
    return { found: false, message: 'No encontramos ese código en El Templo.' };
  }
  const { inviter, quota } = result;
  let status: string;
  let tone: 'ok' | 'warning' = 'warning';
  if (result.canInvite) {
    status = `Puede invitar: usó ${quota.used} de ${quota.limit} este mes.`;
    tone = 'ok';
  } else if (result.reason === 'inviter_not_member') {
    status =
      'No tiene membresía activa: su invitación no da accesos. La app le ofrece a la persona la primera sesión gratis.';
  } else {
    status = `Ya usó sus ${quota.limit} invitaciones de este mes. Si la persona escribe igual, la app le ofrece la primera sesión gratis.`;
  }
  return {
    found: true,
    title: `${inviter.firstName} ${inviter.lastName}`,
    subtitle: inviter.branchLabel,
    status,
    tone,
    inviteUrl: result.inviteUrl,
    inviterId: inviter.id,
  };
}
