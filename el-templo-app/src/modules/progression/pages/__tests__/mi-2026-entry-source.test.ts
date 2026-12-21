import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { YEAR_SCREEN_COPY } from 'src/modules/share/year-copy'
import { YEAR_ENTRY_HEIGHT_PX, YEAR_ENTRY_RADIUS_PX } from 'src/modules/share/year-entry'

// Entrada «Tu 2026» de Mi Templo (fase 225, plan 10 + sketch 060, la elegida). El componente solo
// pinta un modelo; los datos los carga `useYearEntryStore` y el lugar lo decide Mi Templo (fase 203).
// No hay @vue/test-utils, así que los componentes se leen como texto (mismo método que
// mi-templo-gift-source). El modelo y el store tienen sus tests propios (`year-entry.test.ts`,
// `year-entry-store.test.ts`).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

const ENTRY = read('../../components/Mi2026Entry.vue')
const ENTRY_TEMPLATE = stripComments(ENTRY.slice(0, ENTRY.indexOf('<script'))).replace(/\s+/g, ' ')
const ENTRY_SCRIPT = stripComments(ENTRY.slice(ENTRY.indexOf('<script'), ENTRY.indexOf('<style')))
const ENTRY_STYLE = stripComments(ENTRY.slice(ENTRY.indexOf('<style')))

const PAGE = read('../MiTemplo.vue')
const PAGE_TEMPLATE = stripComments(PAGE.slice(0, PAGE.indexOf('<script')))
const PAGE_SCRIPT = stripComments(PAGE.slice(PAGE.indexOf('<script'), PAGE.indexOf('<style')))

const LAYOUT = stripComments(read('../../../../layouts/MainLayout.vue'))

