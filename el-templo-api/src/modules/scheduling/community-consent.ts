// Module: scheduling (fase 219.1, consentimiento de la comunidad)
//
// Lecturas de DB del consentimiento y de la fecha de corte. NO importa
// `community-service.ts`: ese archivo importa este, y asi no hay ciclo.
//
// - DP-2: `member_profiles.community_consent` guarda la ultima respuesta al
//   pop-up de cualquier version; la regla pura (`community-visibility.ts`) la
//   recibe como `CommunityConsentInput`.
// - DP-6: la fecha de corte vive en `tenant_settings` (clave
//   `community.consent_cutoff`). Sin fila o con un valor invalido = sin corte.
// - DP-7: una consulta por lectura de visibilidad, no una por alumno.
// - DP-34: toda lectura de visibilidad esparce `consentColumns` en su SELECT y
//   arma la entrada con `consentFacts`.

import type { MySql2Database } from "drizzle-orm/mysql2";
import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { AuraTx } from "../aura/service";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  parseConsentCutoff,
  type CommunityConsentInput,
  type ConsentAnswer,
} from "./community-visibility";

type DbInstance = MySql2Database<typeof schema>;
type DbOrTx = DbInstance | AuraTx;

export const CONSENT_CUTOFF_SETTING_KEY = "community.consent_cutoff";

/**
 * Fecha de corte ("YYYY-MM-DD") del tenant de `ctx`, o null si no hay fila o
 * el valor no es una fecha real (DP-6).
 */
export async function getConsentCutoff(
  db: DbOrTx,
  ctx: TenantContext,
): Promise<string | null> {
  const [row] = await db
    .select({ settingValue: schema.tenantSettings.settingValue })
    .from(schema.tenantSettings)
    .where(
      and(
        tenantWhere(schema.tenantSettings, ctx),
        eq(schema.tenantSettings.settingKey, CONSENT_CUTOFF_SETTING_KEY),
      ),
    )
    .limit(1);
  return parseConsentCutoff(row?.settingValue);
}

/** Columnas para esparcir en un `.select({...})` de una lectura de visibilidad. */
export const consentColumns = {
  consent: schema.memberProfiles.communityConsent,
  priorShown: schema.memberProfiles.communityPriorShown,
};

/**
 * Arma la entrada de consentimiento de la regla a partir de la fila leida.
 * NULL de un `leftJoin` (alumno sin perfil) = sin respuesta y sin foto previa.
 */
export function consentFacts(
  row: { consent: ConsentAnswer | null; priorShown: boolean | null },
  consentCutoff: string | null,
): CommunityConsentInput {
  return {
    consent: row.consent ?? null,
    priorShown: row.priorShown ?? false,
    consentCutoff,
  };
}
