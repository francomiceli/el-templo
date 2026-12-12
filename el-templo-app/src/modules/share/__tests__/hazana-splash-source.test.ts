import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 226, plan 15 (D-18, D-21; T-226-14, T-226-22, T-226-31): el aviso de la hazaña nueva no se
// puede montar en un test (no hay @vue/test-utils), así que se lee como texto. Lo que fija:
// `HazanaSplash` es presentacional (una hazaña por props, eventos hacia afuera, sin stores ni router),
// los textos van interpolados, y `SharePieceSplash` lo cablea con los datos del store de hazañas.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

function templateOf(source: string): string {
  return source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
}

function scriptOf(source: string): string {
  return stripScriptComments(source.slice(source.indexOf('<script'), source.indexOf('</script>')))
}

const HAZANA = read('../components/HazanaSplash.vue')
const HAZANA_TEMPLATE = templateOf(HAZANA)
const HAZANA_SCRIPT = scriptOf(HAZANA)

const SPLASH = read('../components/SharePieceSplash.vue')
const SPLASH_TEMPLATE = templateOf(SPLASH)
const SPLASH_SCRIPT = scriptOf(SPLASH)

function between(script: string, from: string, to: string): string {
  const start = script.indexOf(from)
  expect(start).toBeGreaterThanOrEqual(0)
  return script.slice(start, script.indexOf(to, start))
}

