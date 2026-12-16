'use strict'
// Destinos esperados de cada puerta de entrada DESPUÉS del cambio (228-16 y 228-17), por escenario.
// CommonJS, sin dependencias. Fuente: la tabla «Puertas antes / después» del 228-16-PLAN.md, afinada con lo que
// hace el código real cuando el recorrido es de una pantalla concreta (p. ej. 04b recarga en /reservas, no en
// Mi Templo: un deep link nunca se desvía al splash).
//
// Escenarios (qué contesta la API simulada):
//   hoy        la API de hoy: sin la clave `camino` (alias de `api-vieja`: la app nueva contra la API de hoy)
//   api-vieja  la misma API sin `camino` y con 404 en /members/camino/*
//   apagada    API nueva con el módulo apagado o alumno actual: `camino: { mode: 'viejo', on: false }`
//   encendida  API nueva con un alumno sin la marca vieja: `camino: { mode: 'nuevo', splashPending: true, on: true }`
//              (un alumno CON la marca vieja recibe `mode: 'viejo'`: la API lo trata como alumno actual)
//
// Cada entrada: { termina, no?, sinTexto?, pasa?, nunca?, diseno? }
//   termina  ruta final       no  ruta que NO puede ser la final       sinTexto  textos que no deben estar
//   pasa     rutas que tiene que haber visitado      nunca  rutas que no puede haber visitado nunca
//   diseno   el destino cambia a propósito respecto del «antes» (228-16): no se cuenta como falla
const ESCENARIOS = ['hoy', 'encendida', 'apagada', 'api-vieja']

/** Lo que fijó 228-RECORRIDOS-ANTES.md (corrida del 16-12 sobre la app de hoy). */
const ANTES = {
  '01-registro': '/onboarding',
  '02a-login-sin-marca': '/onboarding',
  '02b-login-con-marca': '/mi-templo',
  '02c-login-401': '/login',
  '03-alta-recepcion': '/onboarding',
  '04a-magic-link': '/reservas',
  '04b-magic-link-recarga': '/onboarding',
  '04c-magic-link-roto': '/login',
  '05-prueba-autoservicio': '/onboarding',
  '06-wellhub': '/onboarding',
  '07-invitacion': '/activar-invitacion',
  '08-reinstalar': '/login',
  '09a-vencida-refresh-ok': '/mi-templo',
  '09b-vencida-refresh-401': '/login',
  '09c-vencida-red': null, // «no /login»
  '10-500': '/mi-templo',
  '10-sin-respuesta': '/mi-templo',
  '10-lento': '/mi-templo',
  '10-429': '/mi-templo',
  '10-401': '/login',
  '10-403': '/login',
  '11-app-vieja-ruta-interna': '/onboarding',
  '12-reinicio-android': '/onboarding',
  '13a-ruta-interna-sin-sesion-web': '/mi-templo',
  '13b-notificacion-con-sesion': '/onboarding',
}

const DISENO = '228-16'
const SIN_CUESTIONARIO = ['/onboarding']
const SIN_SALIDA = ['Saltear', 'Cerrar sesión']

/** Sin cambio: igual que el «antes» en los cuatro escenarios. */
const igual = (termina, extra = {}) => ({ hoy: { termina, ...extra }, encendida: { termina, ...extra }, apagada: { termina, ...extra }, 'api-vieja': { termina, ...extra } })

/**
 * Alumno sin la marca vieja que entra desde cero:
 *   apagada → cuestionario (como hoy); encendida → splash; API vieja → Mi Templo (cambio por diseño, 228-16).
 */
function sinMarca({ antes, encendida, vieja, sinTexto }) {
  const base = sinTexto ? { sinTexto } : {}
  return {
    hoy: { termina: vieja.termina, diseno: DISENO, ...base, ...(vieja.extra || {}) },
    encendida: { termina: encendida.termina, ...base, ...(encendida.extra || {}) },
    apagada: { termina: antes, ...base },
    'api-vieja': { termina: vieja.termina, diseno: DISENO, ...base, ...(vieja.extra || {}) },
  }
}

const ENTRA_AL_SPLASH = { termina: '/bienvenida', extra: { pasa: ['/bienvenida'], nunca: SIN_CUESTIONARIO } }
const ENTRA_A_MI_TEMPLO = { termina: '/mi-templo', extra: { nunca: ['/onboarding', '/bienvenida'] } }

