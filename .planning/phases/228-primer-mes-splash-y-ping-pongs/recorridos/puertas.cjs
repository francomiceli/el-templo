'use strict'
// Las 13 puertas de entrada recorridas en la app real (quasar dev), antes (228-02) y después (228-18) del cambio de
// la entrada. Con el motor B el navegador es el Chrome de Windows sin ventana; la API es simulada por escenario.
//
// Uso (primer plano; cada pasada de las 25 variantes tarda unos 6 min, leer corrida.log; termina con `OK-apagado`):
//   cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-despues && \
//     timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs --escenario=apagada
//
//   --escenario=hoy|encendida|apagada|api-vieja|todos   (sin la bandera: `hoy`, la API de hoy sin `camino`)
//   --fallas                                             suma los casos de falla (F2, F5, F6, F7, F10 y otros)
//   --only=07,10-,13a                                    prefijos de id (separados por coma)
//
// Requerirlo NO arranca nada: el corredor solo corre con require.main === module.
const fs = require('node:fs')
const path = require('node:path')
const { escenario, instalarEnPagina, crearServidorApi } = require('./api-simulada.cjs')
const { detectarMotor, abrirNavegador, cerrarHuerfanos, correrChromeAsync } = require('./browser.cjs')
const { iniciarApp, detenerApp } = require('./servidor-app.cjs')
const { crearProxyApp } = require('./proxy-app.cjs')
const { ESCENARIOS, ESPERADO_DESPUES, ANTES } = require('./puertas-esperado.cjs')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const SALIDA = path.join(ROOT, '.docs', 'capturas-228', 'puertas-despues')
const AUX = path.join(ROOT, 'el-templo-app', 'public', '__recorridos-228.html')
const say = (l) => process.stdout.write(l + '\n')

const LOGIN = [
  { ir: '/login' },
  { escribir: ['input[type=email]', 'alumno-mentira@example.test'] },
  { escribir: ['input[type=password]', 'clave-de-mentira'] },
  { tocar: 'button[type=submit]' },
]
// Puerta 7: el código pendiente lo deja la app misma al abrir `/login?invitacion=CODE` (LoginPage.vue, fase 194 D-06);
// la API no lo manda en la respuesta del login.
const LOGIN_CON_INVITACION = [{ ir: '/login?invitacion=INV-MENTIRA' }, ...LOGIN.slice(1)]
const CON_SESION = { sesion: true }
// El formulario de Registro (RegisterPage.vue): campos por etiqueta, género = primera opción del menú.
const REGISTRO = [
  { ir: '/register' },
  { campo: ['Nombre', 'Alumno'] },
  { campo: ['Apellido', 'Mentira'] },
  { elegir: 'Género' },
  { campo: ['Email', 'alumno-mentira@example.test'] },
  { campo: ['Contraseña', 'clave-de-mentira'] },
  { campo: ['Confirmar Contraseña', 'clave-de-mentira'] },
  { tocar: 'button[type=submit]' },
]

