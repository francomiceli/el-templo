// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, it, expect } from 'vitest';
import { canLookupInvitationCodes, invitationCodeLookupView } from '../invitation-code-lookup-view';

const base = {
  found: true as const,
  code: 'ANA-7K2Q',
  inviter: { id: 42, firstName: 'Ana', lastName: 'Pérez', branchLabel: 'Mario Bravo' },
  inviteUrl: 'https://eltemplo.example/invitacion/ANA-7K2Q',
};

describe('invitationCodeLookupView', () => {
  it('código inexistente', () => {
    expect(invitationCodeLookupView({ found: false })).toEqual({
      found: false,
      message: 'No encontramos ese código en El Templo.',
    });
  });

  it('puede invitar: título, sede, estado y link', () => {
    const view = invitationCodeLookupView({
      ...base,
      canInvite: true,
      reason: null,
      quota: { used: 1, limit: 3 },
    });
    expect(view).toEqual({
      found: true,
      title: 'Ana Pérez',
      subtitle: 'Mario Bravo',
      status: 'Puede invitar: usó 1 de 3 este mes.',
      tone: 'ok',
      inviteUrl: 'https://eltemplo.example/invitacion/ANA-7K2Q',
      inviterId: 42,
    });
  });

  it('cupo agotado', () => {
    const view = invitationCodeLookupView({
      ...base,
      canInvite: false,
      reason: 'inviter_quota_exhausted',
      quota: { used: 3, limit: 3 },
    });
    expect(view.found && view.status).toBe(
      'Ya usó sus 3 invitaciones de este mes. Si la persona escribe igual, la app le ofrece la primera sesión gratis.'
    );
    expect(view.found && view.tone).toBe('warning');
  });

  it('sin membresía activa', () => {
    const view = invitationCodeLookupView({
      ...base,
      canInvite: false,
      reason: 'inviter_not_member',
      quota: { used: 0, limit: 3 },
    });
    expect(view.found && view.status).toBe(
      'No tiene membresía activa: su invitación no da accesos. La app le ofrece a la persona la primera sesión gratis.'
    );
    expect(view.found && view.tone).toBe('warning');
  });

  it('ningún texto dice "clase"', () => {
    const views = [
      invitationCodeLookupView({ found: false }),
      invitationCodeLookupView({
        ...base,
        canInvite: true,
        reason: null,
        quota: { used: 0, limit: 3 },
      }),
      invitationCodeLookupView({
        ...base,
        canInvite: false,
        reason: 'inviter_quota_exhausted',
        quota: { used: 3, limit: 3 },
      }),
      invitationCodeLookupView({
        ...base,
        canInvite: false,
        reason: 'inviter_not_member',
        quota: { used: 0, limit: 3 },
      }),
    ];
    for (const v of views) {
      expect(JSON.stringify(v).toLowerCase()).not.toContain('clase');
    }
  });
});

describe('canLookupInvitationCodes', () => {
  it('true para los roles que cargan invitaciones', () => {
    for (const role of ['owner', 'admin', 'gestion', 'admin_sede', 'recepcion']) {
      expect(canLookupInvitationCodes(role)).toBe(true);
    }
  });

  it('false para profes y sin rol', () => {
    expect(canLookupInvitationCodes('coach')).toBe(false);
    expect(canLookupInvitationCodes('coach_actividad')).toBe(false);
    expect(canLookupInvitationCodes(undefined)).toBe(false);
  });
});
