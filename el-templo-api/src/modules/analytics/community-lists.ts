// Module: analytics — de una listKey a sus personas (fase 231, plan 03)
/**
 * Módulo PURO: traduce la `listKey` que viaja en `/community/numbers` a las
 * personas que componen ese número, con el dato que las pone ahí (L-01).
 *
 * `resolveList` llama a las mismas funciones `membersOf...` que cuentan el
 * número, así que la cantidad de filas ES el número (L-02, REQ-03). Las claves
 * son una lista cerrada: lo que no se reconoce no se resuelve (T-231-10).
 *
 * Entienden `group.*`, `move.*`, `near.*` y `cut.*`; el plan 06 no suma claves.
 */

import {
  GROUPS,
  PLAN_ROWS,
  PLATFORMS,
  TENURE_BANDS,
} from "./community-definitions";
import {
  cutListKey,
  isCutDimension,
  isCutValue,
  membersOfCut,
  type CutDimension,
} from "./community-cuts";
import {
  groupListKey,
  membersOfGroup,
  membersOfMove,
  moveListKey,
  type ScopedPeople,
} from "./community-groups";
import {
  NEAR_ROWS,
  isNearKey,
  membersOfNear,
  nearListKey,
  type NearKey,
} from "./community-near";
import type { PersonInPeriod } from "./community-people";
import type { GroupKey, PeopleList } from "./community-types";

export type ListKey =
  | { kind: "group"; group: GroupKey }
  | { kind: "move"; from: GroupKey; to: GroupKey }
  | { kind: "near"; row: NearKey }
  | { kind: "cut"; dimension: CutDimension; value: string };

const GROUP_KEYS: readonly string[] = GROUPS.map((group) => group.key);

function asGroupKey(raw: string): GroupKey | null {
  return GROUP_KEYS.includes(raw) ? (raw as GroupKey) : null;
}

/** La clave tal como viaja en la respuesta (inversa de `parseListKey`). */
export function formatListKey(key: ListKey): string {
  switch (key.kind) {
    case "group":
      return groupListKey(key.group);
    case "move":
      return moveListKey(key.from, key.to);
    case "near":
      return nearListKey(key.row);
    case "cut":
      return cutListKey(key.dimension, key.value);
  }
}

/**
 * Entiende `group.<grupo>`, `move.<antes>.<ahora>`, `near.<fila>` y
 * `cut.<dimensión>.<valor>`. Todo lo demás (clave desconocida, incompleta, con
 * partes de más o con un valor inventado) es `null`.
 */
export function parseListKey(raw: string): ListKey | null {
  const parts = raw.split(".");
  if (parts[0] === "group" && parts.length === 2) {
    const group = asGroupKey(parts[1]);
    return group === null ? null : { kind: "group", group };
  }
  if (parts[0] === "move" && parts.length === 3) {
    const from = asGroupKey(parts[1]);
    const to = asGroupKey(parts[2]);
    return from === null || to === null ? null : { kind: "move", from, to };
  }
  if (parts[0] === "near" && parts.length === 2) {
    return isNearKey(parts[1]) ? { kind: "near", row: parts[1] } : null;
  }
  if (parts[0] === "cut" && parts.length === 3) {
    const [, dimension, value] = parts;
    return isCutDimension(dimension) && isCutValue(dimension, value)
      ? { kind: "cut", dimension, value }
      : null;
  }
  return null;
}

function lowerFirst(text: string): string {
  return text.length === 0 ? text : text[0].toLowerCase() + text.slice(1);
}

function cartelText(consent: PersonInPeriod["consent"]): string {
  if (consent === "accepted") return "aceptó el cartel de comunidad";
  if (consent === "declined") return "dijo que no al cartel";
  return "no respondió el cartel";
}

/**
 * El dato que pone a la persona en su grupo (L-01), tal como en la maqueta:
 * "regaló 2, recibió 1", "abrió 1 lista, recibió 0", el cartel, o el plan en
 * minúscula para quien no abrió la app.
 */
export function reasonFor(person: PersonInPeriod): string {
  const received = person.receivedPeer + person.receivedCoach;
  switch (person.group) {
    case "gives":
      return `regaló ${person.giftsGiven}, recibió ${received}`;
    case "watches":
      return `abrió ${person.listOpens} ${person.listOpens === 1 ? "lista" : "listas"}, recibió ${received}`;
    case "app_only":
      return cartelText(person.consent);
    case "no_app": {
      const row = PLAN_ROWS.find(
        (candidate) => candidate.key === person.planRow,
      );
      return lowerFirst(row?.label ?? "");
    }
  }
}

