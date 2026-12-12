import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 227, plan 12 (D-05, D-08; T-227-29, T-227-31, T-227-32): las piezas visuales de la tanda no se
// pueden montar en un test (no hay @vue/test-utils), así que se leen como texto. Lo que fija: el pie
// común, el aviso de semana o mes y el aviso de hazaña en modo `bare` son presentacionales, sin
// stores ni router, con los textos interpolados, la ficha de Aura solo con monto y sin medir el layout.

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

const FOOTER = read('../components/SplashFooter.vue')
const SLIDE = read('../components/PeriodNoticeSlide.vue')
const HAZANA = read('../components/HazanaSplash.vue')

const LAYOUT_MEASURES =
  /getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight|scrollWidth|ResizeObserver/

function expectPresentational(name: string, source: string): void {
  expect(source, name).not.toMatch(/useAchievementsStore|useAvisosStore|useSharePieceStore/)
  expect(source, name).not.toMatch(/from 'pinia'|stores\//)
  expect(source, name).not.toMatch(/useRouter|useRoute|vue-router|router\.push/)
  expect(source, name).not.toMatch(/fetch|axios|api\//i)
  expect(source, name).not.toMatch(/createLogger/)
  expect(source, name).not.toContain('v-html')
  expect(source, name).not.toMatch(/console\./)
  expect(source, name).not.toMatch(LAYOUT_MEASURES)
}

function expectWarmPalette(name: string, source: string): void {
  const hexes = styleOf(source).match(/#[0-9a-f]{6}\b/gi) ?? []
  expect(hexes.length, name).toBeGreaterThan(2)
  for (const hex of hexes) {
    const red = parseInt(hex.slice(1, 3), 16)
    const blue = parseInt(hex.slice(5, 7), 16)
    expect(blue, `${name} ${hex}`).toBeLessThan(red)
  }
}

describe('SplashFooter.vue (fuente)', () => {
  const template = templateOf(FOOTER)
  const script = scriptOf(FOOTER)

  it('recibe aura y shared por props y responde con share y dismiss', () => {
    expect(script).toContain('defineProps<{ aura: number | null; shared: boolean }>()')
    expect(script).toMatch(/defineEmits<\{\s*share: \[\]; dismiss: \[\]\s*\}>\(\)/)
    expect(template).toContain("emit('share')")
    expect(template).toContain("emit('dismiss')")
  })

  it('usa los textos de la fase y los data-testid del contrato', () => {
    expect(template).toContain('{{ SHARE_COPY.splashCta }}')
    expect(template).toContain('{{ SHARE_COPY.splashDismiss }}')
    expect(template).toContain('data-testid="splash-footer-share"')
    expect(template).toContain('data-testid="splash-footer-dismiss"')
  })

  it('el botón mide 50 px y «Ahora no» 40 px de alto mínimo', () => {
    expect(FOOTER).toMatch(/&__go \{[\s\S]*?height: 50px;/)
    expect(FOOTER).toMatch(/&__no \{[\s\S]*?min-height: 40px;/)
    expect(FOOTER).toMatch(/max-width: 480px/)
  })

  it('ya compartido: contorno de 1.5 px, fondo transparente y misma etiqueta', () => {
    expect(template).toContain("'splash-footer__go--shared': shared")
    expect(FOOTER).toMatch(/&--shared \{[\s\S]*?border: 1\.5px solid \$cream;/)
    expect(FOOTER).toMatch(/&--shared \{[\s\S]*?background: transparent;/)
    expect(FOOTER).toMatch(/&--shared \{[\s\S]*?color: \$cream;/)
  })

  it('la ficha de Aura solo con monto mayor a cero y quieta cuando ya se compartió', () => {
    expect(template).toContain('<AuraPickup')
    expect(template).toContain('v-if="aura !== null && aura > 0"')
    expect(template).toContain(':amount="aura"')
    expect(template).toContain(':got="shared"')
    expect(FOOTER).toMatch(/&__pickup \{[\s\S]*?top: -13px;[\s\S]*?right: 14px;/)
  })

  it('el pie termina a 16 px más el área segura y el foco se ve', () => {
    expect(FOOTER).toContain('env(safe-area-inset-bottom')
    expect(FOOTER).toMatch(/calc\(16px \+ env\(safe-area-inset-bottom/)
    expect(FOOTER).toContain('outline: 2px solid $cream')
    expect(FOOTER).toContain('outline-offset: 2px')
  })

  it('es presentacional, con paleta cálida y sin palabras prohibidas', () => {
    expectPresentational('SplashFooter', FOOTER)
    expectWarmPalette('SplashFooter', FOOTER)
    expect(FOOTER).not.toMatch(/wrapped|ranking|promo/i)
    expect(template).not.toMatch(/\bclase/i)
  })
})

describe('PeriodNoticeSlide.vue (fuente)', () => {
  const template = templateOf(SLIDE)
  const script = scriptOf(SLIDE)

  it('recibe la imagen, los textos, el Aura y el estado por props y responde con share y dismiss', () => {
    expect(script).toMatch(
      /defineProps<\{\s*imageUrl: string;?\s*title: string;?\s*body: string;?\s*aura: number \| null;?\s*shared: boolean;?\s*\}>\(\)/,
    )
    expect(script).toMatch(/defineEmits<\{\s*share: \[\]; dismiss: \[\]\s*\}>\(\)/)
  })

  it('título y texto van interpolados, nunca como marcado (T-227-29)', () => {
    expect(template).toContain('{{ title }}')
    expect(template).toContain('{{ body }}')
    expect(template).toContain('<h2 class="period-slide__title">')
    expect(template).not.toContain('v-html')
  })

  it('muestra la imagen con el texto alternativo de la pieza', () => {
    expect(template).toContain('<img')
    expect(template).toContain(':src="imageUrl"')
    expect(template).toContain(':alt="SHARE_COPY.pieceAlt"')
  })

  it('el marco es 9:16, de hasta 58vh, radio 14 y con la sombra del aviso', () => {
    expect(SLIDE).toContain('max-height: 58vh')
    expect(SLIDE).toContain('aspect-ratio: 9 / 16')
    expect(SLIDE).toContain('border-radius: 14px')
    expect(SLIDE).toContain('box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55)')
  })

  it('mantiene 9:16 con unidades de contenedor y deja el respaldo con max-height', () => {
    expect(SLIDE).toMatch(/&__stage \{[\s\S]*?@supports \(width: 1cqw\) \{\s*container-type: size;/)
    expect(SLIDE).toMatch(
      /&__frame \{[\s\S]*?height: 100%;[\s\S]*?max-height: 58vh;[\s\S]*?@supports \(width: 1cqw\) \{\s*height: auto;\s*max-height: none;\s*width: min\(100cqw, calc\(100cqh \* 9 \/ 16\), calc\(58vh \* 9 \/ 16\)\);/,
    )
  })

  it('el aviso no mide el layout desde JS', () => {
    expect(SLIDE).not.toMatch(LAYOUT_MEASURES)
  })

  it('deja la pieza por debajo de la «×»: 76 px más el área segura arriba', () => {
    expect(SLIDE).toMatch(/padding-top: calc\(76px \+ env\(safe-area-inset-top/)
  })

  it('deja 32 px antes del pie, fondo transparente y 24 px a los lados', () => {
    expect(SLIDE).toMatch(/&__copy \{[\s\S]*?padding: 16px 24px 32px;/)
    expect(SLIDE).toMatch(/background: transparent;/)
    expect(SLIDE).toContain('padding: 0 24px;')
  })

  it('el título es Montserrat 800 de 20 px #f2ede5 y el texto de 14 px #e3d8c8', () => {
    expect(SLIDE).toMatch(/&__title \{[\s\S]*?font-weight: 800;[\s\S]*?font-size: 20px;/)
    expect(SLIDE).toMatch(/&__title \{[\s\S]*?color: #f2ede5;/)
    expect(SLIDE).toMatch(/&__body \{[\s\S]*?font-size: 14px;[\s\S]*?color: #e3d8c8;/)
  })

  it('monta el pie común y le reenvía el Aura, el estado y los eventos', () => {
    expect(template).toContain('<SplashFooter')
    expect(template).toContain(':aura="aura"')
    expect(template).toContain(':shared="shared"')
    expect(template).toContain('@share="emit(\'share\')"')
    expect(template).toContain('@dismiss="emit(\'dismiss\')"')
  })

  it('es presentacional, con paleta cálida y sin palabras prohibidas', () => {
    expectPresentational('PeriodNoticeSlide', SLIDE)
    expectWarmPalette('PeriodNoticeSlide', SLIDE)
    expect(SLIDE).not.toMatch(/wrapped|ranking|promo/i)
    expect(template).not.toMatch(/\bclase/i)
  })
})

describe('HazanaSplash.vue dentro de la tanda (fuente)', () => {
  const template = templateOf(HAZANA)
  const script = scriptOf(HAZANA)

  it('suma bare y shared como props opcionales, sin cambiar los eventos', () => {
    expect(script).toContain(
      'defineProps<{ notice: AchievementNotice; bare?: boolean; shared?: boolean }>()',
    )
    expect(script).toMatch(/defineEmits<\{\s*share: \[\]; dismiss: \[\]\s*\}>\(\)/)
  })

  it('con bare no se dibuja la «×»', () => {
    expect(template).toMatch(/<button\s+v-if="!bare"\s+class="hz-splash__x"/)
  })

  it('con bare el fondo propio se apaga (transparente) y sin bare conserva el degradé', () => {
    expect(template).toContain("'hz-splash--bare': bare")
    expect(HAZANA).toMatch(/&--bare \{[\s\S]*?background: transparent;/)
    expect(HAZANA).toContain(
      'background: radial-gradient(ellipse at 50% 34%, #4a3826 0, #241d17 55%, #16120e 100%);',
    )
  })

  it('el pie es siempre el común: reenvía el Aura, el estado y los dos eventos', () => {
    expect(template.match(/<SplashFooter/g) ?? []).toHaveLength(1)
    expect(template).toContain(':aura="notice.aura"')
    expect(template).toContain(':shared="shared === true"')
    expect(template).toContain('@share="emit(\'share\')"')
    expect(template).toContain('@dismiss="emit(\'dismiss\')"')
  })

  it('ya no dibuja su botón propio de 58 px ni la ficha de Aura por su cuenta', () => {
    expect(HAZANA).not.toContain('hz-splash__go')
    expect(HAZANA).not.toContain('hz-splash__cta')
    expect(HAZANA).not.toContain('58px')
    expect(template).not.toContain('<AuraPickup')
    expect(template).not.toContain('<svg')
  })

  it('sigue siendo presentacional y sin medir el layout', () => {
    expectPresentational('HazanaSplash', HAZANA)
  })
})
