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
  it('manda "presented" al mostrar (con reintento), un llamado en todo el archivo y sin esperarlo', () => {
    expect(SCRIPT.match(/void sendPresented\(/g) ?? []).toHaveLength(1)
    // Un aviso suelto (el año): después de abrir el diálogo; no al pedir el contexto ni al cerrar.
    const year = between('async function prepareYear', 'async function prepareBatch')
    expect(year.indexOf('show.value = true')).toBeGreaterThan(0)
    expect(year.indexOf('markPresented(key)')).toBeGreaterThan(year.indexOf('show.value = true'))
    expect(year.indexOf('markPresented(key)')).toBeLessThan(year.indexOf('catch'))
    // La tanda (227): un `presented` por cada aviso mostrado, DESPUÉS de abrir el diálogo.
    const batch = between('async function prepareBatch', 'watch(')
    expect(batch.indexOf('show.value = true')).toBeGreaterThan(0)
    expect(batch.indexOf('markPresented(keyOf(piece))')).toBeGreaterThan(
      batch.indexOf('show.value = true'),
    )
    expect(batch).toMatch(/for \(const piece of readyPieces\) markPresented\(keyOf\(piece\)\)/)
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
    // 227: se lee UNA vez por tanda (en `prepareBatch`) y lo que lee es lo que le pasa al compositor.
    const batch = between('async function prepareBatch', 'watch(')
    expect(batch).toContain('const relief = await reliefStorage.load()')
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

  it('si un aviso no se puede preparar se omite: registra el error y lo marca presentado, sin bajar la cola (227, D-07)', () => {
    const omit = between('function omit', 'async function buildImage')
    expect(omit).toContain('log.error(')
    expect(omit).toContain('markPresented(key)')
    // Bajar la cola por un aviso fallido haría desaparecer los demás de la tanda.
    expect(omit).not.toContain('clearPrompt')
    expect(SCRIPT).toContain('withTimeout(')
  })

  it('prepara TODOS los avisos antes de mostrar, cada uno con su tope, y omite los que fallan (227, D-05)', () => {
    const batch = between('async function prepareBatch', 'watch(')
    expect(SCRIPT).toContain('const PREPARE_TIMEOUT_MS = 8000')
    expect(batch).toContain('Promise.allSettled(')
    expect(batch).toMatch(
      /withTimeout\(prepareItem\(piece, relief, achievementsLoaded\), PREPARE_TIMEOUT_MS\)/,
    )
    expect(batch.indexOf('Promise.allSettled(')).toBeLessThan(batch.indexOf('show.value = true'))
    expect(batch).toMatch(
      /outcome\.status === 'rejected'[\s\S]*omit\(keyOf\(piece\), outcome\.reason\)/,
    )
  })

  it('la cola se baja SOLO si no queda ningún aviso para mostrar (227, D-05)', () => {
    const batch = between('async function prepareBatch', 'watch(')
    expect(batch.match(/clearPrompt\(\)/g) ?? []).toHaveLength(1)
    const guard = batch.slice(
      batch.indexOf('if (ready.length === 0)'),
      batch.indexOf('items.value = ready'),
    )
    expect(guard).toContain('avisosStore.clearPrompt()')
    expect(guard).toContain('return')
  })

  it('observa la tanda del store, deja el año solo y manda lo demás a prepareBatch', () => {
    expect(SCRIPT).toContain('() => avisosStore.sharePieces')
    expect(SCRIPT).toContain("pieces.length === 1 && first.kind === 'year'")
    expect(SCRIPT).toContain('void prepareBatch(pieces)')
    expect(SCRIPT).not.toContain('avisosStore.sharePiece,')
  })

  it('los textos de semana y mes salen solo de periodNoticeCopy, nunca del servidor', () => {
    expect(SCRIPT).toContain('periodNoticeCopy(')
    expect(SCRIPT).toContain('periodWindowOfRef(')
    expect(SCRIPT).not.toMatch(/piece\.title|piece\.subtitle/)
  })

  it('las hazañas se cargan una sola vez por tanda y las imágenes se crean después de preparar', () => {
    expect(SCRIPT.match(/achievementsStore\.load\(\)/g) ?? []).toHaveLength(1)
    const prep = between('async function prepareItem', 'async function prepareYear')
    expect(prep).not.toContain('createObjectURL')
    expect(SCRIPT.match(/URL\.createObjectURL/g) ?? []).toHaveLength(1)
  })

  it('"Compartir" abre la pantalla Compartir con esa pieza', () => {
    const share = between('function onBatchShare', 'function onOpenYear')
    expect(share).toContain('pieceStore.open(')
    expect(share).toContain("name: 'compartir'")
    expect(share).toContain('compact: false')
  })

  // Fase 227, plan 14b (D-07, D-08): ir a compartir desde la tanda y volver.
  describe('ida y vuelta de compartir (227, D-08)', () => {
    const back = SCRIPT.slice(SCRIPT.indexOf('() => route.name'))

    it('«Compartir» recuerda el aviso ANTES de navegar y abre la pieza', () => {
      const share = between('function onBatchShare', 'function onOpenYear')
      expect(share).toContain('awaiting = { index: position, key }')
      expect(share).toContain('pieceStore.open(')
      expect(share.indexOf('awaiting = {')).toBeLessThan(share.indexOf('pieceStore.open('))
      expect(share.indexOf('awaiting = {')).toBeLessThan(
        share.indexOf("router.push({ name: 'compartir' })"),
      )
      expect(share.indexOf('awaiting = {')).toBeLessThan(share.lastIndexOf('show.value = false'))
      // Sin soltar imágenes: el cierre del diálogo no las libera mientras hay `awaiting`.
      expect(share).not.toContain('releaseImages')
    })

    it('si la pantalla de compartir no se abre, la tanda vuelve a mostrarse', () => {
      const share = between('function onBatchShare', 'function onOpenYear')
      expect(share).toMatch(/\.then\(\(failure\) =>/)
      expect(share).toMatch(/awaiting = null\s*show\.value = true/)
    })

    it('un watch de la ruta decide la vuelta con returnStep y wasShared', () => {
      expect(back).toContain("before !== 'compartir'")
      expect(back).toContain("now === 'compartir'")
      expect(back).toContain('returnStep(')
      expect(back).toContain('pieceStore.wasShared(pending.key)')
      expect(back).toContain('items.value.length')
    })

    it('al reabrir marca los compartidos, queda en el índice de returnStep y sin pista ni animación', () => {
      expect(back).toContain('shared: pieceStore.wasShared(item.key)')
      expect(back).toContain('if (!step.reopen)')
      // `step.index` se lee solo cuando la tanda reabre.
      expect(back.indexOf('step.index')).toBeGreaterThan(back.indexOf('if (!step.reopen)'))
      expect(back).toContain('index.value = step.index')
      expect(back).toContain('hint.value = false')
      expect(back).toContain('animate.value = false')
      expect(back).toContain('show.value = true')
      expect(back).toContain('awaiting = null')
    })

    it('la vuelta no manda `presented` ni baja la cola', () => {
      expect(back).not.toMatch(
        /sendPresented|markPresented|clearPrompt|prepareBatch|createObjectURL/,
      )
    })

    it('onHide no suelta nada si hay un aviso esperando', () => {
      const hide = between('function onHide', 'onBeforeUnmount')
      expect(hide).toContain('awaiting !== null')
      expect(hide.indexOf('awaiting !== null')).toBeLessThan(hide.indexOf('releaseImages()'))
    })

    it('el desmontaje olvida el aviso esperando y suelta todo', () => {
      const unmount = SCRIPT.slice(
        SCRIPT.indexOf('onBeforeUnmount(() =>'),
        SCRIPT.indexOf('() => route.name'),
      )
      expect(unmount).toContain('awaiting = null')
      expect(unmount).toContain('releaseImages()')
    })
  })

  it('libera la URL de objeto al cerrar y al desmontar', () => {
    expect(SCRIPT).toContain('URL.revokeObjectURL')
    expect(SCRIPT).toContain('URL.createObjectURL')
    expect(TEMPLATE).toContain('@hide="onHide"')
    expect(between('function onHide', 'onBeforeUnmount')).toContain('releaseImages()')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*releaseImages\(\)[\s\S]*\}\)/)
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

  it('los textos van como texto, nunca como marcado, y la tanda monta el carrusel (227)', () => {
    expect(TEMPLATE).not.toContain('v-html')
    expect(TEMPLATE).toContain('<ShareSplashBatch')
    expect(TEMPLATE).toContain('v-else-if="items.length > 0"')
    expect(TEMPLATE).toContain('v-model:index="index"')
    expect(TEMPLATE).toContain('@share="onBatchShare"')
    expect(TEMPLATE).toContain('@dismiss="onDismiss"')
    expect(SOURCE).toContain("from 'src/modules/share/components/ShareSplashBatch.vue'")
  })

  it('los botones «Compartir» y «Ahora no» y la ficha de Aura ya no se dibujan acá: son del pie común', () => {
    expect(TEMPLATE).not.toContain('SHARE_COPY.splashCta')
    expect(TEMPLATE).not.toContain('<AuraPickup')
    expect(read('../components/SplashFooter.vue')).toContain('SHARE_COPY.splashCta')
    expect(read('../components/SplashFooter.vue')).toContain('SHARE_COPY.splashDismiss')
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
    // 227: el año va por su propia función (`prepareYear`) y nunca entra en la tanda.
    const prepare = between('async function prepareYear', 'async function prepareBatch')
    const watcher = between('watch(', 'function onBatchShare')

    it('el año se atiende en prepareYear, solo y antes de la tanda, sin armar ninguna imagen', () => {
      expect(watcher).toContain("pieces.length === 1 && first.kind === 'year'")
      expect(watcher.indexOf("first.kind === 'year'")).toBeLessThan(
        watcher.indexOf('prepareBatch(pieces)'),
      )
      expect(prepare).not.toContain('buildImage')
    })

    it('en la rama year no compone imagen ni pide el contexto de compartir', () => {
      expect(prepare).toContain('loadYearCardCount()')
      expect(prepare).not.toContain('buildImage')
      expect(prepare).not.toContain('composePiece')
      expect(prepare).not.toContain('createObjectURL')
      // La imagen sigue saliendo del generador único para las demás piezas.
      const batch = between('async function prepareBatch', 'watch(')
      expect(batch).toContain('URL.createObjectURL')
      expect(between('async function prepareItem', 'async function prepareYear')).toContain(
        'buildImage(piece, relief)',
      )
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
      // Como es el único aviso, la cola se baja (no queda nada para mostrar).
      expect(prepare).toContain('avisosStore.clearPrompt()')
      // Mismo tope de espera que la tanda.
      expect(prepare).toContain('withTimeout(loadYearCardCount(), PREPARE_TIMEOUT_MS)')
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
