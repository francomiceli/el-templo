/**
 * Capacidad `camino=2` (fase 228, plan 16, T-03): la app nueva le avisa a la API que entiende Tu camino.
 *
 * Con la capacidad la API suma la clave `camino` a la respuesta de `GET /auth/me` (en la query), `POST
 * /auth/login` y `POST /campaigns/exchange` (en el cuerpo). Una API vieja la ignora: `/auth/me` no tiene
 * schema de query y login y canje descartan en silencio los campos de más.
 *
 * Por qué va en el interceptor de `boot/axios.ts` y no en cada llamada: `boot/auth.ts:185` pide `/auth/me`
 * con UN solo argumento y la caracterización de las puertas (R `:223` y `:247`,
 * `src/boot/__tests__/auth.test.ts:219`) afirma esa firma; `test/useMagicLink.test.ts:168-172` afirma el
 * cuerpo `{ token }` exacto. Cambiar las llamadas rompería afirmaciones protegidas. Un solo punto, con match
 * EXACTO de URL y método sobre tres pedidos, deja las firmas intactas y no toca ningún otro pedido.
 *
 * R-01 (nada cuelga la entrada): el interceptor corre ANTES de `/auth/me`, login y canje. Leer la versión
 * de la app (`getAppVersion()` no tiene tope propio) podría colgar la entrada; por eso tiene un tope de
 * 1,5 s. Si vence o falla, el pedido sale solo con `camino=2`. Nada de lo que hay acá lanza.
 *
 * La capacidad solo agrega `camino`, versión y plataforma; el usuario sale del token en la API (T-228-16-03).
 */
import { Capacitor } from '@capacitor/core'
import { getAppVersion } from 'src/utils/app-version'
import { toSignupPlatform } from 'src/utils/attribution'
import { createLogger } from 'src/utils/logger'
import { withTimeout } from 'src/utils/with-timeout'

const log = createLogger('camino-capability')

export const CAMINO_CAPABILITY = '2'

/** Tope para leer la versión de la app antes de mandar el pedido (A17, R-01). */
export const CAMINO_CAPABILITY_INFO_TIMEOUT_MS = 1500

/** Máximo de caracteres de la versión que acepta la API (`^[0-9A-Za-z.+-]{1,20}$`). */
const APP_VERSION_MAX = 20

export type CapabilityPlatform = 'ios' | 'android' | 'web'

export interface CapabilityInfo {
  appVersion: string
  platform: CapabilityPlatform
}

export interface CapabilityConfig {
  method?: string
  url?: string
  params?: unknown
  data?: unknown
}

const ME_URL = '/auth/me'
const LOGIN_URL = '/auth/login'
const EXCHANGE_URL = '/campaigns/exchange'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]'
}

/** true solo para GET `/auth/me`, POST `/auth/login` y POST `/campaigns/exchange` (URL exacta). */
export function isCaminoCapabilityTarget(config: CapabilityConfig): boolean {
  const method = config.method?.toUpperCase()
  if (method === 'GET') return config.url === ME_URL
  if (method === 'POST') return config.url === LOGIN_URL || config.url === EXCHANGE_URL
  return false
}

/**
 * Devuelve una copia de la config con `camino=2` (y versión y plataforma en `/auth/me`). Pura: no muta la
 * config recibida. Con `info: null` manda solo `camino`. Cualquier pedido que no sea de los tres, o cuyo
 * cuerpo no sea un objeto plano (FormData, string), vuelve igual.
 */
export function applyCaminoCapability<C extends CapabilityConfig>(
  config: C,
  info: CapabilityInfo | null,
): C {
  if (!isCaminoCapabilityTarget(config)) return config
  const method = config.method?.toUpperCase()

  if (method === 'GET') {
    if (config.params !== undefined && config.params !== null && !isPlainObject(config.params)) {
      return config
    }
    const previous = isPlainObject(config.params) ? config.params : {}
    const params: Record<string, unknown> = { ...previous, camino: CAMINO_CAPABILITY }
    if (info) {
      params.appVersion = info.appVersion.slice(0, APP_VERSION_MAX)
      params.platform = info.platform
    }
    return { ...config, params }
  }

  if (!isPlainObject(config.data)) return config
  return { ...config, data: { ...config.data, camino: CAMINO_CAPABILITY } }
}

/** Versión y plataforma de esta app. Puede tardar o fallar: se usa SIEMPRE con `readCapabilityInfoWithin`. */
export async function readCapabilityInfo(): Promise<CapabilityInfo> {
  const appVersion = (await getAppVersion()).slice(0, APP_VERSION_MAX)
  return { appVersion, platform: toSignupPlatform(Capacitor.getPlatform()) }
}

/** `readCapabilityInfo` con tope: `null` si vence o falla. Nunca lanza (A17, R-01). */
export async function readCapabilityInfoWithin(
  read: () => Promise<CapabilityInfo> = readCapabilityInfo,
  ms: number = CAMINO_CAPABILITY_INFO_TIMEOUT_MS,
): Promise<CapabilityInfo | null> {
  try {
    return await withTimeout(read(), ms)
  } catch (err: unknown) {
    log.warn('No se pudo leer la versión de la app a tiempo; se manda solo camino=2', {
      message: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}
