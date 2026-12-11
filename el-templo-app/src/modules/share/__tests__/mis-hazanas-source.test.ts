import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 226, plan 11 (T-226-22, T-226-26, T-226-14, T-226-01): los componentes de «Mis hazañas» no se
// pueden montar en un test (no hay @vue/test-utils y no se instala), así que se leen como texto.
// Lo que fijan: la moneda es una imagen (nunca `v-html`), nada mide el layout, las tarjetas no leen
// stores, «Compartir» solo existe bajo `canShare` y la pantalla valida lo que llega por la URL.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

/** Plantilla sin comentarios HTML. */
function templateOf(source: string): string {
  return source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
}

/** Script sin comentarios. */
function scriptOf(source: string): string {
  return stripScriptComments(source.slice(source.indexOf('<script'), source.indexOf('</script>')))
}

const COIN = read('../components/AchievementCoin.vue')
const CARDS = read('../components/HazanaCards.vue')

const COIN_TEMPLATE = templateOf(COIN)
const COIN_SCRIPT = scriptOf(COIN)
const CARDS_TEMPLATE = templateOf(CARDS)
const CARDS_SCRIPT = scriptOf(CARDS)

const FORBIDDEN_WORDS = /\b(clase|clases|ranking|promo|wrapped)\b/i
const MEASURES = /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/

describe('AchievementCoin.vue (fuente)', () => {
  it('muestra la moneda como imagen con ancho y alto explícitos, nunca con v-html', () => {
    expect(COIN_TEMPLATE).not.toContain('v-html')
    expect(COIN_SCRIPT).not.toContain('v-html')
    expect(COIN_TEMPLATE).toMatch(/<img\b[^>]*:src="src"/)
    expect(COIN_TEMPLATE).toContain(':width="size"')
    expect(COIN_TEMPLATE).toContain(':height="size"')
    expect(COIN_TEMPLATE).toContain('aria-hidden="true"')
  })

  it('arma la imagen con el generador único de la moneda', () => {
    expect(COIN_SCRIPT).toContain('coinDataUrl(')
    expect(COIN_SCRIPT).toContain('coinSvg(')
  })

  it('el número es la contramarca en CSS, aparte del SVG', () => {
    expect(COIN_TEMPLATE).toContain('class="coin__cm"')
    expect(COIN_TEMPLATE).toContain('face.value')
    expect(COIN_TEMPLATE).toContain('face.unit')
  })

  it('usa las medidas del sketch: 10 px y 8 px bajo los 60 px, .2 y .14 del tamaño desde ahí', () => {
    expect(COIN_SCRIPT).toContain('const BIG_FROM = 60')
    expect(COIN_SCRIPT).toMatch(/Math\.round\(props\.size \* 0\.2\)\s*:\s*10/)
    expect(COIN_SCRIPT).toMatch(/Math\.round\(props\.size \* 0\.14\)\s*:\s*8/)
  })

  it('no mide el layout ni escribe en consola', () => {
    expect(COIN).not.toMatch(MEASURES)
    expect(COIN).not.toContain('console')
  })
})

