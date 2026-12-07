/**
 * Accionables del profe (fase 222, plan 04): arma la vista de una clase.
 *
 * Junta los textos vigentes del gimnasio (plan 02), los datos de cada alumno en lote
 * (`facts.ts`) y las reglas puras (plan 01, `classifyAccionables`). Las dos rutas del
 * diálogo (plan 05) solo llaman a esta función.
 *
 * - D-04: `includeCheckIns` lo decide la ruta con `CHECKIN_ROSTER_ROLES`; sin permiso no se
 *   lee el registro del día y el grupo "molestia" no existe.
 * - D-05 a D-07, D-09: los datos salen de `loadAccionableFacts`.
 * - DP-3: `referenceDate = min(classDate, today)`; la vista futura mira el registro desde hoy.
 * - DP-5: "Nuevo" cuenta desde la menor entre la primera paga y la primera visita Wellhub.
 * - DP-7: "2.ª prueba" cuenta reservas de prueba anteriores no canceladas.
 */
import type { FastifyBaseLogger } from "fastify";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../db/schema";
import type { TenantContext } from "../shared/tenant";
import { loadAccionableFacts, type AccionableRosterEntry } from "./facts";
import { classifyAccionables } from "./rules";
import { loadAccionableTexts } from "./settings";
import { DEFAULT_REST_TITLE } from "./texts";
import type { AccionablesView } from "./types";

type DbInstance = MySql2Database<typeof schema>;

export async function buildAccionables(
  db: DbInstance,
  ctx: TenantContext,
  input: {
    classDate: string;
    /** Hoy en la zona de la sede del horario (`loadScheduleToday`). */
    today: string;
    includeCheckIns: boolean;
    roster: AccionableRosterEntry[];
    previousAttendance?: Map<number, string>;
  },
  log?: FastifyBaseLogger,
): Promise<AccionablesView> {
  // Sin alumnos no hay nada que clasificar: ni textos ni datos.
  if (input.roster.length === 0) {
    return { groups: [], restTitle: DEFAULT_REST_TITLE };
  }

  const { classDate, today } = input;
  const referenceDate = classDate < today ? classDate : today;

  const [{ gymName, texts, restTitle }, facts] = await Promise.all([
    loadAccionableTexts(db, ctx, log),
    loadAccionableFacts(db, ctx, {
      classDate,
      referenceDate,
      includeCheckIns: input.includeCheckIns,
      roster: input.roster,
      previousAttendance: input.previousAttendance,
    }),
  ]);

  const { groups } = classifyAccionables(
    facts,
    {
      classDate,
      referenceDate,
      isClassToday: classDate === today,
      isFutureClass: classDate > today,
      gymName,
    },
    texts,
  );
  return { groups, restTitle: restTitle.text };
}
