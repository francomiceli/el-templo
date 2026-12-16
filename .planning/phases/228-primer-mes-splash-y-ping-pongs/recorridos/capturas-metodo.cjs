'use strict'
// Capturas de El método nuevo (228-28) a 390x844, DENTRO del layout de la app (con su encabezado y su barra de abajo).
// Uso (primer plano, timeout 600000):
//   cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-metodo.cjs [--rutas=5] [--formatos=5] [--paso=640] [--intentos=3]
// Salida: .docs/capturas-228/metodo/*.png (NO se commitean), medidas.json y capturas.log. La última línea es OK-apagado o ERROR-apagado.
//
// Pantallas:
//   portada.png                  la portada de Oráculo con El método nuevo (perfil con el primer mes ENCENDIDO, alumno de camino viejo)
//   portada-abajo.png            la misma portada bajada: las filas «Las rutas» y «Los formatos» debajo de los siete capítulos
//   capitulo-1-inicio.png        capítulo I, primera pantalla (la apertura, que se anima)
//   capitulo-2-inicio.png        capítulo II, primera pantalla (la bienvenida con los romanos)
//   capitulo-1-cierre.png        capítulo I, cierre con sus dos links (Reservas y QR)
//   capitulo-6-cierre.png        capítulo VI, cierre con sus dos links (Entrenar y Tus músculos)
//   capitulo-7-cierre.png        capítulo VII, cierre sin links
//   rutas-1.png ... rutas-N.png  la lista de rutas bajando de a una pantalla
//   formatos-1.png ...           la lista de formatos bajando de a una pantalla
//   rutas-error.png              el catálogo responde 500
//   portada-apagado.png          el primer mes APAGADO: El método de hoy, sin cambios
// Motor B (Chrome de Windows sin ventana). Sin motor: imprime NO-CORRIDO y sale con 3 sin instalar nada.
const fs = require('node:fs')
const path = require('node:path')
const { escenario } = require('./api-simulada.cjs')
const { detectarMotor, cerrarHuerfanos } = require('./browser.cjs')
const { iniciarApp, detenerApp } = require('./servidor-app.cjs')
const { crearServidor, capturarGrupo, paginaAux, AUX, ROOT } = require('./capturas-grilla.cjs')

const SALIDA = path.join(ROOT, '.docs', 'capturas-228', 'metodo')
const LOG = path.join(SALIDA, 'capturas.log')
const salidaLog = []
const say = (linea) => {
  process.stdout.write(linea + '\n')
  salidaLog.push(linea)
}
const argumento = (nombre, porDefecto) => {
  const a = process.argv.find((x) => x.startsWith(`--${nombre}=`))
  return a ? a.slice(nombre.length + 3) : porDefecto
}

const RUTAS = Number(argumento('rutas', '5'))
const FORMATOS = Number(argumento('formatos', '5'))
const PASO = Number(argumento('paso', '640'))
const INTENTOS = Number(argumento('intentos', '3'))
const LOTE = 9

const CAPITULO = '/training/guia/metodo/'
const LISTO_CAP = '.camino-player .camino-screen'
const CIERRE = '.close-cta .btn'

function lista(prefijo, ruta, cuantas) {
  return Array.from({ length: cuantas }, (_, i) => ({ id: `${prefijo}-${i + 1}`, ruta, listo: '.metodo-lista__row', scrollY: i * PASO }))
}

