import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 228, plan 17. El vitest de la app corre en `node` y no monta componentes: se lee la página y las rutas
// como texto y se fija lo que no puede cambiar sin que alguien lo note (R-01: nada deja al alumno encerrado).

const here = dirname(fileURLToPath(import.meta.url))
const camino = join(here, '..')
const read = (...parts: string[]): string => readFileSync(join(camino, ...parts), 'utf8')

const ROUTES = read('routes.ts')
const PAGE = read('pages', 'CaminoPlayerPage.vue')

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}
const CODE = stripComments(PAGE)

describe('rutas del alumno', () => {
  it('/bienvenida es camino-splash y pide sesión', () => {
    expect(ROUTES).toMatch(
      /path: '\/bienvenida',\s*name: 'camino-splash',[^{}]*?meta: \{ requiresAuth: true \}/,
    )
  })

  it('/tu-camino/:step acotado a un dígito es camino-ping-pong y pide sesión', () => {
    expect(ROUTES).toContain("path: '/tu-camino/:step(\\\\d)'")
    expect(ROUTES).toMatch(
      /name: 'camino-ping-pong',[^{}]*?props: true,[^{}]*?meta: \{ requiresAuth: true \}/,
    )
  })

  it('cada nombre aparece una sola vez como name', () => {
    expect(ROUTES.match(/name: 'camino-splash'/g) ?? []).toHaveLength(1)
    expect(ROUTES.match(/name: 'camino-ping-pong'/g) ?? []).toHaveLength(1)
  })

  it('las dos son de nivel raíz, sin layout ni hijos', () => {
    expect(ROUTES).not.toMatch(/name:\s*'layout'/)
    expect(ROUTES).not.toContain('children')
  })

  it('camino-dev sigue dentro de import.meta.env.DEV y las del alumno quedan fuera', () => {
    const dev = ROUTES.indexOf('...(import.meta.env.DEV')
    expect(dev).toBeGreaterThanOrEqual(0)
    const devClose = ROUTES.indexOf(': []),', dev)
    expect(devClose).toBeGreaterThan(dev)
    expect(ROUTES.slice(dev, devClose)).toContain("'camino-dev'")
    expect(ROUTES.slice(dev, devClose)).not.toContain('camino-splash')
    expect(ROUTES.slice(dev, devClose)).not.toContain('camino-ping-pong')
    expect(ROUTES.indexOf("name: 'camino-splash'")).toBeGreaterThan(devClose)
  })
})

