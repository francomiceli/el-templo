'use strict'
// Las 13 puertas de entrada TAL COMO FUNCIONAN HOY (228-PUERTAS.md), recorridas en la app real (quasar dev).
// Uso: timeout 600 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs
// Requerirlo NO arranca nada: el corredor solo corre con require.main === module.
const fs = require('node:fs')
const path = require('node:path')
const { escenario, instalarEnPagina, crearServidorApi } = require('./api-simulada.cjs')
const { detectarMotor, abrirNavegador, cerrarHuerfanos, correrChromeSinVentana } = require('./browser.cjs')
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
const CON_SESION = { sesion: true }

/** Pasos: ir, escribir [sel, texto], tocar sel, recargar. Espera: ruta exacta, o `no` (ruta que NO debe ser). */
const PUERTAS = [
  { id: '01-registro', titulo: 'Registro propio', test: 'A', escenario: { onboardingCompleted: 'ausente' },
    pasos: [{ ir: '/register' }, { escribir: ['input[type=email]', 'alumno-mentira@example.test'] }, { escribir: ['input[type=password]', 'clave-de-mentira'] }, { tocar: 'button[type=submit]' }], espera: { ruta: '/onboarding' } },
  { id: '02a-login-sin-marca', titulo: 'Login sin marca', test: 'A', escenario: {}, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '02b-login-con-marca', titulo: 'Login con marca', test: 'A', escenario: { onboardingCompleted: true }, pasos: LOGIN, espera: { ruta: '/' } },
  { id: '02c-login-401', titulo: 'Credenciales malas', test: 'A', escenario: { login: '401' }, pasos: LOGIN, espera: { ruta: '/login' } },
  { id: '03-alta-recepcion', titulo: 'Alta por recepción (prueba, sin marca)', test: 'A', escenario: { rol: 'prueba' }, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '04a-magic-link', titulo: 'Magic link sin marca, sin cuestionario', test: 'P/D', escenario: {}, pasos: [{ ir: '/r/trial?t=token-de-mentira&d=reservas' }], espera: { ruta: '/reservas' } },
  { id: '04b-magic-link-recarga', titulo: 'Magic link y recarga: el permiso vive en memoria', test: 'P', escenario: {}, pasos: [{ ir: '/r/trial?t=token-de-mentira&d=reservas' }, { esperarRuta: '/reservas' }, { recargar: true }], espera: { ruta: '/onboarding' } },
  { id: '04c-magic-link-roto', titulo: 'Token roto sin sesión', test: 'A', escenario: { canje: '401' }, pasos: [{ ir: '/r/trial?t=roto&d=reservas' }], espera: { ruta: '/login' } },
  { id: '05-prueba-autoservicio', titulo: 'Sesión de prueba, sin marca', test: 'A', escenario: { rol: 'prueba' }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/onboarding' } },
  { id: '06-wellhub', titulo: 'Wellhub habilitado, sin marca', test: 'A', escenario: { rol: 'prueba' }, pasos: LOGIN, espera: { ruta: '/onboarding' } },
  { id: '07-invitacion', titulo: 'Invitación pendiente tras el login', test: 'P', escenario: { invitacionPendiente: true, rol: 'prueba' }, pasos: LOGIN, espera: { ruta: '/activar-invitacion' } },
  { id: '08-reinstalar', titulo: 'Reinstalar: sin sesión guardada', test: 'R', escenario: {}, pasos: [{ ir: '/' }], espera: { ruta: '/login' } },
  { id: '09a-vencida-refresh-ok', titulo: 'Access vencido, refresh válido', test: 'R', escenario: { me: '401-una-vez', onboardingCompleted: true }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/' } },
  { id: '09b-vencida-refresh-401', titulo: 'Refresh rechazado', test: 'R', escenario: { me: '401', refresh: '401' }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/login' } },
  { id: '09c-vencida-red', titulo: 'Refresh sin respuesta: no desloguea', test: 'R', escenario: { me: '401', refresh: 'sin-respuesta' }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { no: '/login' } },
  ...['500', 'sin-respuesta', 'lento', '429'].map((me) => ({ id: `10-${me}`, titulo: `Arranque con /me ${me}`, test: 'R', escenario: { me, onboardingCompleted: true }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/', no: '/onboarding' } })),
  ...['401', '403'].map((me) => ({ id: `10-${me}`, titulo: `Arranque con /me ${me}`, test: 'R', escenario: { me }, ...CON_SESION, pasos: [{ ir: '/' }], espera: { ruta: '/login' } })),
  { id: '11-app-vieja-ruta-interna', titulo: 'Ruta interna con sesión sin marca', test: 'P', escenario: {}, ...CON_SESION, pasos: [{ ir: '/reservas' }], espera: { ruta: '/onboarding', sinTexto: ['Saltear', 'Cerrar sesión'] } },
  { id: '12-reinicio-android', titulo: 'Recarga a mitad del cuestionario (el reinicio nativo no se automatiza)', test: 'D', escenario: {}, ...CON_SESION, pasos: [{ ir: '/onboarding' }, { recargar: true }], espera: { ruta: '/onboarding' } },
  { id: '13a-notificacion-sin-sesion', titulo: 'Ruta interna sin sesión, luego login con marca', test: 'D', escenario: { onboardingCompleted: true }, pasos: [{ ir: '/reservas' }, { esperarRuta: '/login' }, ...LOGIN.slice(1)], espera: { ruta: '/reservas' } },
  { id: '13b-notificacion-con-sesion', titulo: 'Ruta interna con sesión sin marca', test: 'D', escenario: {}, ...CON_SESION, pasos: [{ ir: '/reservas' }], espera: { ruta: '/onboarding' } },
]

const SIN_CHROME = 'no corrido: falta Chrome'

function evaluar(espera, ruta, texto) {
  if (espera.ruta !== undefined && ruta !== espera.ruta) return false
  if (espera.no !== undefined && ruta === espera.no) return false
  return !(espera.sinTexto || []).some((t) => texto.includes(t))
}

function prepararStorage(p, sesion) {
  return sesion ? { accessToken: 'token-mentira', refreshToken: 'refresh-mentira' } : {}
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

/** Motor B: página auxiliar temporal con iframe de 390 px del mismo origen; resultado en un <pre>. */
function paginaAux() {
  return `<!doctype html><meta charset=utf-8><body style="margin:0"><pre id=r>pendiente</pre><img src="http://127.0.0.1:9229/api/__lento" width=1 height=1>
<iframe id=f style="width:390px;height:844px;border:0"></iframe><script>
const q=JSON.parse(atob(new URLSearchParams(location.search).get('p')));
const esp=(ms)=>new Promise(r=>setTimeout(r,ms));
const doc=()=>document.getElementById('f').contentDocument;
const ruta=()=>{try{return document.getElementById('f').contentWindow.location.pathname}catch(e){return ''}};
async function hasta(c,t){const fin=Date.now()+t;while(Date.now()<fin){try{if(c())return true}catch(e){}await esp(250)}return false}
(async()=>{try{
 Object.entries(q.storage).forEach(([k,v])=>localStorage.setItem(k,v));
 const f=document.getElementById('f');
 for(const p of q.pasos){
  if(p.ir){f.src=p.ir;await esp(1500)}
  else if(p.escribir){await hasta(()=>doc().querySelector(p.escribir[0]),15000);const i=doc().querySelector(p.escribir[0]);i.focus();i.value=p.escribir[1];i.dispatchEvent(new Event('input',{bubbles:true}))}
  else if(p.tocar){await hasta(()=>doc().querySelector(p.tocar),15000);doc().querySelector(p.tocar).click()}
  else if(p.recargar){f.contentWindow.location.reload();await esp(2000)}
  else if(p.esperarRuta){await hasta(()=>ruta()===p.esperarRuta,20000)}
 }
 if(q.objetivo!==undefined)await hasta(()=>ruta()===q.objetivo,q.tope);else await esp(6000);
 await esp(500);
 document.getElementById('r').textContent=JSON.stringify({ruta:ruta(),texto:doc().body.innerText.slice(0,2000)});
}catch(e){document.getElementById('r').textContent=JSON.stringify({error:String(e)})}
 fetch('http://127.0.0.1:9229/api/__listo').catch(()=>0);
})();</script>`
}

async function correrB(p, base, estado) {
  const e = escenario(p.escenario)
  estado.actual = e
  const q = { storage: prepararStorage(p, p.sesion), pasos: p.pasos, objetivo: p.espera.ruta, tope: p.escenario.me === 'lento' ? 25000 : 15000 }
  const url = `${base}/__recorridos-228.html?p=${Buffer.from(JSON.stringify(q)).toString('base64')}`
  const html = correrChromeSinVentana(url, { dumpDom: true, screenshot: path.join(SALIDA, `${p.id}.png`), tamano: '500,900', topeMs: 90000 })
  const m = /<pre id="r">([\s\S]*?)<\/pre>/.exec(html)
  if (!m) return { estado: 'falla', ruta: '?', noSimulados: e.noSimulados, errores: ['sin resultado en el <pre>'] }
  const dato = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
  if (dato.error) return { estado: 'falla', ruta: '?', noSimulados: e.noSimulados, errores: [dato.error] }
  return { estado: evaluar(p.espera, dato.ruta, dato.texto) ? 'pasa' : 'falla', ruta: dato.ruta, noSimulados: e.noSimulados, errores: [] }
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
  try {
    if (det.motor === 'B') {
      api = await crearServidorApi({ puerto: 9229, obtenerEscenario: () => estado.actual })
      fs.writeFileSync(AUX, paginaAux())
    } else nav = await abrirNavegador(det.motor)
    const app = await iniciarApp({ puerto: 9228, host: det.motor === 'A' ? '127.0.0.1' : '0.0.0.0' })
    for (const p of PUERTAS) {
      try {
        const r = det.motor === 'B' ? await correrB(p, app.url, estado) : await correrPlaywright(p, app.url, nav)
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
    fs.writeFileSync(path.join(SALIDA, 'resultado.json'), JSON.stringify({ motor: det.motor, resultados }, null, 2))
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