describe('HazanaCards.vue (fuente)', () => {
  it('es presentacional: no importa ningún store', () => {
    expect(CARDS_SCRIPT).not.toContain('useAchievementsStore')
    expect(CARDS_SCRIPT).not.toContain('useSharePieceStore')
    expect(CARDS_SCRIPT).not.toMatch(/from 'src\/stores\//)
    expect(CARDS_SCRIPT).not.toContain('useRouter')
    expect(CARDS_SCRIPT).toContain('defineProps')
  })

  it('recorre las monedas visibles (sin podio con la gamificación apagada)', () => {
    expect(CARDS_SCRIPT).toContain('visibleMedals(')
    expect(CARDS_TEMPLATE).toContain('v-for="card in cards"')
  })

  it('cada moneda se muestra con AchievementCoin de 72 px, tono claro', () => {
    expect(CARDS_TEMPLATE).toContain('<AchievementCoin')
    expect(CARDS_TEMPLATE).toContain(':size="72"')
    expect(CARDS_TEMPLATE).toContain('tone="light"')
  })

  it('la tarjeta lleva tipo, nombre, estado, descripción, barra, lo que falta y la nota', () => {
    for (const field of ['kind', 'name', 'status', 'description', 'progress', 'missing', 'note']) {
      expect(CARDS_TEMPLATE).toContain(`card.${field}`)
    }
    expect(CARDS_SCRIPT).toContain('medalProgress(')
    expect(CARDS_SCRIPT).toContain('medalMissing(')
    expect(CARDS_SCRIPT).toContain('medalNote(')
  })

  it('la barra no se dibuja en el podio (progress null)', () => {
    expect(CARDS_TEMPLATE).toMatch(/v-if="card\.progress !== null"/)
  })

  it('«Compartir» solo bajo canShare: los menores ven las tarjetas sin botón (D-20)', () => {
    expect(CARDS_SCRIPT).toMatch(/if \(!data\.canShare \|\| key === 'podium'\) return null/)
    // El botón de las tres monedas de escalones cuelga de `card.share`, que sale de `shareOf`.
    expect(CARDS_TEMPLATE).toContain('v-if="card.share"')
    // El botón de cada podio exige canShare explícitamente.
    expect(CARDS_TEMPLATE).toMatch(/v-if="data\.canShare"/)
  })

  it('sin shareRef (todavía sin escalón) no hay botón', () => {
    expect(CARDS_SCRIPT).toMatch(/medal\.shareRef === null \? null/)
  })

  it('el +N sale del servidor: AuraPickup solo con auraPerShare y sin compartir', () => {
    expect(CARDS_TEMPLATE).toContain('<AuraPickup')
    expect(CARDS_TEMPLATE).toContain(':amount="data.auraPerShare"')
    expect(CARDS_TEMPLATE).toContain(':got="false"')
    expect(CARDS_TEMPLATE).toMatch(/v-if="data\.auraPerShare !== null && showPick\(/)
    expect(CARDS_SCRIPT).toContain('shareCaption(')
  })

  it('una hazaña ya compartida dice «Ya sumaste» con sharedNote en vez de la ficha', () => {
    expect(CARDS_SCRIPT).toContain('sharedNote(')
    expect(CARDS_TEMPLATE).toContain('hz-btn--out')
    expect(CARDS_TEMPLATE).toContain('sharedText')
  })

  it('el podio lista data.medals.podium.recent, máximo 10, con un botón por podio (D-17)', () => {
    expect(CARDS_SCRIPT).toContain('podium.recent')
    expect(CARDS_SCRIPT).toContain('PODIUMS_SHOWN = 10')
    expect(CARDS_SCRIPT).toContain('.slice(0, PODIUMS_SHOWN)')
    expect(CARDS_TEMPLATE).toContain('v-for="item in podiums"')
    expect(CARDS_TEMPLATE).toContain("emit('share', item.ref)")
    expect(CARDS_TEMPLATE).toContain('hazana-share-podium-')
  })

  it('cada fila del podio dice puesto, título y período con las palabras compartidas', () => {
    expect(CARDS_SCRIPT).toContain('podiumPlace')
    expect(CARDS_SCRIPT).toContain('podiumTitle')
    expect(CARDS_SCRIPT).toContain('podiumPeriodText')
  })

  it('emite el ref que le llega de los datos, no uno armado en la tarjeta', () => {
    expect(CARDS_TEMPLATE).toContain("emit('share', card.share.ref)")
    expect(CARDS_SCRIPT).not.toMatch(/ACHIEVEMENT_REF_BASE|ACHIEVEMENT_FAMILY/)
  })

  it('tiene un data-testid por tarjeta y por botón', () => {
    expect(CARDS_TEMPLATE).toContain(':data-testid="`hazana-${card.key}`"')
    expect(CARDS_TEMPLATE).toContain(':data-testid="`hazana-share-${card.key}`"')
  })

  it('el dorado no entra a la tarjeta (es del Aura) y no hay azul ni v-html', () => {
    expect(CARDS).not.toContain('v-html')
    expect(CARDS).not.toMatch(/#(d9bf74|ecc977|c9a227|d4b46a)/i)
  })

  it('no mide el layout, no escribe en consola y no usa palabras prohibidas', () => {
    expect(CARDS).not.toMatch(MEASURES)
    expect(CARDS).not.toContain('console')
    expect(CARDS_TEMPLATE).not.toMatch(FORBIDDEN_WORDS)
    expect(CARDS_SCRIPT.replace(/'[^']*'/g, '')).not.toMatch(FORBIDDEN_WORDS)
  })
})
