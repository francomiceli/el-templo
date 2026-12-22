import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 228, plan 19 (T-07, F8, REQ-09): el cableado de la tarjeta de Tu camino en Mi Templo y su componente. No
// hay @vue/test-utils, así que se leen los .vue como texto (mismo método que mi-templo-comienzo-source).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const CARD = read('../../src/modules/camino/components/CaminoCard.vue')
const CARD_CODE = stripCodeComments(stripHtmlComments(CARD))

const PAGE = read('../../src/modules/progression/pages/MiTemplo.vue')
const SCRIPT_START = PAGE.indexOf('<script')
const STYLE_START = PAGE.indexOf('\n<style')
const TEMPLATE = stripHtmlComments(PAGE.slice(0, SCRIPT_START)).replace(/\s+/g, ' ')
const SCRIPT = stripCodeComments(PAGE.slice(SCRIPT_START, STYLE_START))

function hookBody(hook: 'onMounted' | 'onUnmounted'): string {
  const start = SCRIPT.indexOf(`${hook}(() => {`)
  expect(start, `MiTemplo.vue llama a ${hook}`).toBeGreaterThan(-1)
  const end = SCRIPT.indexOf('\n})', start)
  expect(end).toBeGreaterThan(start)
  return SCRIPT.slice(start, end + 3)
}

