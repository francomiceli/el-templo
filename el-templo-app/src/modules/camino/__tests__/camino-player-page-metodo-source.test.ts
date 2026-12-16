import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Fase 228, plan 27. El vitest de la app corre en `node` y no monta componentes: se lee la página del reproductor
// como texto y se fija lo que no puede cambiar sin que alguien lo note. Leer en El método NO completa, NO saltea
// ni registra nada (P-14, T-228-27-02), no queda tapando la barra de abajo (A10) y siempre tiene salida.

const here = dirname(fileURLToPath(import.meta.url))
const camino = join(here, '..')
const PAGE = readFileSync(join(camino, 'pages', 'CaminoPlayerPage.vue'), 'utf8')
const VIEW = readFileSync(join(camino, 'components', 'CaminoScreenView.vue'), 'utf8')
const APERTURA = readFileSync(join(camino, 'components', 'CaminoApertura.vue'), 'utf8')

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}
const CODE = stripComments(PAGE)
const SCRIPT = CODE.slice(CODE.indexOf('<script'), CODE.indexOf('</script>'))
const TEMPLATE = CODE.slice(0, CODE.indexOf('<script'))
const STYLE = CODE.slice(CODE.indexOf('<style'))

/** Cuerpo de una función de nivel de módulo: desde su cabecera hasta la siguiente `\nfunction` o `\nconst`. */
function bodyOf(name: string): string {
  const at = SCRIPT.indexOf(`function ${name}(`)
  expect(at, name).toBeGreaterThanOrEqual(0)
  const rest = SCRIPT.slice(at + 10)
  const end = rest.search(/\n(function|const|watch|onErrorCaptured|onBeforeUnmount|if) /)
  return end === -1 ? rest : rest.slice(0, end)
}

describe('modo metodo: la ruta y el modo', () => {
  it("'metodo-capitulo' se mapea al modo 'metodo'", () => {
    expect(SCRIPT).toContain("const isMetodo = route.name === 'metodo-capitulo'")
    expect(SCRIPT).toMatch(/: isMetodo\s*\? 'metodo'\s*: 'dev'/)
  })

  it('el capítulo sale de metodoChapterStep (solo 1 a 7) y nunca de un Number() de la URL', () => {
    expect(SCRIPT).toContain('metodoChapterStep(')
  })

  it('dentro del layout se dibuja con la página de Quasar y el resto con un div', () => {
    expect(SCRIPT).toContain("import { QPage } from 'quasar'")
    expect(SCRIPT).toContain("const rootTag = isMetodo ? QPage : 'div'")
    expect(TEMPLATE).toContain('<component :is="rootTag"')
  })
})

