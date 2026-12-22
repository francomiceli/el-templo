// Module: community-usage (fase 230, medición de comunidad)
//
// La lista CERRADA de lo que se mide en `community_usage_days`. La columna
// `event` es un varchar (sumar un evento no pide migración), así que la
// validación vive acá. Módulo puro: sin base.

export const COMMUNITY_USE = {
  agoraOpen: "agora_open",
  // No mide abrir Olimpo desde la portada de Ágora: la portada ya trajo la
  // tabla del mes y la pantalla de Olimpo la reusa sin pedirle nada al
  // servidor. Cuenta lo que se hace adentro (sede, pestaña, período).
  olimpoDetail: "olimpo_detail",
  olimpoBreakdown: "olimpo_breakdown",
  encuentroOpen: "encuentro_open",
  giftSheetOpen: "gift_sheet_open",
  listOpen: "list_open",
  giftGiven: "gift_given",
  sharePresented: "share_presented",
  shareOpened: "share_opened",
  shareShared: "share_shared",
  encuentroSignup: "encuentro_signup",
  encuentroLeave: "encuentro_leave",
} as const;

export type CommunityUseEvent =
  (typeof COMMUNITY_USE)[keyof typeof COMMUNITY_USE];

/** Los eventos que hablan de un encuentro: llevan su id. */
export type CommunityEncuentroEvent =
  | typeof COMMUNITY_USE.encuentroOpen
  | typeof COMMUNITY_USE.encuentroSignup
  | typeof COMMUNITY_USE.encuentroLeave;

export type CommunityPlainEvent = Exclude<
  CommunityUseEvent,
  CommunityEncuentroEvent
>;

/** Un uso a registrar. El id del encuentro va donde corresponde y solo ahí. */
export type CommunityUse =
  | { event: CommunityEncuentroEvent; encuentroId: number }
  | { event: CommunityPlainEvent; encuentroId?: never };

export const COMMUNITY_USE_EVENTS: readonly CommunityUseEvent[] =
  Object.values(COMMUNITY_USE);

/** Plataformas que puede reportar la app (ver `camino/capability.ts`). */
export const COMMUNITY_USE_PLATFORMS = ["android", "ios", "web"] as const;

/** Sin ningún arranque con plataforma (apps anteriores a la 1.11.0). */
export const NO_PLATFORM = "sin_dato";

const ENCUENTRO_EVENTS: readonly CommunityUseEvent[] = [
  COMMUNITY_USE.encuentroOpen,
  COMMUNITY_USE.encuentroSignup,
  COMMUNITY_USE.encuentroLeave,
];

function isEncuentroUse(
  use: CommunityUse,
): use is Extract<CommunityUse, { encuentroId: number }> {
  return ENCUENTRO_EVENTS.includes(use.event);
}

/**
 * El `ref_id` de un uso, validado al ejecutar: el id del encuentro en los tres
 * eventos de encuentros y 0 en el resto. `null` si el evento no está en la
 * lista o el id del encuentro no es un entero mayor que 0 (no se registra).
 */
export function resolveUseRef(use: CommunityUse): number | null {
  if (!COMMUNITY_USE_EVENTS.includes(use.event)) return null;
  if (!isEncuentroUse(use)) return 0;
  const id = use.encuentroId;
  return Number.isInteger(id) && id > 0 ? id : null;
}