describe('Mi2026Entry.vue (fuente)', () => {
  it('solo pinta el modelo que recibe: no pide nada ni guarda estado', () => {
    expect(ENTRY_SCRIPT).toContain('defineProps<{ model: YearEntryModel }>()')
    expect(ENTRY_SCRIPT).not.toContain('fetchYearSummary')
    expect(ENTRY_SCRIPT).not.toContain('year-api')
    expect(ENTRY_SCRIPT).not.toMatch(/onMounted|onUnmounted|onBeforeUnmount|\bref\(|\bwatch\(/)
    expect(ENTRY_SCRIPT).not.toMatch(/console\./)
  })

  it('«Tu 2026» y «en El Templo» salen de YEAR_SCREEN_COPY, nunca escritos a mano', () => {
    expect(ENTRY_TEMPLATE).toContain('{{ YEAR_SCREEN_COPY.entry.title }}')
    expect(ENTRY_TEMPLATE).toContain('{{ YEAR_SCREEN_COPY.entry.sub }}')
    expect(ENTRY_TEMPLATE).toContain(':aria-label="YEAR_SCREEN_COPY.entry.label"')
    expect(ENTRY_TEMPLATE.indexOf('entry.title')).toBeLessThan(ENTRY_TEMPLATE.indexOf('entry.sub'))
    const written = ENTRY_TEMPLATE + ENTRY_SCRIPT
    expect(written).not.toContain(YEAR_SCREEN_COPY.entry.title)
    expect(written).not.toContain(YEAR_SCREEN_COPY.entry.sub)
    expect(written).not.toContain(YEAR_SCREEN_COPY.welcome.notice)
  })

  it('abajo a la izquierda va SOLO la ficha de Aura; sin «6 tarjetas» ni «2 de 6»', () => {
    const foot = ENTRY_TEMPLATE.slice(ENTRY_TEMPLATE.indexOf('m26-entry__foot'))
    expect(foot).toContain('v-if="model.kind === \'presentation\'"')
    expect(foot).toContain('{{ model.aura }}')
    // La presentación no pinta ningún otro texto en el pie.
    expect(foot.match(/\{\{[^}]+\}\}/g)).toEqual(['{{ model.aura }}', '{{ model.notice }}'])
    expect(ENTRY_TEMPLATE.toLowerCase()).not.toContain('tarjetas')
    expect(ENTRY_TEMPLATE).not.toMatch(/\bde 6\b/)
    expect(ENTRY_TEMPLATE).not.toContain('minis.length')
  })

  it('sin piso muestra la frase de bienvenida en lugar de la ficha, sin nombrar ningún mínimo', () => {
    expect(ENTRY_TEMPLATE).toContain(
      '<span v-else class="m26-entry__notice">{{ model.notice }}</span>',
    )
    expect(ENTRY_TEMPLATE).not.toMatch(/\d+\s+sesiones|no llegás|te faltan|mínimo/i)
  })

  it('las mini tarjetas salen del modelo: dato, giro y dorada si ya se compartió', () => {
    expect(ENTRY_TEMPLATE).toContain('v-for="mini in model.minis"')
    expect(ENTRY_TEMPLATE).toContain(':key="mini.ref"')
    expect(ENTRY_TEMPLATE).toContain("'m26-entry__mini--shared': mini.shared")
    expect(ENTRY_TEMPLATE).toContain("'m26-entry__mini--small': mini.small")
    expect(ENTRY_TEMPLATE).toContain(':style="{ transform: `rotate(${mini.angle}deg)` }"')
    expect(ENTRY_TEMPLATE).toContain('{{ mini.value }}')
    // El abanico es decorativo: el lector de pantalla lee solo el nombre del botón.
    expect(ENTRY_TEMPLATE).toMatch(/class="m26-entry__fan" aria-hidden="true"/)
  })

  it('el diseño es el elegido: terracota oscura, templo de Sunión en dos tintas, letras blancas', () => {
    expect(ENTRY_STYLE).toContain('$terracotta: #8f5234')
    expect(ENTRY_STYLE).toContain('background: $terracotta')
    expect(ENTRY_STYLE).toContain('$white: #fffaf2')
    expect(ENTRY_STYLE).toContain("url('/agora-olimpo.webp')")
    expect(ENTRY_STYLE).toContain('grayscale(1)')
    expect(ENTRY_STYLE).toContain('mix-blend-mode: multiply')
    // «Tu 2026» en letra llena: sin contorno.
    expect(ENTRY_STYLE).not.toContain('text-stroke')
    // Dorado solo en lo compartido y en la ficha de Aura.
    expect(ENTRY_STYLE).toContain('$gold: #d4b46a')
  })

  it('el alto y el radio del componente son los que reserva el esqueleto', () => {
    expect(ENTRY_STYLE).toContain(`height: ${YEAR_ENTRY_HEIGHT_PX}px`)
    expect(ENTRY_STYLE).toContain(`border-radius: ${YEAR_ENTRY_RADIUS_PX}px`)
    // No se achica ni se estira dentro de la pila de Mi Templo.
    expect(ENTRY_STYLE).toMatch(/\.m26-entry \{[^}]*flex: none/)
  })

  it('al tocarla abre /mi-2026 sin ?paso (entra por la presentación)', () => {
    expect(ENTRY_TEMPLATE).toContain('@click="openYear"')
    const open = ENTRY_SCRIPT.slice(ENTRY_SCRIPT.indexOf('function openYear'))
    expect(open).toContain("name: 'mi-2026'")
    expect(open.slice(0, open.indexOf('\n}'))).not.toContain('paso')
  })

  it('es un botón accesible, sin v-html y sin palabras prohibidas', () => {
    expect(ENTRY_TEMPLATE).toMatch(/<button[^>]*type="button"/)
    expect(ENTRY_TEMPLATE).not.toContain('v-html')
    expect(ENTRY).not.toMatch(/wrapped|ranking|promo/i)
    expect(ENTRY_TEMPLATE).not.toMatch(/\bclase/i)
    // Paleta cálida: sin azules ni la paleta fría de Quasar.
    expect(ENTRY_STYLE).not.toMatch(/#(?:00|1[0-9a-f])[0-9a-f]{2}f|blue/i)
  })
})

describe('MiTemplo.vue incluye la entrada (fuente)', () => {
  it('la importa y la pinta una sola vez, con el modelo del store', () => {
    expect(PAGE_SCRIPT).toContain("import Mi2026Entry from '../components/Mi2026Entry.vue'")
    expect(PAGE_SCRIPT).toContain('const yearEntryStore = useYearEntryStore()')
    expect(PAGE_TEMPLATE.match(/<Mi2026Entry\b/g) ?? []).toHaveLength(1)
    const tag = PAGE_TEMPLATE.slice(PAGE_TEMPLATE.indexOf('<Mi2026Entry'))
    const entry = tag.slice(0, tag.indexOf('/>'))
    expect(entry).toContain('v-else-if="slots.mi2026 === \'content\' && yearEntryStore.model"')
    expect(entry).toContain(':model="yearEntryStore.model"')
  })

  it('le reserva el lugar con un esqueleto del mismo alto y radio (fase 203)', () => {
    const at = PAGE_TEMPLATE.indexOf('v-if="slots.mi2026 === \'skeleton\'"')
    expect(at).toBeGreaterThan(-1)
    const skeleton = PAGE_TEMPLATE.slice(PAGE_TEMPLATE.lastIndexOf('<CardSkeleton', at), at + 400)
    expect(skeleton).toContain(':height="YEAR_ENTRY_HEIGHT_PX"')
    expect(skeleton).toContain(':radius="YEAR_ENTRY_RADIUS_PX"')
    expect(skeleton).toContain(':label="YEAR_SCREEN_COPY.entry.loading"')
    // El esqueleto ocupa exactamente el lugar de la entrada: va pegado antes de ella.
    expect(at).toBeLessThan(PAGE_TEMPLATE.indexOf('<Mi2026Entry'))
    expect(PAGE_TEMPLATE.slice(at, PAGE_TEMPLATE.indexOf('<Mi2026Entry'))).not.toMatch(
      /<(?!\/?CardSkeleton)[A-Z]/,
    )
  })

  it('el lugar sale de resolveMiTemploSlots con booleanos y un conteo (nunca los datos del año)', () => {
    const slots = PAGE_SCRIPT.slice(PAGE_SCRIPT.indexOf('resolveMiTemploSlots({'))
    const input = slots.slice(slots.indexOf('mi2026: {'), slots.indexOf('comienzo: {'))
    expect(input).toContain('loaded: yearEntryStore.loaded')
    expect(input).toContain('ok: yearEntryStore.lastLoadOk')
    expect(input).toContain('count: yearEntryStore.hasEntry ? 1 : 0')
    expect(input).not.toContain('summary')
  })

  it('pide el resumen en cada montaje, sin await, junto con el resto', () => {
    const mounted = PAGE_SCRIPT.slice(PAGE_SCRIPT.indexOf('onMounted(() => {'))
    expect(mounted.slice(0, mounted.indexOf('\n})'))).toContain('void yearEntryStore.load()')
  })

  it('va debajo del próximo encuentro y arriba de Novedades (Franco, 2026-12-21)', () => {
    const at = PAGE_TEMPLATE.indexOf('<Mi2026Entry')
    // La card de hoy sigue siendo lo primero que se ve.
    expect(PAGE_TEMPLATE.indexOf('<PermissionBanner')).toBeLessThan(
      PAGE_TEMPLATE.indexOf('<TodayCard'),
    )
    // Arriba de «Tu 2026»: la card de hoy, El comienzo o Tu camino y el próximo encuentro.
    for (const above of [
      '<TodayCard',
      '<InvitationCodeDialog',
      '<ComienzoCard',
      '<CaminoCard',
      '<EncuentroCard',
    ]) {
      expect(PAGE_TEMPLATE.indexOf(above)).toBeGreaterThan(-1)
      expect(PAGE_TEMPLATE.indexOf(above)).toBeLessThan(at)
    }
    // El esqueleto que le reserva el lugar también queda debajo del encuentro.
    expect(PAGE_TEMPLATE.indexOf('<EncuentroCard')).toBeLessThan(
      PAGE_TEMPLATE.indexOf('v-if="slots.mi2026 === \'skeleton\'"'),
    )
    for (const below of ['<NovedadesCard', '<CheckInPanel', '<GeneralContent']) {
      expect(PAGE_TEMPLATE.indexOf(below)).toBeGreaterThan(at)
    }
  })
})
