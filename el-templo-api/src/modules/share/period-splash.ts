// Module: share — aviso a pantalla completa de «Mi semana» y «Mi mes» (fase 227, plan 08)
//
// Registra los proveedores de los tipos `week` y `month` en `splash-providers.ts`: al abrir la app,
// si la semana que se ofrece (o el último mes cerrado) tuvo el mínimo de sesiones y todavía no se
// presentó ni se compartió, la cola de avisos lo suma a la tanda.
//
// Reglas (todas con la fecha LOCAL de la sede del alumno, `branchToday`):
// - Cambio del 2026-12-15 (reemplaza D-01): la semana avisa desde SU viernes, todavía en curso,
//   hasta el jueves siguiente; el viernes siguiente la reemplaza la nueva (`offeredWeekRef`).
// - Cambio del 2026-12-15: el VIERNES, si el alumno tiene una clase reservada ese día, el aviso de
//   la semana espera a que termine (`period-class-wait.ts`). Sin reserva, y cualquier otro día,
//   sale en la primera apertura.
// - D-02 (supuesto 3): el mes avisa del día 1 al 10 inclusive; pasado el 10 queda solo la semana.
// - D-04: por debajo del mínimo (2 sesiones la semana, 4 el mes) no hay aviso.
// - Supuesto 4: si ya se compartió desde la tarjeta de Ágora, no avisa.
// - D-16: NO mira la fecha de estreno de hazañas. Desde el día en que se abre compartir, la semana
//   y el mes cerrados avisan aunque sean anteriores al estreno.
//
// Por qué corta barato: `resolveSplashPieces` corre TODOS los proveedores en CADA apertura de la
// app de todos los alumnos. El orden de los cortes va de lo más barato a lo más caro:
//   1. (solo el mes) fuera del día 1 al 10 → null, sin leer nada más;
//   2. la pieza ya presentada o compartida (una consulta por `(alumno, tipo, ref)`) → null, sin
//      leer sesiones (`stopIfSeen: true`);
//   3. menos sesiones que el mínimo → null, sin leer ejercicios.
// Solo con el aviso pendiente y el mínimo cumplido se leen los ejercicios (`loadOfferedPeriod`).
//   4. (solo la semana y solo el viernes) clase reservada hoy que todavía no terminó → null. Va al
//      final: solo la paga quien tiene el aviso pendiente, y solo los viernes.
// Solo LEE: marcar la pieza como presentada es trabajo de la app (evento `presented`).
//
// Por qué vive en un archivo propio: `splash-providers.ts` importa `service.ts`, que importa
// `piece-kinds.ts`, que registra las piezas `week` y `month` (`period-piece.ts`). Registrar los
// proveedores desde `period-piece.ts` armaría el mismo ciclo que evitan `year-splash.ts` y
// `achievement-splash.ts`. Este archivo importa SOLO el registro, las reglas y las lecturas del
// período (nada de esa cadena lo importa a él: lo carga el consumidor de los proveedores, la cola
// de avisos de comunicaciones). Lo vigila `test/unit/share-achievement-imports.test.ts`.

import { loadBookedClassEnds, waitsForTodaysClass } from "./period-class-wait";
import {
  isWeekOfferStartDay,
  monthNoticeIsOpen,
  type PeriodKind,
} from "./period-rules";
import { loadOfferedPeriod, type OfferedPeriod } from "./period-summary";
import {
  registerSplashProvider,
  type SplashProvider,
} from "./splash-providers";
import type { SplashPiece } from "./types";
import { branchToday } from "./year-summary";

/**
 * La pieza de aviso de un período ya leído. Pura.
 *
 * Una sola fuente de lo que ve el alumno: la app arma el título, la bajada y el período del aviso
 * ella misma y NO lee `title` ni `subtitle` de acá. El `kicker`, el `hero` y los `exercises` sí son
 * los datos que dibuja la pieza. `title` y `messageLead` se mandan igual porque el contrato de la
 * cola los exige y porque los builds anteriores de la app (que entienden `share_piece` pero no
 * `pieces`) muestran `title` en el aviso de una sola pieza: son de RESPALDO, no el texto que se ve.
 */
export function periodSplashPiece(period: OfferedPeriod): SplashPiece {
  const isWeek = period.kind === "week";
  return {
    kind: period.kind,
    ref: period.ref,
    title: isWeek ? "Tu semana está lista" : "Tu mes está listo",
    subtitle: "",
    content: {
      kicker: isWeek ? "MI SEMANA" : "MI MES",
      hero: {
        value: String(period.sessions),
        unit: period.sessions === 1 ? "sesión" : "sesiones",
      },
      exercises: period.exercises,
      days: period.days,
      messageLead: isWeek
        ? "Mirá mi semana en El Templo."
        : "Mirá mi mes en El Templo.",
    },
  };
}

/**
 * El proveedor de un tipo. Con el mes, el corte del día 10 va antes de cualquier lectura de
 * sesiones. Con la semana, la espera de la clase del viernes va al final (solo con el aviso
 * pendiente).
 */
function providerOf(kind: PeriodKind): SplashProvider {
  return async (db, ctx, userId) => {
    const today = await branchToday(db, ctx, userId);
    if (kind === "month" && !monthNoticeIsOpen(today)) return null;

    const period = await loadOfferedPeriod(db, ctx, userId, kind, today, {
      stopIfSeen: true,
    });
    if (period === null) return null;

    if (kind === "week" && isWeekOfferStartDay(today)) {
      const classEnds = await loadBookedClassEnds(db, ctx, userId, today);
      if (waitsForTodaysClass(classEnds, new Date())) return null;
    }
    return periodSplashPiece(period);
  };
}

registerSplashProvider("month", providerOf("month"));
registerSplashProvider("week", providerOf("week"));