const ESPERADO_DESPUES = {
  // 1 Registro propio: la API de /auth/register no devuelve la marca ni `camino`; la app pide /auth/me?camino=2.
  '01-registro': sinMarca({ antes: '/onboarding', encendida: ENTRA_AL_SPLASH, vieja: ENTRA_A_MI_TEMPLO }),
  // 2 Login (con y sin marca) y 3, 6 (misma cara que el login sin marca)
  '02a-login-sin-marca': sinMarca({ antes: '/onboarding', encendida: ENTRA_AL_SPLASH, vieja: ENTRA_A_MI_TEMPLO }),
  '02b-login-con-marca': igual('/mi-templo', { nunca: ['/onboarding', '/bienvenida'] }),
  '02c-login-401': igual('/login'),
  '03-alta-recepcion': sinMarca({ antes: '/onboarding', encendida: ENTRA_AL_SPLASH, vieja: ENTRA_A_MI_TEMPLO }),
  '06-wellhub': sinMarca({ antes: '/onboarding', encendida: ENTRA_AL_SPLASH, vieja: ENTRA_A_MI_TEMPLO }),
  // 4 Magic link: el destino manda y nunca pasa por el splash; al recargar en /reservas sigue siendo un deep link.
  '04a-magic-link': igual('/reservas', { nunca: ['/bienvenida', '/onboarding'] }),
  '04b-magic-link-recarga': sinMarca({
    antes: '/onboarding',
    encendida: { termina: '/reservas', extra: { nunca: ['/bienvenida', '/onboarding'] } },
    vieja: { termina: '/reservas', extra: { nunca: ['/bienvenida', '/onboarding'] } },
  }),
  '04c-magic-link-roto': igual('/login'),
  // 5 Sesión de prueba (autoservicio): arranque en frío con sesión, sin marca.
  '05-prueba-autoservicio': sinMarca({ antes: '/onboarding', encendida: ENTRA_AL_SPLASH, vieja: ENTRA_A_MI_TEMPLO }),
  // 7 Invitación pendiente: la pantalla de invitación va antes que cualquier otra cosa.
  '07-invitacion': igual('/activar-invitacion', { nunca: ['/bienvenida'] }),
  // 8 Reinstalar
  '08-reinstalar': igual('/login'),
  // 9 Sesión vencida: el refresh no cambia
  '09a-vencida-refresh-ok': igual('/mi-templo'),
  '09b-vencida-refresh-401': igual('/login'),
  '09c-vencida-red': igual(undefined, { no: '/login' }),
  // 10 Mala red: sin perfil, Mi Templo; nunca cuestionario (ni splash: sin perfil no hay modo)
  '10-500': igual('/mi-templo', { no: '/onboarding', nunca: ['/onboarding', '/bienvenida'] }),
  '10-sin-respuesta': igual('/mi-templo', { no: '/onboarding', nunca: ['/onboarding', '/bienvenida'] }),
  '10-lento': igual('/mi-templo', { no: '/onboarding', nunca: ['/onboarding', '/bienvenida'] }),
  '10-429': igual('/mi-templo', { no: '/onboarding', nunca: ['/onboarding', '/bienvenida'] }),
  '10-401': igual('/login'),
  '10-403': igual('/login'),
  // 11 Ruta interna con sesión y sin marca (lo que hacía la app vieja de las tiendas contra la API): cuestionario sin
  // salida solo si el modo es `viejo`; con `nuevo` o desconocido entra al destino, sin splash (deep link).
  '11-app-vieja-ruta-interna': sinMarca({
    antes: '/onboarding',
    encendida: { termina: '/reservas', extra: { nunca: ['/onboarding', '/bienvenida'] } },
    vieja: { termina: '/reservas', extra: { nunca: ['/onboarding', '/bienvenida'] } },
    sinTexto: SIN_SALIDA,
  }),
  // 12 Android reinicia: acá solo la recarga. Con el camino nuevo, `/onboarding` a mano cae en Mi Templo (REQ-08), con o sin splash.
  // OJO: no se afirma `nunca /onboarding`: el guion mismo abre la URL `/onboarding`, que figura como primera ruta visitada
  // aunque el router la reemplace antes de dibujar nada (error del guion en la primera corrida de 228-18).
  '12-reinicio-android': sinMarca({
    antes: '/onboarding',
    encendida: { termina: '/mi-templo' },
    vieja: { termina: '/mi-templo' },
  }),
  // 13 Notificación o link (web): sin sesión va al login; con sesión y sin marca pasa por el guard
  '13a-ruta-interna-sin-sesion-web': igual('/mi-templo'),
  '13b-notificacion-con-sesion': sinMarca({
    antes: '/onboarding',
    encendida: { termina: '/reservas', extra: { nunca: ['/onboarding', '/bienvenida'] } },
    vieja: { termina: '/reservas', extra: { nunca: ['/onboarding', '/bienvenida'] } },
  }),
}

module.exports = { ESCENARIOS, ESPERADO_DESPUES, ANTES, DISENO }
