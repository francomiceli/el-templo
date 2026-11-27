// Module: encuentros — avisos del alumno (fase 219, plan 05)
//
// Un solo aviso sale de la inscripción: "¡Conseguiste lugar!" para quien pasa de
// la lista de espera a anotado. Se encola DESPUÉS del commit y su error solo se
// loguea: la promoción nunca se deshace por un aviso (T-219-22).
//
// - Hallazgo 1: el destino es `mi_templo` (la app vieja abre Mi Templo) y
//   `routeOverride` lleva a la app nueva a la página del encuentro.
// - DP-25: categoría `entrenamiento` (avisos operativos del alumno anotado).

import type { FastifyInstance } from "fastify";
import type { Destination } from "../communications/destinations";
import { NotificationService } from "../notifications/service";
import {
  ENCUENTRO_NOTICE_COPY,
  type QueueAdHocInput,
} from "../notifications/types";
import type { TenantContext } from "../shared/tenant";
import {
  displayTime,
  longDateEs,
  weekdayDayEs,
  type ChangedField,
} from "./rules";

/** Destino común de todos los avisos de encuentros. */
export const ENCUENTRO_DESTINATION: Destination = {
  type: "app_section",
  section: "mi_templo",
  whatsappText: null,
};

/** Ruta de la página de un encuentro en la app nueva. */
export function encuentroRoute(id: number): string {
  return `/encuentros/${id}`;
}

export interface PromotedNoticeInput {
  userId: number;
  inscripcionId: number;
  encuentroId: number;
  title: string;
  /** `YYYY-MM-DD` de la fecha del encuentro. */
  date: string;
}

/** "¡Conseguiste lugar!" para quien salió de la lista de espera. Nunca lanza. */
export async function notifyPromoted(
  fastify: Pick<FastifyInstance, "db" | "log">,
  ctx: TenantContext,
  input: PromotedNoticeInput,
): Promise<void> {
  try {
    const notifications = new NotificationService(fastify.db, fastify.log);
    await notifications.queueAdHocNotification(
      {
        userId: input.userId,
        category: "entrenamiento",
        destination: ENCUENTRO_DESTINATION,
        routeOverride: encuentroRoute(input.encuentroId),
        inboxKind: "encuentro_lugar",
        inboxRefId: input.inscripcionId,
        ...ENCUENTRO_NOTICE_COPY.promoted({
          title: input.title,
          weekdayDay: weekdayDayEs(input.date),
        }),
      },
      ctx,
    );
  } catch (err: unknown) {
    fastify.log.error(
      {
        err: err instanceof Error ? err.message : "Unknown error",
        userId: input.userId,
        encuentroId: input.encuentroId,
        inscripcionId: input.inscripcionId,
      },
      "No se pudo encolar el aviso de encuentro (conseguiste lugar)",
    );
  }
}

export interface ChangeNoticeInput {
  encuentroId: number;
  title: string;
  fields: ChangedField[];
  /** Lugar ya formateado (nombre libre o de la sede). */
  placeLabel: string;
  /** `HH:MM`. */
  startTime: string;
  /** `YYYY-MM-DD`. */
  date: string;
}

/**
 * Cambio de fecha, hora o lugar para quienes tienen inscripción viva (D-21).
 * SIN `inboxRefId` (Hallazgo 7): con la clave de la bandeja por referencia, un
 * segundo cambio del mismo encuentro se confundiría con el primero y no llegaría.
 * Un alumno por vez, cada uno en su `try/catch`; devuelve cuántos se encolaron.
 */
export async function notifyEncuentroChange(
  fastify: Pick<FastifyInstance, "db" | "log">,
  ctx: TenantContext,
  input: ChangeNoticeInput,
  userIds: readonly number[],
): Promise<number> {
  const copy = ENCUENTRO_NOTICE_COPY.change({
    title: input.title,
    fields: input.fields,
    place: input.placeLabel,
    time: displayTime(input.startTime),
    dateLong: longDateEs(input.date),
  });
  return queueForEach(
    fastify,
    ctx,
    userIds,
    input.encuentroId,
    (userId) => ({
      userId,
      category: "entrenamiento",
      destination: ENCUENTRO_DESTINATION,
      routeOverride: encuentroRoute(input.encuentroId),
      inboxKind: "encuentro_cambio",
      ...copy,
    }),
    "cambio",
  );
}

export interface CancelledNoticeInput {
  encuentroId: number;
  title: string;
  /** `YYYY-MM-DD`. */
  date: string;
}

/** "Se canceló: {título}" para quienes tenían inscripción viva en esa fecha. */
export async function notifyEncuentroCancelled(
  fastify: Pick<FastifyInstance, "db" | "log">,
  ctx: TenantContext,
  input: CancelledNoticeInput,
  userIds: readonly number[],
): Promise<number> {
  const copy = ENCUENTRO_NOTICE_COPY.cancelled({
    title: input.title,
    dateLong: longDateEs(input.date),
  });
  return queueForEach(
    fastify,
    ctx,
    userIds,
    input.encuentroId,
    (userId) => ({
      userId,
      category: "entrenamiento",
      destination: ENCUENTRO_DESTINATION,
      routeOverride: encuentroRoute(input.encuentroId),
      inboxKind: "encuentro_cancelado",
      inboxRefId: input.encuentroId,
      ...copy,
    }),
    "cancelado",
  );
}

async function queueForEach(
  fastify: Pick<FastifyInstance, "db" | "log">,
  ctx: TenantContext,
  userIds: readonly number[],
  encuentroId: number,
  build: (userId: number) => QueueAdHocInput,
  label: string,
): Promise<number> {
  const notifications = new NotificationService(fastify.db, fastify.log);
  let queued = 0;
  for (const userId of userIds) {
    try {
      await notifications.queueAdHocNotification(build(userId), ctx);
      queued += 1;
    } catch (err: unknown) {
      fastify.log.error(
        {
          err: err instanceof Error ? err.message : "Unknown error",
          userId,
          encuentroId,
        },
        `No se pudo encolar el aviso de encuentro (${label})`,
      );
    }
  }
  return queued;
}
