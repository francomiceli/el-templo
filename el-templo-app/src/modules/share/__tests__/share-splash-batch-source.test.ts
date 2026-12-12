import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 227, plan 13 (D-05, D-07, D-08; T-227-29, T-227-31, T-227-33): el carrusel de la tanda no se
// puede montar en un test (no hay @vue/test-utils), así que se lee como texto. Lo que fija: props y
// eventos del contrato, el movimiento con `transform` a partir del índice (sin medir el layout), las
// barras solo con 2 avisos o más, la accesibilidad y la limpieza de los timers.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function templateOf(source: string): string {
  return source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
}

function scriptOf(source: string): string {
  const raw = source.slice(source.indexOf('<script'), source.indexOf('</script>'))
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

function styleOf(source: string): string {
  return source.slice(source.indexOf('<style'))
}

const BATCH = read('../components/ShareSplashBatch.vue')
const TYPES = read('../splash-batch-types.ts')
const template = templateOf(BATCH)
const script = scriptOf(BATCH)
const style = styleOf(BATCH)

describe('Fase 227: carrusel de la tanda', () => {
  it('recibe items, index, hint y animate y emite update:index, share y dismiss', () => {
    expect(script).toMatch(/items: BatchItem\[\]/)
    expect(script).toMatch(/index: number/)
    expect(script).toMatch(/hint: boolean/)
    expect(script).toMatch(/animate: boolean/)
    expect(script).toContain("'update:index': [index: number]")
    expect(script).toContain('share: [index: number]')
    expect(script).toMatch(/dismiss: \[\]/)
  })

  it('el tipo BatchItem cubre hazaña y período', () => {
    expect(TYPES).toContain('export type BatchItem')
    expect(TYPES).toContain("type: 'achievement'")
    expect(TYPES).toContain("type: 'period'")
  })

  it('usa nextIndex y dragOffset de splash-batch, sin reimplementar el umbral', () => {
    expect(script).toContain('nextIndex(')
    expect(script).toContain('dragOffset(')
    expect(script).toMatch(/from '\.\.\/splash-batch'/)
    expect(script).not.toMatch(/\b40\b/)
  })

  it('las barras exigen 2 avisos o más y son decorativas', () => {
    expect(template).toMatch(/class="batch__bars"[^>]*aria-hidden="true"/)
    expect(template).toMatch(/v-if="items\.length >= 2" class="batch__bars"/)
    expect(style).toContain('top: calc(16px + env(safe-area-inset-top')
    expect(style).toMatch(/&__bar \{[\s\S]*?height: 3px;[\s\S]*?border-radius: 2px;/)
  })

  it('anuncia «Aviso N de M» y nombra la tanda y cada aviso', () => {
    expect(script).toContain('BATCH_ARIA_LABEL')
    expect(template).toContain(':aria-label="BATCH_ARIA_LABEL"')
    expect(template).toContain('role="region"')
    expect(template).toContain('aria-live="polite"')
    expect(template).toContain('batchLabel(index, items.length)')
    expect(template).toContain(':aria-label="batchLabel(i, items.length)"')
  })

  it('los avisos que no son el actual quedan inert y aria-hidden', () => {
    expect(template).toMatch(/:inert="i !== index \? true : undefined"/)
    expect(template).toMatch(/:aria-hidden="i !== index \? 'true' : undefined"/)
  })

  it('dibuja la hazaña en modo bare y el aviso de período, y reenvía share(i) y dismiss', () => {
    expect(template).toContain('<HazanaSplash')
    expect(template).toMatch(/<HazanaSplash[\s\S]*?\bbare\b/)
    expect(template).toContain('<PeriodNoticeSlide')
    expect(template.match(/@share="emit\('share', i\)"/g)).toHaveLength(2)
    expect(template.match(/@dismiss="emit\('dismiss'\)"/g)).toHaveLength(2)
  })

  it('la «×» tiene etiqueta «Cerrar», mide 44 × 44 y emite dismiss', () => {
    expect(template).toContain(':aria-label="SHARE_COPY.close"')
    expect(template).toMatch(/class="batch__x"[\s\S]*?@click="emit\('dismiss'\)"/)
    expect(style).toMatch(/&__x \{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/)
  })

  it('el carrusel no navega ni marca nada por su cuenta al compartir', () => {
    expect(script).not.toMatch(/markShared|useSharePieceStore|open\(/)
  })

  it('se mueve con translateX a partir del índice y del desplazamiento', () => {
    expect(template).toContain('translateX(calc(${-index * 100}% + ${offset}px))')
    expect(style).toContain('touch-action: pan-y')
    expect(style).toContain('transition: transform 250ms ease-out')
  })

  it('sin transición mientras se arrastra, al volver de compartir ni con movimiento reducido', () => {
    expect(template).toContain("'batch__track--still': dragging || !animate")
    expect(style).toMatch(/&--still \{\s*transition: none;/)
    expect(style).toContain('@media (prefers-reduced-motion: reduce)')
    expect(style).toMatch(/prefers-reduced-motion: reduce\) \{[\s\S]*?transition: none;/)
    expect(style).toMatch(/prefers-reduced-motion: reduce\) \{[\s\S]*?animation: none;/)
  })

  it('el gesto lee solo clientX y suelta con el índice de splash-batch', () => {
    expect(script).toContain('touch.clientX - startX')
    expect(template).toContain('@touchstart')
    expect(template).toContain('@touchmove')
    expect(template).toContain('@touchend')
    expect(template).toContain('@touchcancel')
    expect(script).toMatch(/emit\('update:index', next\)/)
  })

  it('con un solo aviso no hay gesto, ni flechas, ni pista', () => {
    expect(script).toMatch(/onTouchStart[\s\S]*?if \(props\.items\.length < 2\) return/)
    expect(script).toMatch(/if \(props\.hint && props\.items\.length >= 2\)/)
    expect(template.match(/v-if="items\.length >= 2 &&/g)).toHaveLength(2)
  })

  it('flechas visibles desde 768 px, 44 × 44, con «Anterior» y «Siguiente» y ocultas en los extremos', () => {
    expect(style).toContain('@media (min-width: 768px)')
    expect(style).toMatch(/&__arrow \{\s*display: none;/)
    expect(style).toMatch(/&__arrow \{[\s\S]*?width: 44px;[\s\S]*?height: 44px;/)
    expect(style).toContain('rgba(242, 237, 229, 0.8)')
    expect(template).toContain('YEAR_SCREEN_COPY.nav.prev')
    expect(template).toContain('YEAR_SCREEN_COPY.nav.next')
    expect(read('../year-copy.ts')).toContain("nav: { prev: 'Anterior', next: 'Siguiente' }")
    expect(template).toContain('index > 0')
    expect(template).toContain('index < items.length - 1')
    expect(template).toContain('name="chevron_left" size="28px"')
    expect(template).toContain('name="chevron_right" size="28px"')
  })

  it('el teclado cambia el aviso con las flechas y el foco entra al montar', () => {
    expect(template).toContain('@keydown="onKeydown"')
    expect(template).toContain('tabindex="-1"')
    expect(script).toContain("'ArrowLeft'")
    expect(script).toContain("'ArrowRight'")
    expect(script).toMatch(/onMounted\([\s\S]*?\.focus\(/)
  })

  it('la pista de deslizar espera 400 ms, dura 600 ms y se limpia al cerrar', () => {
    expect(script).toContain('HINT_DELAY_MS = 400')
    expect(script).toContain('HINT_DURATION_MS = 600')
    expect(style).toMatch(/animation: batch-nudge 600ms/)
    expect(style).toContain('translateX(-24px)')
    expect(script).toMatch(/onBeforeUnmount\(\(\) => \{\s*stopHint\(\)/)
    expect(script).toMatch(
      /function stopHint\(\)[\s\S]*?clearTimeout\(hintTimer\)[\s\S]*?clearTimeout\(hintEndTimer\)/,
    )
  })

  it('respeta el área segura de arriba y usa el degradé de la tanda', () => {
    expect(style).toContain('env(safe-area-inset-top')
    expect(style).toContain(
      'radial-gradient(ellipse at 50% 34%, #4a3826 0, #241d17 55%, #16120e 100%)',
    )
  })

  it('es presentacional: sin stores, router, red, marcado, medidas de layout ni console', () => {
    expect(BATCH).not.toMatch(/useAchievementsStore|useAvisosStore|useSharePieceStore/)
    expect(BATCH).not.toMatch(/from 'pinia'|stores\//)
    expect(BATCH).not.toMatch(/useRouter|useRoute|vue-router|router\.push/)
    expect(BATCH).not.toMatch(/fetch|axios|api\//i)
    expect(BATCH).not.toContain('v-html')
    expect(BATCH).not.toMatch(/console\./)
    expect(BATCH).not.toMatch(
      /getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight|scrollWidth|scrollLeft|ResizeObserver|IntersectionObserver/,
    )
  })

  it('paleta cálida, foco de 2 px y sin las palabras prohibidas', () => {
    const hexes = style.match(/#[0-9a-f]{6}\b/gi) ?? []
    expect(hexes.length).toBeGreaterThan(2)
    for (const hex of hexes) {
      const red = parseInt(hex.slice(1, 3), 16)
      const blue = parseInt(hex.slice(5, 7), 16)
      expect(blue, hex).toBeLessThan(red)
    }
    expect(style).toContain('outline: 2px solid #fbf3e6')
    expect(BATCH.toLowerCase()).not.toMatch(/ranking|\bclase\b/)
  })
})
