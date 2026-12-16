// Module: scheduling (fase 214, comunidad)
//
// Reglas puras de visibilidad de la lista de anotados. Sin DB ni reloj: la
// fecha local de la sede entra por parametro, asi las reglas se testean con
// bordes exactos.
//
// - D-05 / D-06: cada alumno tiene una preferencia guardada en el servidor
//   (`member_profiles.community_visible`, NULL = regla por defecto). La
//   preferencia explicita le gana a la regla: un adulto puede ocultarse.
//   Fase 219.1 (D-13): un menor de 18 no aparece en nada, en ningun pais, y no
//   puede prender nada (reemplaza a la D-05 de la 214 que dejaba activarse a
//   un menor).
// - D-07: reciprocidad. Un alumno solo ve la lista si el mismo es visible.
// - D-09: un alumno sin plan en vigor ve solo el numero de anotados.
// - D-11: por defecto son visibles todos salvo los menores de 18 y los de
//   sedes fuera de Argentina.
// - D-47: sin fecha de nacimiento cuenta como adulto, y al cumplir 18 pasa a
//   visible sin guardar nada (la regla se evalua a la fecha local de la sede).
// - D-44: no hay interruptor de encendido, por eso no existe un motivo
//   "apagado" en `listAccess` (la 218 suma el interruptor general: ver
//   `resolveCommunityVisibility`).
// - Fase 218 (D-01, D-02, D-03, D-09, D-10): interruptor general y partes
//   ("quienes van" y "Olimpo"). Ver `resolveCommunityVisibility`,
//   `olimpoAccess` y `planCommunityUpdate` al final del archivo.
// - Fase 219.1 (consentimiento): la entrada de la regla suma la ultima
//   respuesta al pop-up (`consent`), la marca de quien ya se mostraba antes de
//   la fase (`priorShown`, D-23) y la fecha de corte del gimnasio
//   (`consentCutoff`, D-03 / D-11: desde ese dia, quien no respondio y no se
//   mostraba antes queda oculto). La reciprocidad (D-19) sale de
//   `inAttendees`: quien no aparece tampoco ve, sin cambios en `listAccess`.
//   El campo es obligatorio en el tipo (DP-34): el compilador marca cada
//   lectura de visibilidad que lo olvide.

const ADULT_AGE = 18;
const DEFAULT_COUNTRY = "AR";

/**
 * Es menor de 18 a la fecha local `todayLocal` ("YYYY-MM-DD").
 *
 * Compara cadenas ISO (fecha de nacimiento + 18 años contra hoy), sin `Date`
 * con zona: no depende de la zona horaria del proceso. Un nacido el 29 de
 * febrero cumple el 1 de marzo en los años no bisiestos porque "02-29" no
 * existe y la cadena "2026-02-29" ordena despues del 28 de febrero. Sin fecha
 * de nacimiento cuenta como adulto (D-47).
 */
export function isMinor(
  dateOfBirth: string | null,
  todayLocal: string,
): boolean {
  if (!dateOfBirth) return false;
  const year = Number(dateOfBirth.slice(0, 4));
  if (!Number.isInteger(year)) return false;
  const eighteenth = `${String(year + ADULT_AGE).padStart(4, "0")}${dateOfBirth.slice(4, 10)}`;
  return eighteenth > todayLocal;
}

export interface DefaultVisibilityInput {
  dateOfBirth: string | null;
  branchCountry: string;
  todayLocal: string;
}

/** Regla por defecto (D-11, D-47): adulto y sede argentina. */
export function defaultVisible(input: DefaultVisibilityInput): boolean {
  return (
    !isMinor(input.dateOfBirth, input.todayLocal) &&
    input.branchCountry === DEFAULT_COUNTRY
  );
}

export type ListAccessReason = "ok" | "sin_plan" | "oculto";

/**
 * Quien ve la lista (D-07, D-09): el staff siempre; un alumno solo con plan en
 * vigor y siendo el mismo visible. Si no, solo el numero.
 */