describe('CaminoCard.vue', () => {
  it('avisa con `open` y recibe el modelo ya armado', () => {
    expect(CARD_CODE).toMatch(/defineEmits<\{\s*open:\s*\[step:\s*number\]\s*\}>/)
    expect(CARD_CODE).toContain('defineProps<{ model: CaminoCardView }>()')
  })

  it('no mide el layout desde JS (WebKit) ni observa nada', () => {
    for (const forbidden of [
      'ResizeObserver',
      'getBoundingClientRect',
      'offsetHeight',
      'offsetWidth',
      'clientHeight',
      'IntersectionObserver',
      'MutationObserver',
    ]) {
      expect(CARD_CODE, forbidden).not.toContain(forbidden)
    }
  })

  it('no habla con la API, con stores ni con el router (presentacional)', () => {
    expect(CARD_CODE).not.toMatch(/useRouter|useCaminoStore|axios|fetch\(|api\.(get|post)/)
  })

  it('no define animaciones propias ni usa azul', () => {
    expect(CARD).not.toMatch(/@keyframes|animation:/)
    expect(CARD).not.toMatch(/#(?:0|1|2|3)[0-9a-f]{2}[c-f][0-9a-f]{2}\b/i)
  })

  it('el paso ofrecido y cada fila de los demás pasos son botones que emiten `open` con su paso', () => {
    expect(CARD_CODE).toContain('@click="onOpen(model.panel.step)"')
    expect(CARD_CODE).toContain('@click="onOpen(other.step)"')
    expect(CARD_CODE).toMatch(/:aria-label="other\.ariaLabel"/)
  })

  it('el panel de espera no tiene botón', () => {
    const wait = CARD_CODE.slice(CARD_CODE.indexOf('data-state="esperando"'))
    expect(wait.slice(0, wait.indexOf('</section>'))).not.toContain('<button')
  })

  it('cada columna se lee para lector de pantalla y el romano es decorativo', () => {
    expect(CARD_CODE).toContain('<span class="sr-only">{{ col.ariaLabel }}</span>')
    expect(CARD_CODE).toContain('<b aria-hidden="true">{{ col.roman }}</b>')
  })
})

describe('MiTemplo.vue: Tu camino', () => {
  // Franco, 2026-12-21: el próximo encuentro pasó arriba de «Tu 2026»; Tu camino sigue antes de
  // El comienzo y los dos antes del encuentro.
  it('la tarjeta nueva va justo antes de El comienzo y antes del encuentro; «Tu 2026» queda debajo del encuentro', () => {
    const today = TEMPLATE.indexOf('<TodayCard')
    const year = TEMPLATE.indexOf('<Mi2026Entry')
    const camino = TEMPLATE.indexOf('<CaminoCard')
    const comienzo = TEMPLATE.indexOf('<ComienzoCard')
    const encuentro = TEMPLATE.indexOf('<EncuentroCard')
    expect(today).toBeGreaterThan(-1)
    expect(camino).toBeGreaterThan(today)
    expect(comienzo).toBeGreaterThan(camino)
    expect(encuentro).toBeGreaterThan(comienzo)
    expect(year).toBeGreaterThan(encuentro)
  })

  it('la tarjeta nueva y su esqueleto salen del slot `camino`', () => {
    expect(TEMPLATE).toContain(`slots.camino === 'skeleton'`)
    expect(TEMPLATE).toMatch(/<CaminoCard v-else-if="slots\.camino === 'content' && caminoView"/)
    expect(TEMPLATE).toContain(':height="CAMINO_CARD_SKELETON_PX"')
    expect(TEMPLATE).toContain('@open="onOpenCaminoStep"')
  })

  it('la elección sale de la función pura y se arma con el modo de entrada del perfil', () => {
    expect(SCRIPT).toContain('pickMiTemploCaminoCard(')
    expect(SCRIPT).toContain('resolveCaminoEntryMode(userStore.profile)')
    expect(SCRIPT).toContain('caminoState: caminoStore.state')
    expect(SCRIPT).toContain('caminoLoaded: caminoStore.loaded')
    expect(SCRIPT).toContain('caminoOk: caminoStore.lastLoadOk')
    expect(SCRIPT).toContain('comienzoVisible: comienzoCardVisible(comienzoStore.state)')
  })

  it('el conteo de El comienzo pasa por la elección y el de Tu camino exige una vista válida', () => {
    expect(SCRIPT).toMatch(/count:\s*caminoChoice\.value === 'comienzo' \? 1 : 0/)
    expect(SCRIPT).toMatch(
      /count:\s*caminoChoice\.value === 'camino' && caminoView\.value !== null \? 1 : 0/,
    )
  })

  it('abre el paso por la ruta del reproductor y, si falla, se queda en Mi Templo', () => {
    const start = SCRIPT.indexOf('function onOpenCaminoStep')
    expect(start).toBeGreaterThan(-1)
    const body = SCRIPT.slice(start, SCRIPT.indexOf('\n}', start) + 2)
    expect(body).toContain(`name: 'camino-ping-pong'`)
    expect(body).toContain('params: { step: String(step) }')
    expect(body).toContain('.catch(')
    expect(body).toContain('log.warn(')
  })

  it('la carga del camino es fail-open: sin await, sin bloquear el montaje', () => {
    const mounted = hookBody('onMounted')
    expect(mounted).toContain('void caminoStore.load()')
    expect(mounted).not.toMatch(/await\s+caminoStore/)
    expect(SCRIPT).not.toMatch(/await\s+caminoStore/)
    expect(mounted).not.toMatch(/\basync\b/)
  })

  it('El comienzo no se tocó: mismo bloque, mismo modelo y mismo manejador (T-07)', () => {
    expect(TEMPLATE).toContain("slots.comienzo === 'skeleton'")
    expect(TEMPLATE).toMatch(
      /<ComienzoCard v-else-if="slots\.comienzo === 'content' && comienzoView" :model="comienzoView" @read="onReadComienzo"/,
    )
    expect(SCRIPT).toContain(
      'const comienzoView = computed(() => buildComienzoCardView(comienzoStore.state))',
    )
    expect(SCRIPT).toContain('function onReadComienzo(): void')
    expect(hookBody('onMounted')).toContain('void comienzoStore.load()')
  })

  it('no usa console.* ni any', () => {
    expect(SCRIPT).not.toMatch(/console\.(log|warn|error)/)
    expect(SCRIPT).not.toMatch(/:\s*any\b|as any\b/)
  })
})
