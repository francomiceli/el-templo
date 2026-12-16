'use strict'
// Las 13 puertas de entrada TAL COMO FUNCIONAN HOY (228-PUERTAS.md), recorridas en la app real (quasar dev).
// Uso: timeout 600 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs
// Requerirlo NO arranca nada: el corredor solo corre con require.main === module.
const fs = require('node:fs')
const path = require('node:path')
const { escenario, instalarEnPagina, crearServidorApi } = require('./api-simulada.cjs')
const { detectarMotor, abrirNavegador, cerrarHuerfanos, correrChromeAsync } = require('./browser.cjs')
const { iniciarApp, detenerApp } = require('./servidor-app.cjs')

const ROOT = path.resolve(__dirname, '..', '..', '..', '..')
const SALIDA = path.join(ROOT, '.docs', 'capturas-228', 'puertas-hoy')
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

const SIN_CHROME = 'no corrido: falta Chrome'

function evaluar(espera, ruta, texto) {
  if (espera.ruta !== undefined && ruta !== espera.ruta) return false
  if (espera.no !== undefined && ruta === espera.no) return false
  return !(espera.sinTexto || []).some((t) => texto.includes(t))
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

async function correrPlaywright(p, base, nav) {
  const e = escenario(p.escenario)
  const page = await nav.newPage()
  const errores = []
  page.on('pageerror', (err) => errores.push(err.message))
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
    }
    const objetivo = p.espera.ruta
    if (objetivo !== undefined) await page.waitForURL((u) => u.pathname === objetivo, { timeout: p.escenario.me === 'lento' ? 25000 : 15000 }).catch(() => undefined)
    else await page.waitForTimeout(6000)
    const ruta = new URL(page.url()).pathname
    const texto = await page.evaluate(() => document.body.innerText)
    await page.screenshot({ path: path.join(SALIDA, `${p.id}.png`) })
    return { estado: evaluar(p.espera, ruta, texto) ? 'pasa' : 'falla', ruta, noSimulados: e.noSimulados, errores }
  } finally {
    await page.context().close().catch(() => undefined)
  }
}