export function listAccess(input: {
  isStaff: boolean;
  hasPlanInEffect: boolean;
  viewerVisible: boolean;
}): { canSeeList: boolean; reason: ListAccessReason } {
  if (input.isStaff) return { canSeeList: true, reason: "ok" };
  if (!input.hasPlanInEffect) return { canSeeList: false, reason: "sin_plan" };
  if (!input.viewerVisible) return { canSeeList: false, reason: "oculto" };
  return { canSeeList: true, reason: "ok" };
}

// ---------------------------------------------------------------------------
// Fase 218: interruptor general y partes
// ---------------------------------------------------------------------------

/**
 * Lo guardado por el alumno. `general`: NULL = prendido. `attendees`: la
 * preferencia de "quienes van" de siempre (NULL = regla por defecto).
 * `olimpo`: NULL = regla por defecto.
 */
export interface CommunityPreferences {
  general: boolean | null;
  attendees: boolean | null;
  olimpo: boolean | null;
}

export const CONSENT_ANSWERS = ["acepto", "no_acepto"] as const;
export type ConsentAnswer = (typeof CONSENT_ANSWERS)[number];

/**
 * Lo que la regla necesita saber del consentimiento (fase 219.1). `consent`
 * es la ultima respuesta al pop-up de cualquier version (null = nunca
 * respondio); `priorShown` es D-23 (ya se mostraba antes de la fase);
 * `consentCutoff` es "YYYY-MM-DD" o null (sin corte).
 */
export interface CommunityConsentInput {
  consent: ConsentAnswer | null;
  priorShown: boolean;
  consentCutoff: string | null;
}

/**
 * Valida la fecha de corte guardada en `tenant_settings`: solo "YYYY-MM-DD"
 * que sea una fecha real. Cualquier otra cosa es "sin corte" (DP-6): un error
 * de carga nunca oculta a nadie.
 */