/** Un escenario de la API simulada por cada grupo de pantallas (la API simulada es una sola por corrida de Chrome). */
const ESCENARIOS = [
  {
    nombre: 'normal',
    escenario: () => escenario({ onboardingCompleted: true, camino: 'viejo-encendido' }),
    shots: [
      { id: 'portada', ruta: '/training/guia/inicio', listo: '.guia-home__card--metodo' },
      { id: 'portada-abajo', ruta: '/training/guia/inicio', listo: '.guia-home__card--metodo', scrollY: 400 },
      { id: 'capitulo-1-inicio', ruta: CAPITULO + '1', listo: LISTO_CAP },
      { id: 'capitulo-2-inicio', ruta: CAPITULO + '2', listo: LISTO_CAP },
      { id: 'capitulo-1-cierre', ruta: CAPITULO + '1', listo: LISTO_CAP, hasta: CIERRE },
      { id: 'capitulo-6-cierre', ruta: CAPITULO + '6', listo: LISTO_CAP, hasta: CIERRE },
      { id: 'capitulo-7-cierre', ruta: CAPITULO + '7', listo: LISTO_CAP, hasta: CIERRE },
      ...lista('rutas', CAPITULO + 'rutas', RUTAS),
      ...lista('formatos', CAPITULO + 'formatos', FORMATOS),
    ],
  },
  {
    nombre: 'error',
    escenario: () => escenario({ onboardingCompleted: true, camino: 'viejo-encendido', fallas: { catalogo: 500 } }),
    shots: [
      { id: 'rutas-error', ruta: CAPITULO + 'rutas', listo: '.metodo-lista__retry' },
      { id: 'formatos-error', ruta: CAPITULO + 'formatos', listo: '.metodo-lista__retry' },
    ],
  },
  {
    nombre: 'apagado',
    escenario: () => escenario({ onboardingCompleted: true, camino: 'viejo' }),
    shots: [{ id: 'portada-apagado', ruta: '/training/guia/inicio', listo: '.guia-home__card--guia' }],
  },
]

function trozos(lista, n) {
  const out = []
  for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n))
  return out
}

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  const det = await detectarMotor()
  if (det.motor !== 'B') {
    // Este script usa la página auxiliar con iframes del motor B (el único que anda, ver 228-NAVEGADOR.md).
    say(`NO-CORRIDO: falta Chrome del motor B (${det.detalle})`)
    process.exitCode = 3
    return
  }
  say(`motor: ${det.motor} (${det.detalle})`)
  const solo = argumento('solo', '')
  let actual = ESCENARIOS[0]
  let api = null
  const todas = { ok: [], fallas: [], medidas: {} }
  try {
    api = await crearServidor(9229, () => actual.escenario())
    fs.writeFileSync(AUX, paginaAux())
    const app = await iniciarApp({ puerto: 9228, host: '0.0.0.0' })
    const base = `http://localhost:${app.puerto}`
    const ids = argumento('ids', '').split(',').filter(Boolean)
    for (const esc of ESCENARIOS.filter((e) => !solo || e.nombre === solo)) {
      if (ids.length) esc.shots = esc.shots.filter((s) => ids.includes(s.id))
      if (esc.shots.length === 0) continue
      actual = { ...esc, escenario: (() => { const e = esc.escenario(); return () => e })() }
      for (const [i, grupo] of trozos(esc.shots, LOTE).entries()) {
        let pendientes = grupo
        for (let intento = 1; intento <= INTENTOS && pendientes.length > 0; intento++) {
          const r = await capturarGrupo({ shots: pendientes, base, api, salida: SALIDA, say, nombre: `${esc.nombre}-${i + 1}-${intento}` })
          todas.ok.push(...r.ok)
          Object.assign(todas.medidas, r.medidas)
          pendientes = pendientes.filter((s) => !r.ok.includes(s.id))
          for (const f of r.fallas) say(`FALLA intento ${intento}: ${f.id}: ${f.nota}`)
        }
        for (const s of pendientes) todas.fallas.push(s.id)
      }
    }
  } catch (err) {
    say('ERROR: ' + (err instanceof Error ? err.message : String(err)))
    process.exitCode = 1
  } finally {
    if (api) await api.close().catch(() => undefined)
    cerrarHuerfanos()
    fs.rmSync(AUX, { force: true })
    const apagado = await detenerApp()
    say(`capturas listas: ${todas.ok.length}; no corridas: ${todas.fallas.length ? todas.fallas.join(', ') : 'ninguna'}`)
    say(apagado ? 'OK-apagado' : 'ERROR-apagado')
    if (!apagado) process.exitCode = 1
    fs.writeFileSync(path.join(SALIDA, 'medidas.json'), JSON.stringify(todas.medidas, null, 1))
    fs.writeFileSync(LOG, salidaLog.join('\n') + '\n')
  }
}

main()
