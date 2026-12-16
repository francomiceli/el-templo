'use strict'
// Capturas de la portada de Ágora a 390x844, dentro del layout (228-28, tarea extra pedida por el orquestador: el commit
// 39dfb0a51 reescribió `AgoraPage.vue` con un v-for sobre el orden de `utils/agora-view.ts` sin verla en un navegador).
// Uso (primer plano, timeout 600000):
//   cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-agora.cjs [--intentos=3]
// Salida: .docs/capturas-228/agora-encuentros/*.png (NO se commitean), medidas.json y capturas.log. La última línea es OK-apagado.
//   con-encuentros-1.png ...  (a) con un encuentro a futuro: Tu resumen, Encuentros y Olimpo, bajando de a una pantalla
//   con-encuentros-completa.png  lo mismo en una sola imagen (ventana alta, 390x1700, sin scroll)
//   sin-encuentros-1.png ...  (b) la API simulada responde la lista de encuentros vacía: Encuentros baja al final
//   sin-encuentros-completa.png  lo mismo en una sola imagen
const fs = require('node:fs')
const path = require('node:path')
const { escenario } = require('./api-simulada.cjs')
const { detectarMotor, cerrarHuerfanos } = require('./browser.cjs')
const { iniciarApp, detenerApp } = require('./servidor-app.cjs')
const { crearServidor, capturarGrupo, paginaAux, AUX, ROOT } = require('./capturas-grilla.cjs')

const SALIDA = path.join(ROOT, '.docs', 'capturas-228', 'agora-encuentros')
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
const INTENTOS = Number(argumento('intentos', '3'))
const ALTA = 1700

function shotsDe(prefijo) {
  const base = { ruta: '/agora', listo: '.agora-page__stack', espera: 3500 }
  return [
    { ...base, id: `${prefijo}-1` },
    { ...base, id: `${prefijo}-2`, scrollY: 560 },
    { ...base, id: `${prefijo}-3`, scrollY: 1400 },
    { ...base, id: `${prefijo}-completa`, alto: ALTA },
  ]
}

const ESCENARIOS = [
  { nombre: 'con', escenario: () => escenario({ onboardingCompleted: true, camino: 'viejo', encuentros: 'con' }), shots: shotsDe('con-encuentros') },
  { nombre: 'sin', escenario: () => escenario({ onboardingCompleted: true, camino: 'viejo', encuentros: 'sin' }), shots: shotsDe('sin-encuentros') },
]

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  const det = await detectarMotor()
  if (det.motor !== 'B') {
    say(`NO-CORRIDO: falta Chrome del motor B (${det.detalle})`)
    process.exitCode = 3
    return
  }
  say(`motor: ${det.motor} (${det.detalle})`)
  let actual = ESCENARIOS[0]
  let api = null
  const todas = { ok: [], fallas: [], medidas: {} }
  try {
    api = await crearServidor(9229, () => actual.escenario())
    fs.writeFileSync(AUX, paginaAux())
    const app = await iniciarApp({ puerto: 9228, host: '0.0.0.0' })
    const base = `http://localhost:${app.puerto}`
    for (const esc of ESCENARIOS) {
      actual = { ...esc, escenario: (() => { const e = esc.escenario(); return () => e })() }
      let pendientes = esc.shots
      for (let intento = 1; intento <= INTENTOS && pendientes.length > 0; intento++) {
        const r = await capturarGrupo({ shots: pendientes, base, api, salida: SALIDA, say, nombre: `${esc.nombre}-${intento}` })
        todas.ok.push(...r.ok)
        Object.assign(todas.medidas, r.medidas)
        pendientes = pendientes.filter((s) => !r.ok.includes(s.id))
        for (const f of r.fallas) say(`FALLA intento ${intento}: ${f.id}: ${f.nota}`)
      }
      for (const s of pendientes) todas.fallas.push(s.id)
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
