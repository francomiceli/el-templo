// Module: scheduling (fase 214, comunidad)
//
// Reglas puras de visibilidad de la lista de anotados. Sin DB ni reloj: la
// fecha local de la sede entra por parametro, asi las reglas se testean con
// bordes exactos.
//
// - D-05 / D-06: cada alumno tiene una preferencia guardada en el servidor
//   (`member_profiles.community_visible`, NULL = regla por defecto). La
//   preferencia explicita le gana a la regla: un menor puede activarse y un
//   adulto puede ocultarse.
// - D-07: reciprocidad. Un alumno solo ve la lista si el mismo es visible.
// - D-09: un alumno sin plan en vigor ve solo el numero de anotados.
// - D-11: por defecto son visibles todos salvo los menores de 18 y los de
//   sedes fuera de Argentina.
// - D-47: sin fecha de nacimiento cuenta como adulto, y al cumplir 18 pasa a
//   visible sin guardar nada (la regla se evalua a la fecha local de la sede).
// - D-44: no hay interruptor de encendido, por eso no existe un motivo
//   "apagado" en `listAccess`.
// - Fase 218 (D-01, D-02, D-03, D-09, D-10): interruptor general y partes
//   ("quienes van" y "Olimpo"). Ver `resolveCommunityVisibility`,
//   `olimpoAccess` y `planCommunityUpdate` al final del archivo.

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

/** La preferencia explicita del alumno le gana a la regla por defecto (D-05). */
export function effectiveVisible(
  input: { preference: boolean | null } & DefaultVisibilityInput,
): boolean {
  return input.preference ?? defaultVisible(input);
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

export interface CommunityVisibility {
  /** Lo que muestra el interruptor general: prendido solo si aparece en algo. */
  general: boolean;
  /** Estado de la parte "quienes van", con el general aparte. */
  attendees: boolean;
  /** Estado de la parte "Olimpo" (siempre false para un menor). */
  olimpo: boolean;
  /** Si puede estar en el Olimpo (false para un menor de 18, COM-05). */
  olimpoAllowed: boolean;
  /** Aparece en las listas de quienes van (general Y quienes van). */
  inAttendees: boolean;
  /** Aparece en el Olimpo (general Y Olimpo). */
  inOlimpo: boolean;
}

/**
 * Resuelve el estado efectivo de las tres piezas (D-01, D-02, D-09, D-10).
 *
 * Con el general apagado el alumno no aparece en nada, pero el estado de cada
 * parte se conserva aparte. Sin preferencia, cada parte usa la regla por
 * defecto (adulto y sede argentina), y el Olimpo exige ser mayor de 18.
 */
export function resolveCommunityVisibility(
  input: CommunityPreferences & DefaultVisibilityInput,
): CommunityVisibility {
  const generalOn = input.general ?? true;
  const attendees = input.attendees ?? defaultVisible(input);
  const olimpoAllowed = !isMinor(input.dateOfBirth, input.todayLocal);
  const olimpo = olimpoAllowed && (input.olimpo ?? defaultVisible(input));
  const inAttendees = generalOn && attendees;
  const inOlimpo = generalOn && olimpo;
  return {
    general: inAttendees || inOlimpo,
    attendees,
    olimpo,
    olimpoAllowed,
    inAttendees,
    inOlimpo,
  };
}

/**
 * Aparece en las listas de quienes van. Los dos campos son obligatorios en el
 * tipo para que ningun llamador pueda olvidar el general.
 */
export function appearsInAttendees(
  input: Pick<CommunityPreferences, "general" | "attendees"> &
    DefaultVisibilityInput,
): boolean {
  return resolveCommunityVisibility({ ...input, olimpo: null }).inAttendees;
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
 * - Contrato viejo: `visible: false` deja oculto de todo (las tres en false,
 *   asi un codigo anterior a la 218 que solo lee `attendees` tampoco lo
 *   muestra tras un rollback); `visible: true` prende general y quienes van
 *   sin tocar el Olimpo.
 * - Contrato nuevo: apagar el general NO pisa las partes. Prenderlo las
 *   devuelve como estaban y, si con eso no aparecería en ningun lado, prende
 *   las partes que no vinieron en este cambio (el Olimpo solo si es mayor).
 * - Un menor no puede prender el Olimpo.
 */
export function planCommunityUpdate(
  current: CommunityPreferences & DefaultVisibilityInput,
  change: CommunityChange,
):
  | { ok: true; set: CommunityColumnSet }
  | { ok: false; reason: "olimpo_menor" } {
  if (change.kind === "legacy") {
    return {
      ok: true,
      set: change.visible
        ? { general: true, attendees: true }
        : { general: false, attendees: false, olimpo: false },
    };
  }

  const minor = isMinor(current.dateOfBirth, current.todayLocal);
  if (change.olimpo === true && minor) {
    return { ok: false, reason: "olimpo_menor" };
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
      if (change.olimpo === undefined && !minor) set.olimpo = true;
    }
  }
  return { ok: true, set };
}