export function parseConsentCutoff(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCFullYear(year);
  const roundTrip = `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(
    date.getUTCMonth() + 1,
  ).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  return roundTrip === value ? value : null;
}

/**
 * D-03 / D-11: el corte oculta a quien nunca respondio y no se mostraba antes
 * de la fase (D-23). El dia del corte ya cuenta (`todayLocal >= corte`).
 */
export function hiddenByCutoff(
  input: CommunityConsentInput & { todayLocal: string },
): boolean {
  return (
    input.consent === null &&
    !input.priorShown &&
    input.consentCutoff !== null &&
    input.todayLocal >= input.consentCutoff
  );
}

export interface CommunityVisibility {
  /** Lo que muestra el interruptor general: prendido solo si aparece en algo. */
  general: boolean;
  /** Estado de la parte "quienes van", con el general aparte. */
  attendees: boolean;
  /** Estado de la parte "Olimpo" (siempre false para un menor). */
  olimpo: boolean;
  /** Si puede estar en el Olimpo (false para un menor de 18, COM-05). */
  olimpoAllowed: boolean;
  /** D-13: false para un menor de 18; la comunidad es para mayores. */
  allowed: boolean;
  /** Aparece en las listas de quienes van (general Y quienes van). */
  inAttendees: boolean;
  /** Aparece en el Olimpo (general Y Olimpo). */
  inOlimpo: boolean;
}

/**
 * Resuelve el estado efectivo de las tres piezas (D-01, D-02, D-09, D-10). La
 * preferencia explicita del alumno le gana a la regla por defecto (D-05): un
 * adulto puede ocultarse.
 *
 * Fase 219.1: un menor de 18 queda fuera de todo y no puede entrar (D-13,
 * `allowed` y `olimpoAllowed` en false), sin mirar lo que haya guardado. Un
 * adulto oculto por el corte (D-03 / D-11) tiene el general apagado a efectos
 * de la regla, aunque no haya guardado nada.
 *
 * Con el general apagado el alumno no aparece en nada, pero el estado de cada
 * parte se conserva aparte. Sin preferencia, cada parte usa la regla por
 * defecto (adulto y sede argentina).
 */
export function resolveCommunityVisibility(
  input: CommunityPreferences & DefaultVisibilityInput & CommunityConsentInput,
): CommunityVisibility {
  if (isMinor(input.dateOfBirth, input.todayLocal)) {
    return {
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: false,
      allowed: false,
      inAttendees: false,
      inOlimpo: false,
    };
  }
  const generalOn = (input.general ?? true) && !hiddenByCutoff(input);
  const attendees = input.attendees ?? defaultVisible(input);
  const olimpo = input.olimpo ?? defaultVisible(input);
  const inAttendees = generalOn && attendees;
  const inOlimpo = generalOn && olimpo;
  return {
    general: inAttendees || inOlimpo,
    attendees,
    olimpo,
    olimpoAllowed: true,
    allowed: true,
    inAttendees,
    inOlimpo,
  };
}

/**
 * Aparece en las listas de quienes van. Los campos son obligatorios en el
 * tipo para que ningun llamador pueda olvidar el general ni el consentimiento
 * (DP-34).
 */
export function appearsInAttendees(
  input: Pick<CommunityPreferences, "general" | "attendees"> &
    DefaultVisibilityInput &
    CommunityConsentInput,
): boolean {
  return resolveCommunityVisibility({ ...input, olimpo: null }).inAttendees;
}

/**
 * D-12 / D-20: tiene que responder el pop-up quien tiene cuenta de alumno, es
 * mayor de 18 y su ultima respuesta es de otra version del texto (o ninguna).
 * Quien cumple 18 hoy pasa a tener que responder (D-15). Un oculto por el
 * corte tambien responde: la regla no mira el corte. A quien respondio
 * "No acepto" en la version vigente no se le vuelve a preguntar.
 */
export function consentRequired(input: {
  isMember: boolean;
  dateOfBirth: string | null;
  todayLocal: string;
  answeredVersion: string | null;
  currentVersion: string;
  /**
   * Versiones anteriores cuya respuesta sigue valiendo (un cambio que no toca
   * el fondo, como el titulo): quien las respondio no vuelve a responder.
   */
  equivalentVersions?: readonly string[];
}): boolean {
  if (!input.isMember || isMinor(input.dateOfBirth, input.todayLocal)) {
    return false;
  }
  if (input.answeredVersion === null) return true;
  if (input.answeredVersion === input.currentVersion) return false;
  return !(input.equivalentVersions ?? []).includes(input.answeredVersion);
}

/**
 * Que columnas guarda cada respuesta del pop-up (D-10): "Acepto" prende las
 * tres partes; "No acepto" apaga solo el general y conserva las partes.
 */
export function planConsentAnswer(answer: ConsentAnswer): CommunityColumnSet {
  return answer === "acepto"
    ? { general: true, attendees: true, olimpo: true }
    : { general: false };
}

/**
 * D-16 / D-17 / DP-22 / DP-23: la foto de la ficha se comparte solo con
 * "Acepto" y mientras el alumno no la haya quitado.
 */
export function showFichaPhoto(input: {
  consent: ConsentAnswer | null;
  fichaHidden: boolean;
}): boolean {
  return input.consent === "acepto" && !input.fichaHidden;
}

export type OlimpoAccessReason = "ok" | "sin_plan" | "menor" | "oculto";

/**
 * Quien ve el Olimpo (D-03, reciprocidad): el staff siempre; un alumno solo con
 * plan en vigor, siendo mayor de 18 y estando el mismo dentro del Olimpo. El
 * menor tiene motivo propio para que la fase 221 no le ofrezca mostrarse.
 */
export function olimpoAccess(input: {
  isStaff: boolean;
  hasPlanInEffect: boolean;
  viewerIsMinor: boolean;
  viewerInOlimpo: boolean;
}): { canSeeOlimpo: boolean; reason: OlimpoAccessReason } {
  if (input.isStaff) return { canSeeOlimpo: true, reason: "ok" };
  if (!input.hasPlanInEffect)
    return { canSeeOlimpo: false, reason: "sin_plan" };
  if (input.viewerIsMinor) return { canSeeOlimpo: false, reason: "menor" };
  if (!input.viewerInOlimpo) return { canSeeOlimpo: false, reason: "oculto" };
  return { canSeeOlimpo: true, reason: "ok" };
}

export type CommunityChange =
  | { kind: "legacy"; visible: boolean }
  | { kind: "parts"; general?: boolean; attendees?: boolean; olimpo?: boolean };

/**
 * Clasifica el cuerpo de la actualizacion. `visible` es el contrato viejo de
 * la app 1.9; `general`/`attendees`/`olimpo` son el contrato nuevo. Mezclar los
 * dos se rechaza; un cuerpo sin ningun campo tambien.
 */
export function parseCommunityChange(body: {
  visible?: boolean;
  general?: boolean;
  attendees?: boolean;
  olimpo?: boolean;
}):
  | { ok: true; change: CommunityChange }
  | { ok: false; reason: "vacio" | "mezcla" } {
  const hasParts =
    body.general !== undefined ||
    body.attendees !== undefined ||
    body.olimpo !== undefined;
  if (body.visible !== undefined) {
    if (hasParts) return { ok: false, reason: "mezcla" };
    return { ok: true, change: { kind: "legacy", visible: body.visible } };
  }
  if (!hasParts) return { ok: false, reason: "vacio" };
  const change: CommunityChange = { kind: "parts" };
  if (body.general !== undefined) change.general = body.general;
  if (body.attendees !== undefined) change.attendees = body.attendees;
  if (body.olimpo !== undefined) change.olimpo = body.olimpo;
  return { ok: true, change };
}

export type CommunityColumnSet = Partial<
  Record<"general" | "attendees" | "olimpo", boolean>
>;

/**
 * Que columnas guardar cuando el alumno toca un interruptor (D-02, D-05, D-08).
 *
 * - Un menor de 18 no puede prender nada (D-13, DP-14): cualquier intento de
 *   prender, incluido el contrato viejo `visible: true`, se rechaza antes de
 *   calcular nada. Apagar si se puede.
 * - Contrato viejo: `visible: false` deja oculto de todo (las tres en false,
 *   asi un codigo anterior a la 218 que solo lee `attendees` tampoco lo
 *   muestra tras un rollback); `visible: true` prende general y quienes van
 *   sin tocar el Olimpo.
 * - Contrato nuevo: apagar el general NO pisa las partes. Prenderlo las
 *   devuelve como estaban y, si con eso no aparecería en ningun lado, prende
 *   las partes que no vinieron en este cambio.
 */
export function planCommunityUpdate(
  current: CommunityPreferences &
    DefaultVisibilityInput &
    CommunityConsentInput,
  change: CommunityChange,
): { ok: true; set: CommunityColumnSet } | { ok: false; reason: "menor" } {
  const minor = isMinor(current.dateOfBirth, current.todayLocal);
  if (minor) {
    const turnsOn =
      change.kind === "legacy"
        ? change.visible
        : change.general === true ||
          change.attendees === true ||
          change.olimpo === true;
    if (turnsOn) return { ok: false, reason: "menor" };
  }

  if (change.kind === "legacy") {
    return {
      ok: true,
      set: change.visible
        ? { general: true, attendees: true }
        : { general: false, attendees: false, olimpo: false },
    };
  }

  const set: CommunityColumnSet = {};
  if (change.attendees !== undefined) set.attendees = change.attendees;
  if (change.olimpo !== undefined) set.olimpo = change.olimpo;
  if (change.general === false) set.general = false;
  if (change.general === true) {
    set.general = true;
    const resolved = resolveCommunityVisibility({ ...current, ...set });
    if (!(resolved.attendees || resolved.olimpo)) {
      if (change.attendees === undefined) set.attendees = true;
      if (change.olimpo === undefined) set.olimpo = true;
    }
  }
  return { ok: true, set };
}