// `/` redirige a `/mi-templo` (routes.ts): la pantalla de «Mi Templo» es la ruta /mi-templo.
/** Pasos: ir, escribir [sel, texto], tocar sel, recargar. Espera: ruta exacta, o `no` (ruta que NO debe ser). */
const PUERTAS = [
  { id: '01-registro', titulo: 'Registro propio', test: 'A', escenario: { onboardingCompleted: 'ausente' },
    pasos: REGISTRO, espera: { ruta: '/onboarding' } },
  { id: '02a-login-sin-marca', titulo: 'Login sin marca', test: 'A', escenario: {}, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '02b-login-con-marca', titulo: 'Login con marca', test: 'A', escenario: { onboardingCompleted: true }, pasos: LOGIN, espera: { ruta: '/mi-templo' } },
  { id: '02c-login-401', titulo: 'Credenciales malas', test: 'A', escenario: { login: '401' }, pasos: LOGIN, espera: { ruta: '/login' } },
  { id: '03-alta-recepcion', titulo: 'Alta por recepción (prueba, sin marca)', test: 'A', escenario: {}, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '04a-magic-link', titulo: 'Magic link sin marca, sin cuestionario', test: 'P/D', escenario: {}, pasos: [{ ir: '/r/trial?t=token-de-mentira&d=reservas' }], espera: { ruta: '/reservas' } },
  { id: '04b-magic-link-recarga', titulo: 'Magic link y recarga: el permiso vive en memoria', test: 'P', escenario: {}, pasos: [{ ir: '/r/trial?t=token-de-mentira&d=reservas' }, { esperarRuta: '/reservas' }, { recargar: true }], espera: { ruta: '/onboarding' } },
  { id: '04c-magic-link-roto', titulo: 'Token roto sin sesión', test: 'A', escenario: { canje: '401' }, pasos: [{ ir: '/r/trial?t=roto&d=reservas' }], espera: { ruta: '/login' } },
  { id: '05-prueba-autoservicio', titulo: 'Sesión de prueba, sin marca', test: 'A', escenario: {}, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/onboarding' } },
  { id: '06-wellhub', titulo: 'Wellhub habilitado, sin marca', test: 'A', escenario: {}, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '07-invitacion', titulo: 'Invitación pendiente tras el login', test: 'P', escenario: {}, pasos: LOGIN_CON_INVITACION, espera: { ruta: '/activar-invitacion' } },
  { id: '08-reinstalar', titulo: 'Reinstalar: sin sesión guardada', test: 'R', escenario: {}, pasos: [{ ir: '/' }], espera: { ruta: '/login' } },
  { id: '09a-vencida-refresh-ok', vencido: true, titulo: 'Access vencido, refresh válido', test: 'R', escenario: { me: '401-una-vez', onboardingCompleted: true }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/mi-templo' } },
  { id: '09b-vencida-refresh-401', vencido: true, titulo: 'Refresh rechazado', test: 'R', escenario: { me: '401', refresh: '401' }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/login' } },
  { id: '09c-vencida-red', vencido: true, titulo: 'Refresh sin respuesta: no desloguea', test: 'R', escenario: { me: '401', refresh: 'sin-respuesta' }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { no: '/login' } },
  ...['500', 'sin-respuesta', 'lento', '429'].map((me) => ({ id: `10-${me}`, titulo: `Arranque con /me ${me}`, test: 'R', escenario: { me, onboardingCompleted: true }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/mi-templo', no: '/onboarding' } })),
  ...['401', '403'].map((me) => ({ id: `10-${me}`, titulo: `Arranque con /me ${me}`, test: 'R', escenario: { me }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/login' } })),
  { id: '11-app-vieja-ruta-interna', titulo: 'Ruta interna con sesión sin marca', test: 'P', escenario: {}, ...CON_SESION, pasos: [{ ir: '/reservas' }], espera: { ruta: '/onboarding', sinTexto: ['Saltear', 'Cerrar sesión'] } },
  { id: '12-reinicio-android', titulo: 'Recarga a mitad del cuestionario (el reinicio nativo no se automatiza)', test: 'D', escenario: {}, ...CON_SESION, pasos: [{ ir: '/onboarding' }, { recargar: true }], espera: { ruta: '/onboarding' } },
  // En la web NO hay destino pendiente: `setPendingRoute` solo lo llaman el toque de una notificación y `appUrlOpen`
  // (nativos, boot/push-notifications.ts y boot/deep-links.ts). Acá se mide lo que sí pasa en el navegador: sin sesión
  // se va a /login y, tras entrar con marca, a /mi-templo. El rescate del destino es «no automatizable» (ver el informe).
  { id: '13a-ruta-interna-sin-sesion-web', titulo: 'Ruta interna sin sesión (web), luego login con marca', test: 'D', escenario: { onboardingCompleted: true }, pasos: [{ ir: '/reservas' }, { esperarRuta: '/login' }, ...LOGIN.slice(1)], espera: { ruta: '/mi-templo' } },
  { id: '13b-notificacion-con-sesion', titulo: 'Ruta interna con sesión sin marca', test: 'D', escenario: {}, ...CON_SESION, pasos: [{ ir: '/reservas' }], espera: { ruta: '/onboarding' } },
]

// ---------------------------------------------------------------------------------------------------------------
// 228-18: variantes NUEVAS (solo existen desde que la entrada conoce Tu camino). Cada una trae su `camino`
// (lo que contesta la API simulada) y su `espera` completa. `escenario` es solo la etiqueta del informe.
//   espera: { termina, no, sinTexto, pasa, nunca, pedidos: { 'METODO /ruta': cuantos }, rapidoMs, reposoMs }
// ---------------------------------------------------------------------------------------------------------------
const SALTEAR = { tocarTexto: 'Saltear' }
const EN_EL_SPLASH = [...LOGIN, { esperarRuta: '/bienvenida' }]
const SHOWN = 'POST /api/members/camino/splash/shown'
const SKIP1 = 'POST /api/members/camino/steps/1/skip'
const COMPLETE1 = 'POST /api/members/camino/steps/1/complete'
const SIN_ONBOARDING = ['/onboarding']

/** Alumno nuevo con el camino encendido: lo que pide el plan 228-18 (splash, Saltear, terminar, atrás, recarga...). */
const NUEVAS = [
  { id: 'N01-splash-primer-login', escenario: 'encendida', titulo: 'Alumno nuevo: el login lo lleva al splash', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { verBoton: 'Saltear' }, { esperar: 2600 }],
    espera: { termina: '/bienvenida', conTexto: ['Saltear'], nunca: SIN_ONBOARDING, pedidos: { [SHOWN]: 1 }, reposoMs: 500 } },
  { id: 'N01a-splash-apertura-final', escenario: 'encendida', titulo: 'Splash, apertura terminada (frase grande y «Tocá para seguir»)', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { verBoton: 'Saltear' }, { esperar: 15500 }],
    espera: { termina: '/bienvenida', conTexto: ['Saltear'], nunca: SIN_ONBOARDING, reposoMs: 300 } },
  { id: 'N01b-splash-lamina', escenario: 'encendida', titulo: 'Splash, segunda pantalla (lámina): el Saltear sigue a la vista', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { tocar: '.cine' }, { esperar: 1800 }, { verBoton: 'Saltear' }],
    espera: { termina: '/bienvenida', nunca: SIN_ONBOARDING, reposoMs: 300 } },
  { id: 'N01c-splash-cierre', escenario: 'encendida', titulo: 'Splash, pantalla de cierre (con la moneda de Aura): los dos botones a la vista', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { terminarSplash: 'hastaCierre' }, { esperar: 1200 }, { verBoton: 'Reservá tu clase' }, { verBoton: 'Entrar a la app' }],
    espera: { termina: '/bienvenida', nunca: SIN_ONBOARDING, pedidos: { [COMPLETE1]: 1, [SKIP1]: 0 }, reposoMs: 300 } },
  { id: 'N02-splash-saltear', escenario: 'encendida', titulo: 'Saltear en el splash lleva a Mi Templo', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { verBoton: 'Saltear' }, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 2500 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [SHOWN]: 1, [SKIP1]: 1, [COMPLETE1]: 0 }, reposoMs: 1500 } },
  { id: 'N03-splash-terminar', escenario: 'encendida', titulo: 'Terminar el splash (hasta el botón del cierre) lleva a Mi Templo', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { terminarSplash: true }, { esperar: 2500 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [SHOWN]: 1, [COMPLETE1]: 1, [SKIP1]: 0 }, reposoMs: 1500 } },
  { id: 'N04-splash-atras', escenario: 'encendida', titulo: 'El botón atrás desde Mi Templo no vuelve al splash', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { historial: 'antes' }, SALTEAR, { esperarRuta: '/mi-templo' }, { historial: 'despues' }, { esperar: 1500 }, { reiniciarVisitadas: true }, { atras: true }],
    espera: { termina: '/mi-templo', nunca: ['/bienvenida', '/onboarding'], historialIgual: true, pedidos: { [SHOWN]: 1 }, reposoMs: 1500 } },
  { id: 'N05-splash-recarga', escenario: 'encendida', titulo: 'Recargar a mitad del splash termina en Mi Templo (F11)', camino: 'nuevo', pasos: [...EN_EL_SPLASH, { tocar: '.cine' }, { esperar: 1200 }, { recargar: true }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [SHOWN]: 1 }, reposoMs: 2500 } },
  { id: 'N05b-recarga-shown-500', escenario: 'encendida', titulo: 'Igual, con splash/shown respondiendo 500: manda la marca local', camino: 'nuevo', fallas: { splashShown: 500 }, pasos: [...EN_EL_SPLASH, { tocar: '.cine' }, { esperar: 1200 }, { recargar: true }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [SHOWN]: 1 }, reposoMs: 2500 } },
  { id: 'N05c-contexto-nuevo-ya-visto', escenario: 'encendida', titulo: 'Contexto nuevo (sin marca local) con el servidor que ya recibió splash/shown: Mi Templo', camino: 'nuevo-ya-visto', ...CON_SESION, pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], pedidos: { [SHOWN]: 0 }, reposoMs: 2500 } },
  { id: 'N06a-bienvenida-a-mano-nuevo-ya-visto', escenario: 'encendida', titulo: '/bienvenida a mano con el splash ya visto: Mi Templo (A18)', camino: 'nuevo-ya-visto', ...CON_SESION, pasos: [{ ir: '/bienvenida' }],
    espera: { termina: '/mi-templo', pedidos: { [SHOWN]: 0 }, reposoMs: 2500 } },
  { id: 'N06b-bienvenida-a-mano-alumno-actual', escenario: 'apagada', titulo: '/bienvenida a mano con un alumno actual (modo viejo): Mi Templo (A18)', camino: 'viejo', onboardingCompleted: true, ...CON_SESION, pasos: [{ ir: '/bienvenida' }],
    espera: { termina: '/mi-templo', pedidos: { [SHOWN]: 0 }, reposoMs: 2500 } },
  { id: 'N06c-bienvenida-a-mano-api-vieja', escenario: 'api-vieja', titulo: '/bienvenida a mano contra una API vieja (sin camino): Mi Templo', camino: 'ausente', ...CON_SESION, pasos: [{ ir: '/bienvenida' }],
    espera: { termina: '/mi-templo', pedidos: { [SHOWN]: 0 }, reposoMs: 2500 } },
  { id: 'N07-segunda-entrada', escenario: 'encendida', titulo: 'Segunda entrada (arranque en frío) no repite el splash', camino: 'nuevo', pasos: [...EN_EL_SPLASH, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 1500 }, { reiniciarVisitadas: true }, { ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/bienvenida', '/onboarding'], pedidos: { [SHOWN]: 1 }, reposoMs: 2500 } },
  { id: 'N07b-segunda-entrada-shown-500', escenario: 'encendida', titulo: 'Segunda entrada con splash/shown en 500 (el servidor sigue ofreciéndolo): manda la marca local', camino: 'nuevo', fallas: { splashShown: 500 }, pasos: [...EN_EL_SPLASH, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 1500 }, { reiniciarVisitadas: true }, { ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/bienvenida', '/onboarding'], reposoMs: 2500 } },
  { id: 'N08-deep-link-con-splash-pendiente', escenario: 'encendida', titulo: 'Deep link con el splash pendiente: queda en el destino', camino: 'nuevo', ...CON_SESION, pasos: [{ ir: '/reservas' }],
    espera: { termina: '/reservas', nunca: ['/onboarding', '/bienvenida'], pedidos: { [SHOWN]: 0 }, reposoMs: 2500 } },
  { id: 'N09-magic-link-reabrir', escenario: 'encendida', titulo: 'Magic link a /reservas (sin splash) y después reabrir la app en el inicio: splash', camino: 'nuevo', pasos: [{ ir: '/r/trial?t=token-de-mentira&d=reservas' }, { esperarRuta: '/reservas' }, { esperar: 1500 }, { ir: '/' }],
    espera: { termina: '/bienvenida', pasa: ['/reservas', '/bienvenida'], nunca: SIN_ONBOARDING, reposoMs: 500 } },
]

// ---------------------------------------------------------------------------------------------------------------
// 228-20: el salto solo de los ping pongs II a VII (la cola de avisos trae `camino_step`). Alumno nuevo que ya vio el
// splash y completó el I, con el II disponible. La API simulada ofrece el ping pong UNA vez (así lo estampa la API
// real) y la app lo abre sola solo desde Mi Templo, una vez, sin esperar de más. Ids `S..`: `--only=S`.
// ---------------------------------------------------------------------------------------------------------------
const PASOS_II = { 1: 'completado', 2: 'disponible', 3: 'disponible' }
const COLA = (prompt, extra = {}) => ({ camino: 'nuevo-ya-visto', ...CON_SESION, escenario_extra: { pasosInicial: PASOS_II, prompt, promptUnaVez: true, ...extra } })
const COLA_URL = '/api/communications/me/prompt?pieces=1&camino=2'
const PEDIDO_COLA = 'GET /api/communications/me/prompt'
const SKIP2 = 'POST /api/members/camino/steps/2/skip'
const NO_SALTA = ['/tu-camino/2', '/tu-camino/3', '/tu-camino/9', '/tu-camino/1', '/onboarding', '/bienvenida']

const SALTOS = [
  { id: 'S01-salta-en-mi-templo', escenario: 'encendida', titulo: 'La cola trae el ping pong II: la app lo abre sola desde Mi Templo (P-12)', ...COLA({ kind: 'camino_step', step: 2 }), pasos: [{ ir: '/' }, { esperarRuta: '/tu-camino/2' }, { esperar: 1500 }],
    espera: { termina: '/tu-camino/2', pasa: ['/tu-camino/2'], nunca: ['/onboarding', '/bienvenida'], pedidos: { [PEDIDO_COLA]: 1 }, pedidosContienen: [COLA_URL], reposoMs: 1500 } },
  { id: 'S02-no-vuelve-tras-cerrarlo', escenario: 'encendida', titulo: 'Cierra el ping pong con Saltear: vuelve a Mi Templo y no salta otra vez', ...COLA({ kind: 'camino_step', step: 2 }), pasos: [{ ir: '/' }, { esperarRuta: '/tu-camino/2' }, { esperar: 1500 }, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 2500 }],
    espera: { termina: '/mi-templo', pasa: ['/tu-camino/2', '/mi-templo'], nunca: ['/onboarding', '/bienvenida'], pedidos: { [PEDIDO_COLA]: 1, [SKIP2]: 1 }, reposoMs: 3000 } },
  { id: 'S02b-no-vuelve-al-reabrir', escenario: 'encendida', titulo: 'Cierra el ping pong y reabre la app: el servidor ya lo ofreció, queda en Mi Templo', ...COLA({ kind: 'camino_step', step: 2 }), pasos: [{ ir: '/' }, { esperarRuta: '/tu-camino/2' }, { esperar: 1500 }, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 1500 }, { reiniciarVisitadas: true }, { ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/tu-camino/2', '/onboarding', '/bienvenida'], pedidos: { [PEDIDO_COLA]: 2 }, reposoMs: 3000 } },
  { id: 'S03-deep-link-gana-reservas', escenario: 'encendida', titulo: 'Deep link a /reservas con un ping pong disponible: el alumno llega a donde iba y no lo sacan', ...COLA({ kind: 'camino_step', step: 2 }), pasos: [{ ir: '/reservas' }],
    espera: { termina: '/reservas', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S03b-deep-link-gana-perfil', escenario: 'encendida', titulo: 'Deep link a /profile con un ping pong disponible: queda en el perfil', ...COLA({ kind: 'camino_step', step: 2 }), pasos: [{ ir: '/profile' }],
    espera: { termina: '/profile', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S04-paso-fuera-de-rango', escenario: 'encendida', titulo: 'La cola trae un camino_step con step 9 (F9): no salta, Mi Templo', ...COLA({ kind: 'camino_step', step: 9 }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S04b-paso-uno', escenario: 'encendida', titulo: 'camino_step con step 1: no salta (el splash no entra por la cola)', ...COLA({ kind: 'camino_step', step: 1 }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S04c-sin-paso', escenario: 'encendida', titulo: 'camino_step sin step: no salta', ...COLA({ kind: 'camino_step' }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S04d-paso-texto', escenario: 'encendida', titulo: 'camino_step con step "2" como texto: no salta', ...COLA({ kind: 'camino_step', step: '2' }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S04e-kind-desconocido', escenario: 'encendida', titulo: 'Un kind desconocido con step válido: se ignora como hoy', ...COLA({ kind: 'algo_nuevo', step: 2 }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S05-cola-500', escenario: 'encendida', titulo: 'La cola de avisos responde 500: Mi Templo, sin error y sin salto', ...COLA({ kind: 'camino_step', step: 2 }, { promptEstado: 500 }), pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 3500 } },
  { id: 'S06-cola-lenta', escenario: 'encendida', titulo: 'La cola tarda 7 s en responder (tope 5 s): no salta', ...COLA({ kind: 'camino_step', step: 2 }, { promptLentoMs: 7000 }), pasos: [{ ir: '/' }, { esperar: 9500 }],
    espera: { termina: '/mi-templo', nunca: NO_SALTA, pedidos: { [PEDIDO_COLA]: 1 }, reposoMs: 1000 } },
]

// ---------------------------------------------------------------------------------------------------------------
// Casos de falla (con `--fallas`): la API de camino cortada, lenta o rara; contenido que no carga. TODOS terminan en
// Mi Templo, nunca en el cuestionario viejo y nunca en una pantalla sin salida.
// ---------------------------------------------------------------------------------------------------------------
const FALLAS = [
  { id: 'F2a-api-cortada', escenario: 'encendida', titulo: 'F2 API cortada (todos los pedidos sin respuesta), sesión guardada', camino: 'nuevo', fallas: { todo: 'abort' }, ...CON_SESION, pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], reposoMs: 3000 } },
  { id: 'F2b-api-503', escenario: 'encendida', titulo: 'F2 API cortada (503 en todo), sesión guardada', camino: 'nuevo', fallas: { todo: 503 }, ...CON_SESION, pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], reposoMs: 3000 } },
  { id: 'F2c-me-lento-alumno-nuevo', escenario: 'encendida', titulo: 'F2 /auth/me tarda más que el tope (alumno nuevo): sin splash ni cuestionario, aunque el perfil llegue tarde', camino: 'nuevo', escenario_extra: { me: 'lento' }, ...CON_SESION, pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], reposoMs: 11500 } },
  { id: 'F5-splash-shown-500', escenario: 'encendida', titulo: 'F5 splash/shown responde 500: el splash igual se ve y se puede saltear', camino: 'nuevo', fallas: { splashShown: 500 }, pasos: [...EN_EL_SPLASH, { verBoton: 'Saltear' }, SALTEAR, { esperarRuta: '/mi-templo' }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, reposoMs: 1500 } },
  { id: 'F6-saltear-pasos-500', escenario: 'encendida', titulo: 'F6 Saltear con la API de pasos en 500', camino: 'nuevo', fallas: { pasos: 500 }, pasos: [...EN_EL_SPLASH, SALTEAR, { esperarRuta: '/mi-templo' }, { esperar: 1500 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [SKIP1]: 1 }, reposoMs: 1500 } },
  { id: 'F6b-terminar-pasos-500', escenario: 'encendida', titulo: 'F6 terminar el splash con la API de pasos en 500', camino: 'nuevo', fallas: { pasos: 500 }, pasos: [...EN_EL_SPLASH, { terminarSplash: true }, { esperar: 1500 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, pedidos: { [COMPLETE1]: 1 }, reposoMs: 1500 } },
  { id: 'F7-eventos-500', escenario: 'encendida', titulo: 'F7 el registro de pantallas responde 500: no frena nada', camino: 'nuevo', fallas: { eventos: 500 }, pasos: [...EN_EL_SPLASH, { terminarSplash: true }, { esperar: 3000 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, reposoMs: 500 } },
  { id: 'F8-camino-api-500', escenario: 'encendida', titulo: 'Toda /members/camino/* responde 500', camino: 'nuevo', fallas: { camino: 500 }, pasos: [...EN_EL_SPLASH, { terminarSplash: true }, { esperar: 3000 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, reposoMs: 500 } },
  { id: 'F8b-camino-api-rara', escenario: 'encendida', titulo: 'Toda /members/camino/* responde 200 con una forma rara', camino: 'nuevo', fallas: { camino: 'rara' }, pasos: [...EN_EL_SPLASH, { terminarSplash: true }, { esperar: 3000 }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, reposoMs: 500 } },
  { id: 'F8c-camino-api-lenta', escenario: 'encendida', titulo: 'Toda /members/camino/* tarda 9,5 s: Saltear no espera', camino: 'nuevo', fallas: { caminoLentoMs: 9500 }, pasos: [...EN_EL_SPLASH, SALTEAR, { esperarRuta: '/mi-templo' }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, rapidoMs: 6000, reposoMs: 800 } },
  { id: 'F8d-camino-api-lenta-terminar', escenario: 'encendida', titulo: 'Toda /members/camino/* tarda 9,5 s: el botón del cierre no espera', camino: 'nuevo', fallas: { caminoLentoMs: 9500 }, pasos: [...EN_EL_SPLASH, { terminarSplash: true, medir: true }],
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, rapidoMs: 6000, reposoMs: 800 } },
  { id: 'F9a-camino-forma-rara-login', escenario: 'encendida', titulo: 'El login trae `camino` con forma rara: Mi Templo, sin splash ni cuestionario', camino: 'raro', pasos: LOGIN,
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], reposoMs: 3000 } },
  { id: 'F9b-camino-forma-rara-arranque', escenario: 'encendida', titulo: '/auth/me trae `camino` con forma rara (arranque): Mi Templo', camino: 'raro', ...CON_SESION, pasos: [{ ir: '/' }],
    espera: { termina: '/mi-templo', nunca: ['/onboarding', '/bienvenida'], reposoMs: 3000 } },
  { id: 'F10-chunk-del-splash', escenario: 'encendida', titulo: 'F10 el pedido del chunk del splash falla: Mi Templo y sin recargas en bucle', camino: 'nuevo', fallas: { chunkSplash: 'abort' }, pasos: LOGIN,
    espera: { termina: '/mi-templo', nunca: SIN_ONBOARDING, documentosBienvenida: 1, documentosMiTemplo: 1, sinChunkDespuesDeMiTemplo: true, reposoMs: 9000 } },
]

const SIN_CHROME = 'no corrido: falta Chrome'
const CAMINO_DE_ESCENARIO = { hoy: 'ausente', 'api-vieja': 'ausente', apagada: 'viejo', encendida: 'nuevo' }

/** Una entrada de «a correr»: la variante, el escenario y lo que se espera. */
function plan(escenarios, conFallas, solo) {
  const corridas = []
  for (const nombre of escenarios) {
    for (const p of PUERTAS) {
      const espera = (ESPERADO_DESPUES[p.id] || {})[nombre]
      if (!espera) throw new Error(`falta el esperado de ${p.id} en el escenario ${nombre}`)
      corridas.push({ p, nombre, camino: CAMINO_DE_ESCENARIO[nombre], espera, antes: ANTES[p.id], nueva: false })
    }
    for (const n of [...NUEVAS, ...SALTOS]) {
      if (n.escenario === nombre) corridas.push({ p: n, nombre, camino: n.camino, espera: n.espera, antes: undefined, nueva: true })
    }
  }
  if (conFallas) for (const f of FALLAS) corridas.push({ p: f, nombre: 'fallas', camino: f.camino, espera: f.espera, antes: undefined, nueva: true })
  return corridas.filter((c) => !solo.length || solo.some((id) => c.p.id.startsWith(id)))
}

/** Cuántas veces pidió la app `METODO /ruta` (sin la query ni el estado). */
function contar(pedidos, clave) {
  return pedidos.filter((x) => x.split(' -> ')[0].split('?')[0] === clave).length
}

/** → { ok, motivos[] }: todo lo que se afirma de un recorrido contra su `espera`. */
function evaluar(espera, dato, extra = {}) {
  const motivos = []
  const ruta = dato.ruta
  const texto = dato.texto || ''
  const visitadas = dato.visitadas || []
  if (espera.termina !== undefined && ruta !== espera.termina) motivos.push(`terminó en ${ruta}, esperaba ${espera.termina}`)
  if (espera.no !== undefined && ruta === espera.no) motivos.push(`terminó en ${ruta}, que no debía ser`)
  for (const t of espera.sinTexto || []) if (texto.includes(t)) motivos.push(`aparece el texto «${t}»`)
  for (const t of espera.conTexto || []) if (!texto.includes(t)) motivos.push(`falta el texto «${t}»`)
  for (const r of espera.pasa || []) if (!visitadas.includes(r)) motivos.push(`no pasó por ${r} (pasó por ${visitadas.join(' > ') || 'nada'})`)
  for (const r of espera.nunca || []) if (visitadas.includes(r) || ruta === r) motivos.push(`pasó por ${r} y no debía`)
  for (const b of dato.botones || []) {
    if (!b.encontrado) motivos.push(`no se encontró el botón «${b.texto}»`)
    else {
      if (!b.dentro) motivos.push(`el botón «${b.texto}» queda fuera de la pantalla o sin tamaño (${JSON.stringify(b.rect)})`)
      if (b.tapado) motivos.push(`el botón «${b.texto}» está TAPADO por ${b.tapadoPor}`)
      if (b.cortado) motivos.push(`el texto del botón «${b.texto}» está cortado`)
    }
  }
  const pedidos = extra.pedidos || []
  for (const [clave, n] of Object.entries(espera.pedidos || {})) {
    const real = contar(pedidos, clave)
    if (real !== n) motivos.push(`${clave}: ${real} pedido(s), esperaba ${n}`)
  }
  for (const t of espera.pedidosContienen || []) if (!pedidos.some((x) => x.includes(t))) motivos.push(`no hubo ningún pedido a ${t}`)
  if (espera.historialIgual) {
    const h = dato.historial || {}
    if (h.antes === undefined || h.antes !== h.despues) motivos.push(`el largo del historial cambió al salir del splash (${h.antes} > ${h.despues}): no fue un replace`)
  }
  if (espera.rapidoMs !== undefined && !(dato.ultimaEsperaMs <= espera.rapidoMs)) motivos.push(`tardó ${dato.ultimaEsperaMs} ms en llegar a Mi Templo (tope ${espera.rapidoMs})`)
  if (extra.capacidad && extra.capacidad.sin.length) motivos.push(`la app NO mandó camino=2 en: ${extra.capacidad.sin.join(', ')}`)
  if (extra.proxy) {
    const docs = extra.proxy.documentos.filter((r) => r === '/bienvenida').length
    if (espera.documentosBienvenida !== undefined && docs > espera.documentosBienvenida) motivos.push(`${docs} cargas del documento /bienvenida (tope ${espera.documentosBienvenida}): recarga en bucle`)
    if (espera.documentosMiTemplo !== undefined) {
      const n = extra.proxy.documentos.filter((r) => r === '/mi-templo').length
      if (n !== espera.documentosMiTemplo) motivos.push(`${n} cargas completas del documento /mi-templo (esperaba ${espera.documentosMiTemplo})`)
    }
    // Sin bucle: después de la carga de /mi-templo la app no vuelve a pedir el módulo roto. (Antes de esa carga puede haber una
    // ráfaga de pedidos simultáneos: se anota en el informe, no es un bucle.)
    if (espera.sinChunkDespuesDeMiTemplo) {
      const det = extra.proxy.detalle || []
      const i = det.findIndex((x) => x.includes('DOCUMENTO /mi-templo'))
      const despues = i < 0 ? [] : det.slice(i + 1).filter((x) => !x.includes('DOCUMENTO'))
      if (i < 0) motivos.push('nunca hubo una carga completa de /mi-templo')
      else if (despues.some((x) => /CaminoPlayerPage/.test(x))) motivos.push(`la app volvió a pedir el módulo roto después de cargar /mi-templo (${despues.length} pedidos)`)
    }
  }
  return { ok: motivos.length === 0, motivos }
}

/**
 * JWT con la forma que lee la app (boot/auth.ts: `decodeAuthUser` pide userId, email, role y `isJwtExpired` mira `exp`).
 * Sin firma real: la API simulada no la verifica. Un token que no se pueda decodificar se trata como vencido y,
 * si /me falla por red o 5xx, el boot optimista no tiene claims y desloguea (así fallaron las puertas 10 en la corrida 1).
 */
function jwtDeMentira(vencido) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const ahora = Math.floor(Date.now() / 1000)
  const payload = { userId: 900001, email: 'alumno-mentira@example.test', role: 'member', iat: ahora - 7200, exp: vencido ? ahora - 3600 : ahora + 86400 }
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.firma-de-mentira`
}

function prepararStorage(p, sesion) {
  return sesion ? { accessToken: jwtDeMentira(Boolean(p.vencido)), refreshToken: 'refresh-mentira' } : {}
}

/** El escenario de la API simulada de una corrida: la base de la puerta + el `camino` + las fallas. */
function escenarioDe(c) {
  return escenario({ ...(c.nueva ? {} : c.p.escenario), ...(c.p.escenario_extra || {}), ...(c.p.onboardingCompleted !== undefined ? { onboardingCompleted: c.p.onboardingCompleted } : {}), camino: c.camino, fallas: c.p.fallas || {} })
}

async function correrPlaywright(c, base, nav) {
  const p = c.p
  const e = escenarioDe(c)
  const page = await nav.newPage()
  const errores = []
  const visitadas = []
  page.on('pageerror', (err) => errores.push(err.message))
  page.on('framenavigated', (fr) => {
    if (fr === page.mainFrame()) visitadas.push(new URL(fr.url()).pathname)
  })
  try {
    await instalarEnPagina(page, e)
    const st = prepararStorage(p, p.sesion)
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem('__228')) {
        sessionStorage.setItem('__228', '1')
        Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v))
      }
    }, st)
    for (const paso of p.pasos) {
      if (paso.ir) await page.goto(base + paso.ir, { waitUntil: 'domcontentloaded' })
      else if (paso.escribir) await page.fill(paso.escribir[0], paso.escribir[1], { timeout: 15000 })
      else if (paso.tocar) await page.click(paso.tocar, { timeout: 15000 })
      else if (paso.recargar) await page.reload({ waitUntil: 'domcontentloaded' })
      else if (paso.esperarRuta) await page.waitForURL((u) => u.pathname === paso.esperarRuta, { timeout: 20000 })
      else throw new Error(`paso no soportado en los motores A: ${JSON.stringify(paso)}`)
    }
    const objetivo = c.espera.termina
    if (objetivo !== undefined) await page.waitForURL((u) => u.pathname === objetivo, { timeout: 15000 }).catch(() => undefined)
    else await page.waitForTimeout(6000)
    const ruta = new URL(page.url()).pathname
    const texto = await page.evaluate(() => document.body.innerText)
    await page.screenshot({ path: path.join(SALIDA, `${p.id}-${c.nombre}.png`) })
    const v = evaluar(c.espera, { ruta, texto, visitadas }, { capacidad: e.capacidad })
    return { estado: v.ok ? 'pasa' : 'falla', motivos: v.motivos, ruta, visitadas, noSimulados: e.noSimulados, errores }
  } finally {
    await page.context().close().catch(() => undefined)
  }
}

/**
 * Motor B: página auxiliar TEMPORAL (public/__recorridos-228.html) con un iframe de 390 px del mismo origen.
 * Limpia el localStorage, deja la sesión de la puerta, ejecuta los pasos y devuelve {ruta, texto, visitadas, botones}
 * con un POST a la API simulada (sin --dump-dom). La imagen `__lento` frena el fin de carga hasta que termina.
 */
function paginaAux() {
  return `<!doctype html><meta charset=utf-8><body style="margin:0;background:#fff;overflow:hidden">
<img src="http://127.0.0.1:9229/api/__lento" width=1 height=1 style="position:absolute;opacity:0">
<iframe id=f style="position:absolute;left:0;top:0;width:390px;height:844px;border:0"></iframe><script>
const q=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(new URLSearchParams(location.search).get('p')),c=>c.charCodeAt(0))));
const esp=(ms)=>new Promise(r=>setTimeout(r,ms));
const f=document.getElementById('f');
const doc=()=>f.contentDocument;
const ruta=()=>{try{return f.contentWindow.location.pathname}catch(e){return ''}};
async function hasta(c,t){const fin=Date.now()+t;while(Date.now()<fin){try{if(c())return true}catch(e){}await esp(250)}return false}
const campoPor=(et)=>[...doc().querySelectorAll('.q-field')].find(x=>{const l=x.querySelector('.q-field__label');return l&&l.textContent.trim()===et});
const botonPor=(txt)=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===txt);
const visitadas=[];let ultima='';
setInterval(()=>{const r=ruta();if(r&&r!=='blank'&&r!==ultima){ultima=r;visitadas.push(r)}},10);
const historial={};
const botones=[];
// Mide el botón como lo vería un dedo: dentro de la pantalla de 390x844, con tamaño, sin nada encima y sin texto cortado.
function medir(txt){
 const b=botonPor(txt);
 if(!b){const r={texto:txt,encontrado:false};botones.push(r);return {r,b:null,toca:null}}
 const rc=b.getBoundingClientRect();
 const cx=rc.left+rc.width/2,cy=rc.top+rc.height/2;
 const arriba=doc().elementFromPoint(cx,cy);
 const tapado=!(arriba&&(arriba===b||b.contains(arriba)));
 const r={texto:txt,encontrado:true,rect:{x:Math.round(rc.left),y:Math.round(rc.top),w:Math.round(rc.width),h:Math.round(rc.height)},
  dentro:rc.width>0&&rc.height>0&&rc.left>=0&&rc.top>=0&&rc.right<=390&&rc.bottom<=844,
  tapado,tapadoPor:tapado&&arriba?(arriba.tagName+'.'+String(arriba.className).slice(0,40)):'',
  // El texto se mide con un Range (el pseudo-elemento after del botón agranda el área de toque y hace crecer scrollWidth sin cortar nada).
  cortado:(()=>{const g=doc().createRange();g.selectNodeContents(b);const t=g.getBoundingClientRect();return t.left<-0.5||t.right>390.5||t.top<-0.5||t.bottom>844.5||t.left<rc.left-2||t.right>rc.right+2||t.top<rc.top-2||t.bottom>rc.bottom+2})()};
 botones.push(r);return {r,b,toca:arriba}
}
let ultimaEsperaMs=null;
let cerrado=false;
async function cerrar(dato){if(cerrado)return;cerrado=true;try{await fetch('http://127.0.0.1:9229/api/__resultado',{method:'POST',body:JSON.stringify(dato)})}catch(e){}fetch('http://127.0.0.1:9229/api/__listo').catch(()=>0)}
setTimeout(()=>cerrar({error:'tope global de la página',visitadas}),q.topeGlobal);
(async()=>{try{
 localStorage.clear();sessionStorage.clear();
 Object.entries(q.storage).forEach(([k,v])=>localStorage.setItem(k,v));
 const log=[];
 for(const p of q.pasos){
  if(p.ir){f.src=p.ir;await esp(2000);log.push('ir '+p.ir)}
  else if(p.campo){const ok=await hasta(()=>campoPor(p.campo[0]),20000);if(!ok)throw new Error('no apareció el campo '+p.campo[0]+' (ruta '+ruta()+')');const i=campoPor(p.campo[0]).querySelector('input');i.focus();i.value=p.campo[1];i.dispatchEvent(new Event('input',{bubbles:true}));log.push('campo '+p.campo[0])}
  else if(p.elegir){const ok=await hasta(()=>campoPor(p.elegir),20000);if(!ok)throw new Error('no apareció el selector '+p.elegir);campoPor(p.elegir).querySelector('.q-field__control').click();const ok2=await hasta(()=>doc().querySelector('.q-menu .q-item'),5000);if(!ok2)throw new Error('el menú de '+p.elegir+' no abrió');doc().querySelector('.q-menu .q-item').click();await esp(500);log.push('elegir '+p.elegir)}
  else if(p.escribir){const ok=await hasta(()=>doc().querySelector(p.escribir[0]),20000);if(!ok)throw new Error('no apareció '+p.escribir[0]+' (ruta '+ruta()+')');const i=doc().querySelector(p.escribir[0]);i.focus();i.value=p.escribir[1];i.dispatchEvent(new Event('input',{bubbles:true}));log.push('escribir '+p.escribir[0])}
  else if(p.tocar){const ok=await hasta(()=>doc().querySelector(p.tocar),20000);if(!ok)throw new Error('no apareció '+p.tocar+' (ruta '+ruta()+')');await esp(300);doc().querySelector(p.tocar).click();log.push('tocar '+p.tocar)}
  else if(p.tocarTexto){const ok=await hasta(()=>botonPor(p.tocarTexto),20000);if(!ok)throw new Error('no apareció el botón '+p.tocarTexto+' (ruta '+ruta()+')');await esp(300);const m=medir(p.tocarTexto);(m.toca&&m.r.tapado?m.b:(m.toca||m.b)).click();log.push('tocarTexto '+p.tocarTexto+(m.r.tapado?' TAPADO':''))}
  else if(p.verBoton){const ok=await hasta(()=>botonPor(p.verBoton),20000);if(!ok){botones.push({texto:p.verBoton,encontrado:false});log.push('verBoton '+p.verBoton+' NO está')}else{await esp(300);medir(p.verBoton);log.push('verBoton '+p.verBoton)}}
  else if(p.recargar){f.contentWindow.location.reload();await esp(2500);log.push('recargar')}
  else if(p.atras){const antes=ruta();const largo=f.contentWindow.history.length;f.contentWindow.history.back();await esp(3500);log.push('atras (historial '+largo+', de '+antes+' a '+ruta()+')')}
  else if(p.historial){historial[p.historial]=f.contentWindow.history.length;log.push('historial '+p.historial+'='+historial[p.historial])}
  else if(p.reiniciarVisitadas){visitadas.length=0;ultima=ruta();log.push('reiniciarVisitadas en '+ultima)}
  else if(p.esperar){await esp(p.esperar);log.push('esperar '+p.esperar)}
  else if(p.terminarSplash){
   // Recorre el splash como un dedo: toca la apertura y las láminas, responde las preguntas, pulsa «Seguir» y «Listo»
   // y, en el cierre, el botón principal. Con 'hastaCierre' se detiene cuando aparece el cierre (sin pulsar nada).
   let n=0;const t0=Date.now();
   while(ruta()==='/bienvenida'&&n<80){
    n++;const d=doc();
    if(p.terminarSplash==='hastaCierre'&&d.querySelector('.close-cta')){log.push('cierre a la vista tras '+n+' pasos');break}
    const btn=d.querySelector('button.btn');const opt=d.querySelector('button.opt');const cine=d.querySelector('.cine');const pant=d.querySelector('.camino-screen');
    if(btn){
     const esCierre=Boolean(d.querySelector('.close-cta'));log.push('btn '+btn.textContent.trim());
     const t1=Date.now();btn.click();
     if(esCierre){const ok=await hasta(()=>ruta()!=='/bienvenida',20000);ultimaEsperaMs=Date.now()-t1;log.push('cierre pulsado, salió '+(ok?'en '+ultimaEsperaMs+' ms':'NO'));break}
    }
    else if(opt){opt.click();log.push('opt')}
    else if(cine){cine.click();log.push('cine')}
    else if(pant){pant.click();log.push('tap')}
    await esp(700);
   }
   log.push('terminarSplash: '+n+' pasos en '+(Date.now()-t0)+' ms, ruta '+ruta());
  }
  else if(p.esperarRuta){const t0=Date.now();const ok=await hasta(()=>ruta()===p.esperarRuta,20000);ultimaEsperaMs=Date.now()-t0;log.push('esperarRuta '+p.esperarRuta+(ok?' ok en '+ultimaEsperaMs+' ms':' NO llegó'))}
 }
 if(q.objetivo!==undefined)await hasta(()=>ruta()===q.objetivo,q.tope);else await esp(6000);
 await esp(q.reposo);
 await cerrar({ruta:ruta(),texto:doc().body.innerText.slice(0,2000),log,visitadas,botones,ultimaEsperaMs,historial});
}catch(e){await cerrar({error:String(e),ruta:ruta(),visitadas,botones})}
})();</script>`
}

async function correrB(c, base, estado, api, proxy) {
  const p = c.p
  const e = escenarioDe(c)
  estado.actual = e
  api.estado.resultado = null
  api.estado.registros.length = 0
  if (proxy) {
    proxy.estado.documentos.length = 0
    proxy.estado.bloqueados.length = 0
    proxy.estado.detalle.length = 0
  }
  const tope = e.me === 'lento' ? 25000 : 15000
  const espera = c.espera
  const q = {
    storage: prepararStorage(p, p.sesion),
    pasos: p.pasos,
    objetivo: espera.termina,
    tope,
    reposo: espera.reposoMs !== undefined ? espera.reposoMs : espera.no !== undefined || espera.sinTexto || espera.nunca ? 3000 : 800, // ruta ya alcanzada: espera corta; negativas: dejar que la app se asiente
    topeGlobal: 140000,
  }
  const url = `${base}/__recorridos-228.html?p=${Buffer.from(JSON.stringify(q)).toString('base64')}`
  const captura = path.join(SALIDA, `${p.id}-${c.nombre}.png`)
  const t0 = Date.now()
  const fallo = await correrChromeAsync(url, { screenshot: captura, tamano: '390,844', topeMs: 170000 })
  if (!api.estado.resultado) say(`  (chrome terminó en ${Date.now() - t0} ms sin resultado; url ${base}; ${fallo || 'sin error'})`)
  api.liberar()
  const dato = api.estado.resultado
  const pedidos = api.estado.registros.slice()
  const comun = { noSimulados: e.noSimulados, pedidos, capacidad: e.capacidad, proxy: proxy ? { documentos: proxy.estado.documentos.slice(), bloqueados: proxy.estado.bloqueados.slice(), detalle: proxy.estado.detalle.slice() } : undefined }
  if (!dato) return { estado: 'falla', motivos: [`sin resultado de la página${fallo ? ' (' + fallo + ')' : ''}`], ruta: '?', ...comun, errores: [`sin resultado de la página${fallo ? ' (' + fallo + ')' : ''}`] }
  if (dato.error) return { estado: 'falla', motivos: [dato.error], ruta: dato.ruta || '?', visitadas: dato.visitadas, ...comun, errores: [dato.error] }
  const v = evaluar(espera, dato, { pedidos, capacidad: e.capacidad, proxy: comun.proxy })
  return { estado: v.ok ? 'pasa' : 'falla', motivos: v.motivos, ruta: dato.ruta, visitadas: dato.visitadas, botones: dato.botones, historial: dato.historial, ultimaEsperaMs: dato.ultimaEsperaMs, texto: (dato.texto || '').slice(0, 400), ...comun, errores: [], log: dato.log }
}

function describirEsperado(espera) {
  const partes = []
  if (espera.termina !== undefined) partes.push(espera.termina)
  if (espera.no !== undefined) partes.push(`no ${espera.no}`)
  if (espera.pasa) partes.push(`pasa por ${espera.pasa.join(', ')}`)
  if (espera.nunca) partes.push(`nunca ${espera.nunca.join(', ')}`)
  if (espera.sinTexto) partes.push(`sin «${espera.sinTexto.join('», «')}»`)
  if (espera.rapidoMs) partes.push(`≤ ${espera.rapidoMs} ms`)
  return partes.join('; ')
}

/** Compara con el «antes» (228-RECORRIDOS-ANTES.md): sí / cambio esperado por diseño / NO. Solo las 25 variantes de las puertas. */
function coincideConAntes(c, r) {
  if (c.nueva) return 'nueva'
  const antes = c.antes
  if (antes === null) return r.ruta !== '/login' ? 'sí' : 'NO (cambió sin explicación)'
  if (r.ruta === antes) return 'sí'
  // `encendida` es el camino nuevo: que el alumno sin la marca vieja ya no vea el cuestionario ES el cambio (228-16 y 228-17).
  if (c.nombre === 'encendida') return 'cambio esperado por diseño (camino nuevo encendido, 228-16/17)'
  return c.espera.diseno ? `cambio esperado por diseño (${c.espera.diseno})` : 'NO (cambió sin explicación)'
}

function tablaMd(titulo, filas, meta) {
  const l = [`# ${titulo}`, '', ...meta, '', '| Variante | Escenario | Llegó a | Esperado | «Antes» | Coincide con el «antes» | Resultado |', '|---|---|---|---|---|---|---|']
  for (const f of filas) l.push(`| \`${f.id}\` | ${f.escenario} | \`${f.ruta}\` | ${f.esperado} | ${f.antes ? '`' + f.antes + '`' : '-'} | ${f.coincide} | ${f.estado === 'pasa' ? 'OK' : 'FALLA: ' + (f.motivos || []).join(' / ')} |`)
  return l.join('\n') + '\n'
}

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  const arg = (n) => {
    const i = process.argv.findIndex((x) => x === `--${n}` || x.startsWith(`--${n}=`))
    if (i < 0) return undefined
    const x = process.argv[i]
    return x.includes('=') ? x.slice(x.indexOf('=') + 1) : process.argv[i + 1]
  }
  const pedido = arg('escenario') || 'hoy'
  const escenarios = pedido === 'todos' ? ['api-vieja', 'apagada', 'encendida'] : pedido.split(',')
  for (const n of escenarios) if (!ESCENARIOS.includes(n)) throw new Error(`escenario desconocido: ${n} (${ESCENARIOS.join(', ')}, todos)`)
  const conFallas = process.argv.includes('--fallas')
  const solo = (arg('only') || '').split(',').filter(Boolean)
  const corridas = plan(escenarios, conFallas, solo)
  const etiqueta = `${escenarios.join('+')}${conFallas ? '+fallas' : ''}${solo.length ? '-' + solo.join('_') : ''}`
  const det = await detectarMotor()
  say(`motor: ${det.motor} (${det.detalle})`)
  say(`a correr: ${corridas.length} variantes (${etiqueta})`)
  const resultados = []
  if (det.motor === 'ninguno') {
    corridas.forEach((c) => resultados.push({ id: c.p.id, escenario: c.nombre, estado: SIN_CHROME }))
    fs.writeFileSync(path.join(SALIDA, `resultado-${etiqueta}.json`), JSON.stringify({ motor: 'ninguno', detalle: det.detalle, resultados }, null, 2))
    process.exitCode = 3
    return
  }
  let nav = null
  let api = null
  let proxy = null
  const estado = { actual: escenario() }
  let apagado = false
  // Ctrl-C o `timeout`: apagar igual (quasar dev, chrome del perfil, página auxiliar) antes de salir.
  const limpiarYSalir = () => {
    try {
      cerrarHuerfanos()
      fs.rmSync(AUX, { force: true })
    } finally {
      detenerApp().finally(() => process.exit(130))
    }
  }
  process.once('SIGTERM', limpiarYSalir)
  process.once('SIGINT', limpiarYSalir)
  const inicio = new Date().toISOString()
  try {
    if (det.motor === 'B') {
      api = await crearServidorApi({ puerto: 9229, obtenerEscenario: () => estado.actual })
      fs.writeFileSync(AUX, paginaAux())
    } else nav = await abrirNavegador(det.motor)
    const app = await iniciarApp({ puerto: 9228, host: det.motor === 'A' ? '127.0.0.1' : '0.0.0.0' })
    // Chrome de Windows llega a la app por localhost (mismo origen para la página auxiliar y el iframe).
    const base = det.motor === 'B' ? `http://localhost:${app.puerto}` : app.url
    if (det.motor === 'B' && corridas.some((c) => c.p.fallas && c.p.fallas.chunkSplash)) {
      proxy = await crearProxyApp({ puerto: 9231, destino: app.puerto })
      // El puerto nuevo tarda en estar visible desde Windows (reenvío de localhost de WSL): sin esta espera el primer pedido no llega.
      await new Promise((r) => setTimeout(r, 4000))
    }
    for (const c of corridas) {
      const p = c.p
      let r
      try {
        // F10: solo esa variante pasa por el proxy que corta el chunk del splash.
        const conProxy = det.motor === 'B' && p.fallas && p.fallas.chunkSplash ? proxy : null
        r = det.motor === 'B' ? await correrB(c, conProxy ? `http://localhost:${proxy.puerto}` : base, estado, api, conProxy) : await correrPlaywright(c, app.url, nav)
      } catch (err) {
        r = { estado: 'falla', ruta: '?', motivos: [err instanceof Error ? err.message : String(err)], errores: [err instanceof Error ? err.message : String(err)] }
      }
      const coincide = coincideConAntes(c, r)
      resultados.push({ id: p.id, titulo: p.titulo, escenario: c.nombre, test: p.test, esperado: describirEsperado(c.espera), antes: c.antes, coincide, ...r })
      say(`${r.estado.padEnd(6)} ${p.id} [${c.nombre}]  ruta=${r.ruta || '-'}  esperado=${describirEsperado(c.espera)}  antes=${coincide}${r.motivos && r.motivos.length ? '  MOTIVOS: ' + r.motivos.join(' / ') : ''}`)
    }
  } finally {
    if (nav) await nav.close().catch(() => undefined)
    if (api) await api.close().catch(() => undefined)
    if (proxy) await proxy.close().catch(() => undefined)
    if (det.motor !== 'A') cerrarHuerfanos()
    fs.rmSync(AUX, { force: true })
    apagado = await detenerApp()
    fs.writeFileSync(path.join(SALIDA, `resultado-${etiqueta}.json`), JSON.stringify({ motor: det.motor, inicio, resultados }, null, 2))
    const fallan = resultados.filter((x) => x.estado !== 'pasa')
    fs.writeFileSync(
      path.join(SALIDA, `resultado-${etiqueta}.md`),
      tablaMd(`Recorridos de las puertas (${etiqueta})`, resultados, [`Corrida: ${inicio}. Motor ${det.motor}. ${resultados.length} variantes, ${fallan.length} con FALLA.`]),
    )
    say(`${resultados.length - fallan.length} de ${resultados.length} variantes OK`)
    say(apagado ? 'OK-apagado' : 'ERROR-apagado')
    if (!apagado || fallan.length) process.exitCode = 1
  }
}

module.exports = { PUERTAS, NUEVAS, SALTOS, FALLAS, SIN_CHROME, evaluar, plan }

if (require.main === module) {
  main().catch((err) => {
    process.stdout.write('ERROR: ' + (err instanceof Error ? err.message : String(err)) + '\n')
    process.exitCode = 1
  })
}
