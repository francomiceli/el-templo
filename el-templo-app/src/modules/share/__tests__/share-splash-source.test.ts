import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 14 (T-223-59 a T-223-63): el splash no se puede montar en un test (no hay
// @vue/test-utils y no se instala), así que se lee como texto. Lo que fija: se manda `presented` al
// mostrar, la imagen sale del generador único, la URL de objeto se suelta, nada mide el layout, el
// splash solo baja SU pop-up (nunca `reset()`) y los textos del servidor no se tratan como marcado.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../components/SharePieceSplash.vue')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

/** Cuerpo de una función del script, desde su cabecera hasta la siguiente marca. */
function between(from: string, to: string): string {
  const start = SCRIPT.indexOf(from)
  expect(start).toBeGreaterThanOrEqual(0)
  return SCRIPT.slice(start, SCRIPT.indexOf(to, start))
}

describe('SharePieceSplash.vue (fuente)', () => {
  it('manda "presented" al mostrar (con reintento), una sola vez y sin esperarlo', () => {
    expect(SCRIPT.match(/void sendPresented\(/g) ?? []).toHaveLength(1)
    // En `prepare`, después de abrir el diálogo; no al pedir el contexto ni al cerrar.
    const prepare = between('async function prepare', 'watch(')
    expect(prepare.indexOf('show.value = true')).toBeGreaterThan(0)
    expect(prepare.indexOf('markPresented(key)')).toBeGreaterThan(
      prepare.indexOf('show.value = true'),
    )
    expect(prepare.indexOf('markPresented(key)')).toBeLessThan(prepare.indexOf('catch'))
    const dismiss = between('function onDismiss', 'function onHide')
    expect(dismiss).not.toContain('markPresented')
    expect(dismiss).not.toContain('sendPresented')
  })

  it('arma la imagen con el contexto del servidor y el generador único', () => {
    expect(SCRIPT).toContain('fetchShareContext(')
    expect(SCRIPT).toContain('composePieceCard(')
    expect(SCRIPT).toContain('buildPieceSpec(')
    expect(SCRIPT).toContain('context.eligible')
  })

  it('el aviso compone sin foto y sin el generador de la 223 ni el género (225.1)', () => {
    expect(SCRIPT).toContain('photo: null')
    expect(SOURCE).not.toContain("compose-piece'")
    expect(SOURCE).not.toMatch(/gender/i)
  })

  it('el aviso lee el último fondo que eligió el alumno y compone con ese (UAT 3)', () => {
    expect(SOURCE).toContain(
      "import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'",
    )
    expect(SCRIPT).toContain('const reliefStorage = useShareReliefStorage()')
    const build = between('async function buildImage', 'async function loadYearCardCount')
    // Lo lee junto con el contexto, y lo que lee es lo que le pasa al compositor.
    expect(build).toMatch(/Promise\.all\(\[fetchShareContext\(key\), reliefStorage\.load\(\)\]\)/)
    expect(build).toMatch(/\{ photo: null, relief \}/)
    expect(SCRIPT).not.toContain('DEFAULT_PIECE_RELIEF')
    // La única forma de pasar `relief` al compositor es la leída: ningún fondo escrito a mano.
    expect(SCRIPT).not.toMatch(/relief:\s*['"`]/)
  })

  it('el aviso solo LEE la preferencia: nunca la guarda ni toca otra clave', () => {
    expect(SCRIPT.match(/reliefStorage\./g)).toHaveLength(1)
    expect(SCRIPT).toContain('reliefStorage.load()')
    expect(SCRIPT).not.toMatch(/\.save\(|\bsave\b/)
    expect(SOURCE).not.toContain('shareRelief')
    expect(SOURCE).not.toMatch(/localStorage|Preferences/)
  })

  it('si no se puede preparar no se muestra: registra el error, marca presentada y baja el pop-up', () => {
    const omit = between('function omit', 'async function buildImage')
    expect(omit).toContain('log.error(')
    expect(omit).toContain('markPresented(key)')
    expect(omit).toContain('avisosStore.clearPrompt()')
    expect(SCRIPT).toContain('withTimeout(')
  })

  it('"Compartir" abre la pantalla Compartir con esa pieza', () => {
    const share = between('function onShare', 'function onDismiss')
    expect(share).toContain('pieceStore.open(')
    expect(share).toContain("name: 'compartir'")
    expect(share).toContain('compact: false')
  })

  it('libera la URL de objeto al cerrar y al desmontar', () => {
    expect(SCRIPT).toContain('URL.revokeObjectURL')
    expect(SCRIPT).toContain('URL.createObjectURL')
    expect(TEMPLATE).toContain('@hide="onHide"')
    expect(between('function onHide', 'onBeforeUnmount')).toContain('releaseImage()')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*releaseImage\(\)[\s\S]*\}\)/)
  })

  it('atiende cada pieza una sola vez y descarta lo que llega tarde', () => {
    expect(SCRIPT).toContain('handledId === id')
    expect(SCRIPT).toContain('myTurn !== turn')
    expect(SCRIPT).toContain('disposed')
  })

  it('solo baja su propio pop-up: clearPrompt, nunca reset de avisos, y no reporta eventos de avisos', () => {
    expect(SCRIPT).toContain('clearPrompt(')
    expect(SCRIPT).not.toContain('avisosStore.reset(')
    expect(SCRIPT).not.toContain('reportEvent')
    expect(SCRIPT).not.toContain('reportDismissed')
    expect(SCRIPT).not.toContain('reportClicked')
    // Al desmontar no toca otro pop-up que no sea el suyo.
    expect(SCRIPT).toContain('if (avisosStore.isSharePiece) avisosStore.clearPrompt()')
  })

  it('al cerrar con "Ahora no" el pop-up sigue marcado en el store (no se encadena el de dirección)', () => {
    expect(between('function onDismiss', 'function onHide')).not.toContain('clearPrompt')
    expect(between('function onHide', 'onBeforeUnmount')).not.toContain('clearPrompt')
  })

  it('no mide el layout con JavaScript', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
  })

  it('los textos del servidor van como texto, nunca como marcado', () => {
    expect(TEMPLATE).not.toContain('v-html')
    expect(TEMPLATE).toContain('{{ titleText }}')
    expect(TEMPLATE).toContain('{{ subtitleText }}')
  })

  it('los botones y el indicador de Aura usan los textos y el componente de la fase', () => {
    expect(TEMPLATE).toContain('SHARE_COPY.splashCta')
    expect(TEMPLATE).toContain('SHARE_COPY.splashDismiss')
    expect(TEMPLATE).toContain('<AuraPickup')
    expect(TEMPLATE).toContain('v-if="auraOffer > 0"')
  })

  it('es un diálogo a pantalla completa y respeta las áreas seguras', () => {
    expect(TEMPLATE).toContain('maximized')
    expect(SOURCE).toContain('env(safe-area-inset-top')
    expect(SOURCE).toContain('env(safe-area-inset-bottom')
  })

  it('no usa palabras prohibidas ni console', () => {
    expect(SOURCE).not.toMatch(/wrapped|ranking|promo/i)
    expect(TEMPLATE).not.toMatch(/\bclase/i)
    expect(SOURCE).not.toMatch(/console\./)
  })

  // Fase 225, plan 10 (D-25, D-27): el aviso del resumen del año.
  describe('rama year (225)', () => {
    const prepare = between('async function prepare', 'watch(')
    const yearBranch = prepare.slice(
      prepare.indexOf("if (piece.kind === 'year')"),
      prepare.indexOf('} else {'),
    )
    const elseBranch = prepare.slice(
      prepare.indexOf('} else {'),
      prepare.indexOf('show.value = true'),
    )

    it('ramifica por kind === year en prepare, antes de armar cualquier imagen', () => {
      expect(prepare).toContain("piece.kind === 'year'")
      expect(prepare.indexOf("piece.kind === 'year'")).toBeLessThan(prepare.indexOf('buildImage('))
    })

    it('en la rama year no compone imagen ni pide el contexto de compartir', () => {
      expect(yearBranch.length).toBeGreaterThan(0)
      expect(yearBranch).toContain('loadYearCardCount()')
      expect(yearBranch).not.toContain('buildImage')
      expect(yearBranch).not.toContain('composePiece')
      expect(yearBranch).not.toContain('createObjectURL')
      // La imagen sigue saliendo del generador único para las demás piezas.
      expect(elseBranch).toContain('buildImage(piece)')
      expect(elseBranch).toContain('URL.createObjectURL')
    })

    it('el contenido mínimo del servidor no se dibuja: solo se cuentan las tarjetas del resumen', () => {
      const load = between('async function loadYearCardCount', 'async function prepare')
      expect(load).toContain('fetchYearSummary()')
      expect(load).toContain('yearCardSpecs(')
      expect(load).toContain("summary.entry !== 'presentation'")
      expect(load).not.toContain('composePiece')
      expect(load).not.toContain('piece.content')
    })

    it('si el resumen no se puede preparar, la pieza se omite como cualquier otra', () => {
      expect(prepare).toContain('omit(key, err)')
      // Mismo tope de espera para las dos ramas.
      expect(prepare.match(/withTimeout\(/g) ?? []).toHaveLength(2)
    })

    it('muestra la presentación de la 225 con el componente compartido y textos de YEAR_SCREEN_COPY', () => {
      expect(TEMPLATE).toContain('<YearIntroScreen')
      expect(TEMPLATE).toContain('variant="presentation"')
      expect(TEMPLATE).toContain('v-if="isYear"')
      expect(SOURCE).toContain("from 'src/modules/share/components/YearIntroScreen.vue'")
      // Los textos de la presentación no se escriben acá: los pone YearIntroScreen desde el copy.
      expect(TEMPLATE + SCRIPT).not.toContain('Ver mi 2026')
      expect(TEMPLATE + SCRIPT).not.toContain('TU 2026 EN EL TEMPLO')
      const intro = read('../components/YearIntroScreen.vue')
      expect(intro).toContain('YEAR_SCREEN_COPY')
    })

    it('«Ver mi 2026» cierra el aviso y lleva a /mi-2026 con paso=1', () => {
      expect(TEMPLATE).toContain('@primary="onOpenYear"')
      const open = between('function onOpenYear', 'function onDismiss')
      expect(open).toContain('show.value = false')
      expect(open).toContain("name: 'mi-2026'")
      expect(open).toContain("paso: '1'")
      expect(open).not.toContain('pieceStore.open')
      expect(open).not.toContain('markPresented')
    })

    it('la «×» descarta igual que «Ahora no» y la presentada se manda una sola vez', () => {
      expect(TEMPLATE).toContain('data-testid="splash-year-dismiss"')
      expect(TEMPLATE).toMatch(/data-testid="splash-year-dismiss"[^>]*@click="onDismiss"/)
      expect(TEMPLATE).toContain('SHARE_COPY.close')
      expect(SCRIPT.match(/void sendPresented\(/g) ?? []).toHaveLength(1)
    })

    it('respeta las áreas seguras sin sumarlas dos veces', () => {
      // El componente compartido ya las suma: el contenedor del aviso de año no.
      expect(SOURCE).toMatch(/&--year \{[^}]*padding: 0;/)
    })
  })
})
