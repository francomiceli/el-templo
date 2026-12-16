// Module: camino — capacidad `camino=2` y datos de la app (fase 228, plan 08)
//
// La app nueva se anuncia sola (T-03): manda `camino=2` en la query de `GET /auth/me` y en el cuerpo
// de `POST /auth/login` y `POST /campaigns/exchange`. La app vieja no lo manda, y entonces las tres
// puertas responden EXACTAMENTE como antes y no hacen ninguna consulta nueva (REQ-05).
//
// Todo lo que llega del pedido es no confiable: nada de acá lanza, y un valor inválido se ignora
// (nunca da 400). La versión y la plataforma son datos de diagnóstico (T-16), nunca deciden permisos.

import type { FastifyBaseLogger } from "fastify";
import type { CaminoAuthInfo } from "./types";

export type CaminoPlatform = "ios" | "android" | "web";

export interface CaminoCapability {
  /** El pedido trae `camino=2`. */
  camino: boolean;
  /** Versión de la app (`1.11.0`), o null si falta o es inválida. */
  appVersion: string | null;
  /** `ios`, `android` o `web`, o null si falta o es inválida. */
  platform: CaminoPlatform | null;
}

/** El único valor de capacidad que entiende esta API. */
export const CAMINO_CAPABILITY = "2";

/** Tope para la lectura del camino en la entrada: si tarda más, la respuesta sale sin el campo nuevo. */
export const CAMINO_ENTRY_TIMEOUT_MS = 3000;

const APP_VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,20}$/;
const PLATFORMS: readonly CaminoPlatform[] = ["ios", "android", "web"];

function ownString(source: object, key: string): string | null {
  if (!Object.prototype.hasOwnProperty.call(source, key)) return null;
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

/**
 * Lee la capacidad y los datos de la app de la query o del cuerpo. Nunca lanza: ante cualquier cosa
 * rara (null, string, arreglo, valor repetido) devuelve «sin capacidad».
 */
export function readCaminoCapability(raw: unknown): CaminoCapability {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { camino: false, appVersion: null, platform: null };
  }
  const camino = ownString(raw, "camino") === CAMINO_CAPABILITY;
  const version = ownString(raw, "appVersion");
  const appVersion =
    version !== null && APP_VERSION_PATTERN.test(version) ? version : null;
  const platformRaw = ownString(raw, "platform");
  const platform =
    PLATFORMS.find((candidate) => candidate === platformRaw) ?? null;
  return { camino, appVersion, platform };
}

/**
 * Envuelve la lectura del camino en la entrada del alumno: si la promesa rechaza o tarda más que
 * `timeoutMs`, devuelve null (y lo anota con `warn`) en vez de frenar o romper la puerta. Quien llama
 * responde igual, sin el campo `camino`.
 */
export async function withCaminoTimeout(
  pending: Promise<CaminoAuthInfo>,
  log?: FastifyBaseLogger,
  timeoutMs: number = CAMINO_ENTRY_TIMEOUT_MS,
): Promise<CaminoAuthInfo | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const result = await Promise.race([pending, timeout]);
    if (result === null) {
      log?.warn(
        { timeoutMs },
        "camino: la lectura de la entrada tardó demasiado, la respuesta sale sin el campo camino",
      );
    }
    return result;
  } catch (err: unknown) {
    log?.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "camino: falló la lectura de la entrada, la respuesta sale sin el campo camino",
    );
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