function groupLabel(key: GroupKey): string {
  return GROUPS.find((group) => group.key === key)?.label ?? key;
}

function groupDefinition(key: GroupKey): string {
  return GROUPS.find((group) => group.key === key)?.definition ?? "";
}

/** Texto de respaldo cuando la cuenta no tiene nombre ni apellido. */
const NAMELESS = "Sin nombre";

/** Por asistencias, de más a menos, y después por nombre. */
function byAttendancesThenName(a: PersonInPeriod, b: PersonInPeriod): number {
  if (b.attendances !== a.attendances) return b.attendances - a.attendances;
  const byName = a.name.localeCompare(b.name, "es");
  return byName !== 0 ? byName : a.userId - b.userId;
}

/** Qué se muestra de una lista antes de ordenar a las personas. */
interface Selection {
  title: string;
  subtitle: string;
  members: PersonInPeriod[];
  reason: (person: PersonInPeriod) => string;
}

/**
 * La etiqueta de la fila de un corte. Para una sede sale de las personas de la
 * propia selección: nunca se busca el nombre por id, así una sede fuera del
 * alcance no revela cuál es (T-231-11).
 */
function cutLabel(
  dimension: CutDimension,
  value: string,
  members: readonly PersonInPeriod[],
): string {
  switch (dimension) {
    case "branch":
      return members[0]?.branchName ?? "Sede";
    case "tenure":
      return TENURE_BANDS.find((band) => band.key === value)?.label ?? value;
    case "plan":
      return PLAN_ROWS.find((row) => row.key === value)?.label ?? value;
    case "platform":
      return PLATFORMS.find((row) => row.key === value)?.label ?? value;
  }
}

function groupSingular(key: GroupKey): string {
  return GROUPS.find((group) => group.key === key)?.singular ?? key;
}

function selectionOf(
  key: ListKey,
  people: ScopedPeople,
  where: string,
): Selection {
  switch (key.kind) {
    case "group":
      return {
        title: `${groupLabel(key.group)}${where}`,
        subtitle: `${groupDefinition(key.group)}.`,
        members: membersOfGroup(people.current, key.group),
        reason: reasonFor,
      };
    case "move":
      return {
        title:
          key.from === key.to
            ? `${groupLabel(key.from)}: siguen igual${where}`
            : `De "${groupLabel(key.from)}" a "${groupLabel(key.to)}"${where}`,
        subtitle: "Vinieron en las dos quincenas.",
        members: membersOfMove(
          people.current,
          people.previousByUser,
          key.from,
          key.to,
        ),
        reason: reasonFor,
      };
    case "near": {
      const row = NEAR_ROWS.find((candidate) => candidate.key === key.row);
      return {
        title: `${row?.label ?? key.row}${where}`,
        subtitle: row?.definition ?? "",
        members: membersOfNear(people.current, key.row),
        reason: reasonFor,
      };
    }
    case "cut": {
      const members = membersOfCut(people.current, key.dimension, key.value);
      return {
        title: `${cutLabel(key.dimension, key.value, members)}${where}`,
        subtitle: "Alumnos con app que vinieron en la quincena.",
        members,
        // El motivo empieza con el grupo: "Mira: abrió 2 listas, recibió 0".
        reason: (person) =>
          `${groupSingular(person.group)}: ${reasonFor(person)}`,
      };
    }
  }
}

/**
 * Las personas de una lista, con título y subtítulo. `branchName` es la sede
 * elegida (" en <calle>" en el título), `null` si se miran todas.
 */
export function resolveList(
  key: ListKey,
  people: ScopedPeople,
  branchName: string | null,
): PeopleList {
  const where = branchName === null ? "" : ` en ${branchName}`;
  const { title, subtitle, members, reason } = selectionOf(key, people, where);
  return {
    listKey: formatListKey(key),
    title,
    subtitle,
    total: members.length,
    people: [...members].sort(byAttendancesThenName).map((person) => ({
      userId: person.userId,
      name: person.name === "" ? NAMELESS : person.name,
      branchName: person.branchName,
      attendances: person.attendances,
      reason: reason(person),
    })),
  };
}