/**
 * Motor B: página auxiliar TEMPORAL (public/__recorridos-228.html) con un iframe de 390 px del mismo origen.
 * Limpia el localStorage, deja la sesión de la puerta, ejecuta los pasos y devuelve {ruta, texto} con un POST
 * a la API simulada (sin --dump-dom). La imagen `__lento` frena el fin de carga hasta que termina.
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
let cerrado=false;
async function cerrar(dato){if(cerrado)return;cerrado=true;try{await fetch('http://127.0.0.1:9229/api/__resultado',{method:'POST',body:JSON.stringify(dato)})}catch(e){}fetch('http://127.0.0.1:9229/api/__listo').catch(()=>0)}
setTimeout(()=>cerrar({error:'tope global de la página'}),q.topeGlobal);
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
  else if(p.recargar){f.contentWindow.location.reload();await esp(2500);log.push('recargar')}
  else if(p.esperarRuta){const ok=await hasta(()=>ruta()===p.esperarRuta,20000);log.push('esperarRuta '+p.esperarRuta+(ok?' ok':' NO llegó'))}
 }
 if(q.objetivo!==undefined)await hasta(()=>ruta()===q.objetivo,q.tope);else await esp(6000);
 await esp(q.reposo);
 await cerrar({ruta:ruta(),texto:doc().body.innerText.slice(0,2000),log});
}catch(e){await cerrar({error:String(e),ruta:ruta()})}
})();</script>`
}

async function correrB(p, base, estado, api) {
  const e = escenario(p.escenario)
  estado.actual = e
  api.estado.resultado = null
  api.estado.registros.length = 0
  const tope = p.escenario.me === 'lento' ? 25000 : 15000
  const q = {
    storage: prepararStorage(p, p.sesion),
    pasos: p.pasos,
    objetivo: p.espera.ruta,
    tope,
    reposo: p.espera.no !== undefined || p.espera.sinTexto ? 3000 : 800, // ruta ya alcanzada: espera corta; negativas: dejar que la app se asiente
    topeGlobal: 120000,
  }
  const url = `${base}/__recorridos-228.html?p=${Buffer.from(JSON.stringify(q)).toString('base64')}`
  const fallo = await correrChromeAsync(url, { screenshot: path.join(SALIDA, `${p.id}.png`), tamano: '390,844', topeMs: 150000 })
  api.liberar()
  const dato = api.estado.resultado
  const pedidos = api.estado.registros.slice()
  const comun = { noSimulados: e.noSimulados, pedidos }
  if (!dato) return { estado: 'falla', ruta: '?', ...comun, errores: [`sin resultado de la página${fallo ? ' (' + fallo + ')' : ''}`] }
  if (dato.error) return { estado: 'falla', ruta: dato.ruta || '?', ...comun, errores: [dato.error] }
  return { estado: evaluar(p.espera, dato.ruta, dato.texto) ? 'pasa' : 'falla', ruta: dato.ruta, ...comun, errores: [], log: dato.log }
}

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  const det = await detectarMotor()
  say(`motor: ${det.motor} (${det.detalle})`)
  const resultados = []
  if (det.motor === 'ninguno') {
    PUERTAS.forEach((p) => resultados.push({ id: p.id, estado: SIN_CHROME }))
    fs.writeFileSync(path.join(SALIDA, 'resultado.json'), JSON.stringify({ motor: 'ninguno', detalle: det.detalle, resultados }, null, 2))
    process.exitCode = 3
    return
  }
  let nav = null
  let api = null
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
  const solo = (process.argv.find((x) => x.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean)
  try {
    if (det.motor === 'B') {
      api = await crearServidorApi({ puerto: 9229, obtenerEscenario: () => estado.actual })
      fs.writeFileSync(AUX, paginaAux())
    } else nav = await abrirNavegador(det.motor)
    const app = await iniciarApp({ puerto: 9228, host: det.motor === 'A' ? '127.0.0.1' : '0.0.0.0' })
    // Chrome de Windows llega a la app por localhost (mismo origen para la página auxiliar y el iframe).
    const base = det.motor === 'B' ? `http://localhost:${app.puerto}` : app.url
    for (const p of PUERTAS.filter((x) => !solo.length || solo.some((id) => x.id.startsWith(id)))) {
      try {
        const r = det.motor === 'B' ? await correrB(p, base, estado, api) : await correrPlaywright(p, app.url, nav)
        resultados.push({ id: p.id, titulo: p.titulo, test: p.test, esperado: p.espera, ...r })
      } catch (err) {
        resultados.push({ id: p.id, titulo: p.titulo, estado: 'falla', errores: [err instanceof Error ? err.message : String(err)] })
      }
      const r = resultados[resultados.length - 1]
      say(`${r.estado.padEnd(6)} ${p.id}  ruta=${r.ruta || '-'}  esperada=${JSON.stringify(p.espera)}`)
    }
  } finally {
    if (nav) await nav.close().catch(() => undefined)
    if (api) await api.close().catch(() => undefined)
    if (det.motor !== 'A') cerrarHuerfanos()
    fs.rmSync(AUX, { force: true })
    apagado = await detenerApp()
    const archivo = path.join(SALIDA, solo.length ? `resultado-${solo.join('_')}.json` : 'resultado.json')
    fs.writeFileSync(archivo, JSON.stringify({ motor: det.motor, resultados }, null, 2))
    say(apagado ? 'OK-apagado' : 'ERROR-apagado')
    if (!apagado) process.exitCode = 1
  }
}

module.exports = { PUERTAS, SIN_CHROME }

if (require.main === module) {
  main().catch((err) => {
    process.stdout.write('ERROR: ' + (err instanceof Error ? err.message : String(err)) + '\n')
    process.exitCode = 1
  })
}