describe('modo metodo: no escribe ni registra (P-14, T-228-27-02)', () => {
  it('la sesión (la única que llama al store y a la cola de eventos) solo existe en las rutas del alumno', () => {
    expect(SCRIPT).toContain('const liveMount = live ? mountLive() : null')
    expect(SCRIPT).toContain(
      "const live = route.name === 'camino-splash' || route.name === 'camino-ping-pong'",
    )
    expect(SCRIPT).not.toContain("route.name === 'metodo-capitulo' ||")
    expect(SCRIPT).not.toContain("|| route.name === 'metodo-capitulo'")
  })

  it('el store de Tu camino y la cola de eventos solo se usan dentro de mountLive', () => {
    const mount = bodyOf('mountLive')
    expect(SCRIPT.match(/useCaminoStore\(/g) ?? []).toHaveLength(1)
    expect(mount).toContain('useCaminoStore()')
    const use = SCRIPT.replace(mount, '')
    // `trackCaminoEvent` queda solo en el import y en `track: trackCaminoEvent` de la sesión.
    expect(use.match(/trackCaminoEvent/g) ?? []).toHaveLength(1)
    expect(mount).toContain('track: trackCaminoEvent')
  })

  it('ninguna escritura sale de la página: completar, saltear y marcar viven en la sesión', () => {
    for (const call of [
      'completeStep(',
      'skipStep(',
      'markSplashShown(',
      'writeLocalSplashMark(',
    ]) {
      const outside = SCRIPT.replace(bodyOf('mountLive'), '')
      expect(outside, call).not.toContain(call)
    }
    expect(SCRIPT).not.toContain('caminoApi')
    expect(SCRIPT).not.toContain('/members/camino')
  })

  it('cada llamada a la sesión es opcional o está en un camino que solo existe con sesión', () => {
    for (const method of ['shown', 'finish', 'skip', 'enterScreen', 'fail']) {
      const calls = [...SCRIPT.matchAll(new RegExp(`session\\??\\.${method}\\(`, 'g'))]
      expect(calls.length, method).toBeGreaterThan(0)
    }
    // El `finish`, el `skip` y el `fail` de la página preguntan primero si hay sesión.
    expect(bodyOf('finish')).toContain('if (session !== null)')
    expect(bodyOf('onSkip')).toContain('if (session !== null)')
    expect(bodyOf('run')).toContain('if (session === null)')
    expect(SCRIPT).toContain('session?.answer(')
  })

  it('el método no escribe la marca local del splash', () => {
    expect(SCRIPT.match(/writeLocalSplashMark/g) ?? []).toHaveLength(2) // import y la sesión
    expect(bodyOf('loadMetodo')).not.toContain('Mark')
  })
})

describe('modo metodo: siempre hay salida (T-228-27-01, T-228-27-03)', () => {
  it('un capítulo fuera de 1 a 7 o sin pantallas vuelve a la portada de El método', () => {
    const body = bodyOf('loadMetodo')
    expect(body).toContain('chapter.value === null || screens.value.length === 0')
    expect(body).toContain('goMetodoHome()')
  })

  it("la portada es 'guia-inicio' y el último recurso es una navegación completa a su path", () => {
    const body = bodyOf('goMetodoHome')
    expect(body).toContain("router.replace({ name: 'guia-inicio' })")
    expect(body).toContain('window.location.href = METODO_BACK_PATH_PREFIX')
  })

  it('el fin del capítulo y el botón Volver salen por leaveMetodo', () => {
    expect(bodyOf('finish')).toMatch(/if \(isMetodo\) \{\s*leaveMetodo\(\)/)
    expect(TEMPLATE).toContain('@click="leaveMetodo"')
    expect(TEMPLATE).toContain('v-if="isMetodo && chapter !== null"')
    expect(TEMPLATE).toContain('METODO_COPY.volver')
  })

  it('una excepción en un manejador o al dibujar saca del capítulo, con log y sin evento', () => {
    expect(bodyOf('run')).toContain('if (isMetodo) leaveMetodo()')
    expect(SCRIPT).toContain('if (isMetodo) goMetodoHome()')
    expect(SCRIPT).toContain('onErrorCaptured(')
  })

  it('leaveMetodo vuelve un paso solo si se vino de la portada; si no, replace', () => {
    const body = bodyOf('leaveMetodo')
    expect(body).toContain('metodoExitMode(router.options.history.state.back)')
    expect(body).toContain('router.back()')
    expect(body).toContain('goMetodoHome()')
  })

  it('el cambio de capítulo por la ruta reinicia el estado', () => {
    expect(SCRIPT).toContain('watch(() => route.fullPath, loadMetodo, { immediate: true })')
    expect(bodyOf('loadMetodo')).toContain('state.value = startCaminoPlayer()')
  })
})

describe('modo metodo: dentro del layout, sin tapar la barra de abajo (A10)', () => {
  it('la clase camino-player--metodo se aplica solo en modo metodo', () => {
    expect(TEMPLATE).toContain("'camino-player--metodo': isMetodo")
    expect(PAGE.match(/camino-player--metodo/g) ?? []).toHaveLength(2)
  })

  it('la regla del <style> deja de ser fixed: position relative, sin inset y sin zona segura propia', () => {
    const at = STYLE.indexOf('.camino-player--metodo')
    expect(at).toBeGreaterThanOrEqual(0)
    const rule = STYLE.slice(at, STYLE.indexOf('}', at))
    expect(rule).toContain('position: relative')
    expect(rule).toContain('inset: auto')
    expect(rule).toContain('--camino-safe-top: 0px')
    expect(rule).toContain('--camino-safe-bottom: 0px')
  })

  it('los otros modos siguen a pantalla completa', () => {
    const root = STYLE.slice(STYLE.indexOf('.camino-player {'), STYLE.indexOf('}'))
    expect(root).toContain('position: fixed')
    expect(root).toContain('inset: 0')
  })

  it('las pantallas leen la zona segura de una variable con el mismo valor de siempre como respaldo', () => {
    for (const source of [VIEW, APERTURA]) {
      expect(source).toContain('var(--camino-safe-top, env(safe-area-inset-top, 0px))')
      expect(source).toContain('var(--camino-safe-bottom, env(safe-area-inset-bottom, 0px))')
      // Ninguna medida usa `env(safe-area…)` sin pasar por la variable.
      const bare = source.match(/(?<!var\(--camino-safe-(?:top|bottom), )env\(safe-area-inset/g)
      expect(bare ?? []).toHaveLength(0)
    }
  })

  it('el botón Volver está encima de las pantallas y no mide el layout', () => {
    const at = STYLE.indexOf('.camino-player__back')
    const rule = STYLE.slice(at, STYLE.indexOf('}', at))
    expect(rule).toContain('z-index: 10')
    expect(rule).toContain('min-height: 44px')
    for (const banned of [
      'getBoundingClientRect',
      'ResizeObserver',
      'offsetHeight',
      'innerHeight',
    ]) {
      expect(PAGE, banned).not.toContain(banned)
    }
  })
})