describe('HazanaSplash.vue (fuente)', () => {
  it('recibe UNA hazaña por props y responde con eventos: share y dismiss', () => {
    expect(HAZANA_SCRIPT).toContain(
      'defineProps<{ notice: AchievementNotice; bare?: boolean; shared?: boolean }>()',
    )
    expect(HAZANA_SCRIPT).toMatch(/defineEmits<\{\s*share: \[\]; dismiss: \[\]\s*\}>\(\)/)
    expect(HAZANA_TEMPLATE).toContain("emit('share')")
    expect(HAZANA_TEMPLATE.match(/emit\('dismiss'\)/g) ?? []).toHaveLength(2)
  })

  it('no lee estado global ni navega: sin stores, sin router, sin red (T-226-31)', () => {
    expect(HAZANA).not.toMatch(/useAchievementsStore|useAvisosStore|useSharePieceStore/)
    expect(HAZANA).not.toMatch(/from 'pinia'|stores\//)
    expect(HAZANA).not.toMatch(/useRouter|useRoute|vue-router|router\.push/)
    expect(HAZANA).not.toMatch(/fetch|axios|api\//i)
  })

  it('muestra la moneda con AchievementCoin a 170 px, tono oscuro, con la contramarca del aviso', () => {
    expect(HAZANA_TEMPLATE).toContain('<AchievementCoin')
    expect(HAZANA_TEMPLATE).toContain(':medal-key="notice.medalKey"')
    expect(HAZANA_TEMPLATE).toContain(':metal="notice.metal"')
    expect(HAZANA_TEMPLATE).toContain(':face="notice.face"')
    expect(HAZANA_TEMPLATE).toContain('tone="dark"')
    expect(HAZANA_SCRIPT).toContain('COIN_SIZE = 170')
  })

  it('todos los textos salen del aviso y van interpolados, nunca como marcado (T-226-22)', () => {
    expect(HAZANA_TEMPLATE).not.toContain('v-html')
    for (const field of ['kicker', 'title', 'name', 'body', 'note']) {
      expect(HAZANA_TEMPLATE).toContain(`{{ notice.${field} }}`)
    }
    expect(HAZANA_TEMPLATE).toContain('<h2 class="hz-splash__title">')
  })

  it('la aclaración solo si hay (v-if) y el pie común recibe el monto de Aura (227-12)', () => {
    expect(HAZANA_TEMPLATE).toMatch(/v-if="notice\.note"/)
    expect(HAZANA_TEMPLATE).toContain('<SplashFooter')
    expect(HAZANA_TEMPLATE).toContain(':aura="notice.aura"')
    expect(HAZANA_TEMPLATE).toContain(':shared="shared === true"')
  })

  it('la «×» tiene su etiqueta de cerrar y «Compartir» sale del pie común (227-12)', () => {
    expect(HAZANA_TEMPLATE).toContain(':aria-label="SHARE_COPY.close"')
    expect(HAZANA_TEMPLATE).not.toContain('{{ SHARE_COPY.splashCta }}')
    expect(HAZANA_TEMPLATE).toContain('<SplashFooter')
  })

  it('respeta las áreas seguras, no mide el layout y no usa console', () => {
    expect(HAZANA).toContain('env(safe-area-inset-top')
    // 227-12: el borde de abajo lo cuida el pie común.
    expect(read('../components/SplashFooter.vue')).toContain('env(safe-area-inset-bottom')
    expect(HAZANA).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
    expect(HAZANA).not.toMatch(/console\./)
  })

  it('sin palabras prohibidas y con paleta cálida: ningún color con más azul que rojo', () => {
    expect(HAZANA).not.toMatch(/wrapped|ranking|promo/i)
    expect(HAZANA_TEMPLATE).not.toMatch(/\bclase/i)
    const hexes = HAZANA.match(/#[0-9a-f]{6}\b/gi) ?? []
    expect(hexes.length).toBeGreaterThan(5)
    for (const hex of hexes) {
      const red = parseInt(hex.slice(1, 3), 16)
      const blue = parseInt(hex.slice(5, 7), 16)
      expect(blue, hex).toBeLessThan(red)
    }
  })
})

describe('SharePieceSplash.vue: la hazaña dentro de la tanda (fuente)', () => {
  const prepareItem = between(
    SPLASH_SCRIPT,
    'async function prepareItem',
    'async function prepareYear',
  )

  it('arma el aviso con el store de hazañas y achievementNoticeOf, cargándolo una sola vez (D-20)', () => {
    const load = between(
      SPLASH_SCRIPT,
      'function loadAchievements',
      'function achievementNoticeFor',
    )
    const notice = between(SPLASH_SCRIPT, 'function achievementNoticeFor', 'type Prepared')
    expect(SPLASH_SCRIPT).toContain('const achievementsStore = useAchievementsStore()')
    expect(load).toContain('achievementsStore.load()')
    expect(load).toContain("result === 'ok'")
    expect(SPLASH_SCRIPT.match(/achievementsStore\.load\(\)/g) ?? []).toHaveLength(1)
    expect(notice).toContain('achievementNoticeOf(ref, data)')
    expect(notice).toContain('La hazaña ya no está para compartir')
    // Sin compositor, sin imagen ni contexto de compartir: solo datos.
    expect(notice).not.toMatch(/composePiece|buildImage|fetchShareContext|createObjectURL/)
  })

  it('la espera de las hazañas tiene el mismo tope que las otras ramas', () => {
    const load = between(
      SPLASH_SCRIPT,
      'function loadAchievements',
      'function achievementNoticeFor',
    )
    expect(load).toContain('withTimeout(achievementsStore.load(), PREPARE_TIMEOUT_MS)')
  })

  it('prepareItem ramifica por achievement sin componer imagen y arma el BatchItem de hazaña', () => {
    expect(prepareItem).toContain("piece.kind === 'achievement'")
    const branch = prepareItem.slice(
      prepareItem.indexOf("piece.kind === 'achievement'"),
      prepareItem.indexOf('if (piece.kind !=='),
    )
    expect(branch).toContain('achievementNoticeFor(piece.ref, achievementsLoaded)')
    expect(branch).not.toMatch(/buildImage|createObjectURL|composePiece/)
    const batch = between(SPLASH_SCRIPT, 'async function prepareBatch', 'watch(')
    expect(batch).toMatch(/type: 'achievement',\s*key,\s*notice: prepared\.notice/)
    expect(batch.match(/show\.value = true/g) ?? []).toHaveLength(1)
    expect(batch.indexOf('markPresented(keyOf(piece))')).toBeGreaterThan(
      batch.indexOf('show.value = true'),
    )
  })

  it('el template monta el carrusel de la tanda, que dibuja HazanaSplash sin fondo propio', () => {
    expect(SPLASH_TEMPLATE).toContain('<ShareSplashBatch')
    expect(SPLASH_TEMPLATE).not.toContain('<HazanaSplash')
    const batchView = read('../components/ShareSplashBatch.vue')
    expect(batchView).toContain('<HazanaSplash')
    expect(SPLASH_TEMPLATE.indexOf('v-if="isYear"')).toBeLessThan(
      SPLASH_TEMPLATE.indexOf('<ShareSplashBatch'),
    )
  })

  it('«Compartir» abre la pantalla de compartir con la hazaña pendiente que arma achievementPendingPiece', () => {
    const share = between(SPLASH_SCRIPT, 'function onBatchShare', 'function onOpenYear')
    expect(share).toContain('achievementPendingPiece(piece.ref, data)')
    expect(share).toContain('pieceStore.open(pending)')
    // Recuerda a qué aviso volver (227-14b, D-08) antes de abrir la pieza y navegar.
    expect(share.indexOf('awaiting = {')).toBeGreaterThan(share.indexOf('if (pending === null)'))
    expect(share.indexOf('awaiting = {')).toBeLessThan(share.indexOf('pieceStore.open(pending)'))
    expect(share).toContain("name: 'compartir'")
    expect(share).toContain('show.value = false')
    // Sin pieza pendiente (la hazaña ya no se puede compartir) solo se cierra: nada se abre.
    const guard = share.slice(0, share.indexOf('pieceStore.open(pending)'))
    expect(guard).toContain('if (pending === null)')
    expect(guard).toContain('return')
    // No manda `presented` otra vez ni baja el pop-up: eso lo hace la tanda al mostrar.
    expect(share).not.toMatch(/markPresented|sendPresented|clearPrompt/)
  })

  it('«Ahora no» y la «×» cierran sin marcar nada más, y onHide suelta lo preparado', () => {
    expect(between(SPLASH_SCRIPT, 'function onDismiss', 'function onHide')).not.toMatch(
      /markPresented|sendPresented|clearPrompt/,
    )
    const hide = between(SPLASH_SCRIPT, 'function onHide', 'onBeforeUnmount')
    expect(hide).toContain('releaseImages()')
  })

  it('el aviso de la hazaña no pisa los textos del servidor ni usa marcado', () => {
    expect(SPLASH_TEMPLATE).not.toContain('v-html')
    expect(SPLASH_SCRIPT).not.toMatch(/console\./)
  })
})