describe('CaminoPlayerPage: fallar abierto (F3, F4, F10)', () => {
  it('atrapa los errores de dibujo, no los propaga y saca al alumno por la sesión', () => {
    expect(CODE).toContain('onErrorCaptured(')
    expect(CODE).toContain('return false')
    expect(CODE).toContain("session.fail('render'")
  })

  it('arma el contenido con resolveCaminoPlayerMount y la sesión con createCaminoPlayerSession', () => {
    expect(CODE).toContain('createCaminoPlayerSession(')
    expect(CODE).toContain('resolveCaminoPlayerMount(')
    expect(CODE).toContain("session.fail('content_missing')")
  })

  it('arrancar la sesión está dentro de un try/catch que sale a Mi Templo', () => {
    const start = CODE.indexOf('function mountLive')
    expect(start).toBeGreaterThanOrEqual(0)
    const body = CODE.slice(start, CODE.indexOf('const liveMount', start))
    expect(body).toContain('try {')
    expect(body).toContain('catch (err: unknown)')
    expect(body).toContain('leaveToHome()')
    expect(body).toContain('session.start()')
  })

  it('el modo de entrada y el splash pendiente salen del perfil (A18), con el perfil viejo como desconocido', () => {
    expect(CODE).toContain("userStore.profileStale\n      ? 'desconocido'")
    expect(CODE).toContain('resolveCaminoEntryMode(userStore.profile)')
    expect(CODE).toContain('splashPending: userStore.profile?.camino?.splashPending === true')
  })

  it('cada manejador de pantalla pasa por run(): una excepción termina en la sesión', () => {
    for (const name of ['advance', 'finish', 'onSkip', 'onAnswer']) {
      const at = CODE.indexOf(`function ${name}(`)
      expect(at, name).toBeGreaterThanOrEqual(0)
      expect(CODE.slice(at, at + 60), name).toContain('run(')
    }
    expect(CODE).toContain("session.fail('handler'")
  })

  it('la salida es SIEMPRE con replace a Mi Templo (nunca push) y con último recurso', () => {
    expect(CODE).not.toContain('router.push')
    expect(CODE).toContain('router.replace(to)')
    expect(CODE).toContain('replace: replaceHome')
    expect(CODE).toContain('window.location.href = CAMINO_FALLBACK_PATH')
    expect(CODE).toContain('CAMINO_HOME_ROUTE')
  })

  it('el cierre completa el capítulo con el cuerpo de caminoCompleteBody (objetivo y dolor)', () => {
    expect(CODE).toContain("session.enterScreen('cierre', caminoCompleteBody(")
    expect(CODE).toContain("entered.kind === 'cierre'")
  })

  it('vacía la cola de eventos al salir', () => {
    expect(CODE).toMatch(/onBeforeUnmount\(\(\) => \{[^}]*flushCaminoEvents\(\)/)
  })

  it('«Saltear» y los avances registran por pantalla (shown, skip, answer)', () => {
    expect(CODE).toContain('session.shown(')
    expect(CODE).toContain('session.skip(')
    expect(CODE).toContain('session?.answer(')
  })
})

describe('CaminoPlayerPage: lo que NO hace', () => {
  it('no llama a la API ni a axios (todo va por el store y la cola de eventos)', () => {
    expect(PAGE).not.toContain('api.')
    expect(PAGE).not.toContain("from 'src/boot/axios'")
    expect(PAGE).not.toMatch(/axios|fetch\(|XMLHttpRequest/)
  })

  it('no usa console, any ni almacenamiento propio (la marca local es de splash-mark.ts)', () => {
    for (const banned of ['console.', ': any', 'as any', 'localStorage', 'sessionStorage']) {
      expect(PAGE, banned).not.toContain(banned)
    }
  })

  it('no mide el layout desde JS (cuelga iOS en bucle)', () => {
    for (const banned of [
      'getBoundingClientRect',
      'offsetWidth',
      'offsetHeight',
      'ResizeObserver',
      'requestAnimationFrame',
    ]) {
      expect(PAGE, banned).not.toContain(banned)
    }
  })

  it('no escribe textos del alumno (vienen de camino-content.ts)', () => {
    for (const literal of ['Saltear', 'Seguir', 'Listo', 'Tocá para', 'Entrar a la app']) {
      expect(PAGE, literal).not.toContain(literal)
    }
  })

  it('el modo dev no cambia: la sesión solo existe en las rutas del alumno', () => {
    expect(CODE).toContain("route.name === 'camino-splash' || route.name === 'camino-ping-pong'")
    expect(CODE).toContain('const liveMount = live ? mountLive() : null')
    expect(CODE).toContain("if (live || route.name !== 'camino-dev') return")
  })
})

// Fase 228, plan 30: la moneda del cierre. El monto sale de lo que acreditó el servidor (`onAwarded`), nunca de un
// texto del contenido, y no frena nada.
describe('la moneda del cierre (plan 30)', () => {
  const VIEW = read('components', 'CaminoScreenView.vue')

  it('la página le pasa a la vista el monto real y se lo da el controlador con onAwarded', () => {
    expect(CODE).toContain('onAwarded')
    expect(CODE).toMatch(/liveAwarded\.value = awarded/)
    expect(CODE).toMatch(/:awarded="coinAwarded"/)
    expect(CODE).toMatch(
      /const coinAwarded = computed\(\(\) => \(live \? liveAwarded\.value : devAwarded\.value\)\)/,
    )
  })

  it('la moneda arranca sin monto: sin respuesta no se dibuja ninguna cifra', () => {
    expect(CODE).toMatch(/const liveAwarded = ref<number \| null>\(null\)/)
  })

  it('la vista dibuja la cifra solo si hay monto y deja el lugar reservado si no', () => {
    expect(VIEW).toContain('caminoCloseCoin')
    expect(VIEW).toMatch(/v-if="closeCoin !== null"/)
    expect(VIEW).toMatch(/'coin--hidden': closeCoin\.amount === null/)
    expect(VIEW).toMatch(/<div v-if="closeCoin\.amount !== null">/)
    expect(VIEW).toMatch(/\.coin--hidden \{\s*(\/\/[^\n]*\n\s*)?opacity: 0;/)
    // Nada de `closing.coin.amount`: el contenido ya no trae monto.
    expect(VIEW).not.toContain('closing.coin')
  })

  it('el monto de la moneda nunca sale de un número escrito en la vista ni en la página', () => {
    expect(VIEW).not.toMatch(/['"`]\+\d/)
    expect(CODE).not.toMatch(/['"`]\+\d/)
  })
})
