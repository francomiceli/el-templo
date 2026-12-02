import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220.1 (plan 03, D-02, DP-7): al dar un regalo, Mi Templo vuelve a pedir el perfil para que la
// ficha de Aura (`profile.auraEarned`) muestre el punto de quien regala. No hay @vue/test-utils, así
// que se lee MiTemplo.vue como texto (mismo método que oraculo-plan-card-source).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const SOURCE = read('../MiTemplo.vue')
const SCRIPT_START = SOURCE.indexOf('<script')
const STYLE_START = SOURCE.indexOf('<style')
const TEMPLATE = stripHtmlComments(SOURCE.slice(0, SCRIPT_START)).replace(/\s+/g, ' ')
const SCRIPT = stripCodeComments(SOURCE.slice(SCRIPT_START, STYLE_START))

/** El cuerpo de `function onGiftGiven(...) { ... }`: hasta la primera llave de cierre en columna 0. */
function onGiftGivenBody(): string {
  const start = SCRIPT.indexOf('function onGiftGiven')
  expect(start, 'MiTemplo.vue define function onGiftGiven').toBeGreaterThan(-1)
  const end = SCRIPT.indexOf('\n}', start)
  expect(end).toBeGreaterThan(start)
  return SCRIPT.slice(start, end + 2)
}

describe('MiTemplo: la ficha de Aura se pone al día al regalar (220.1 D-02, DP-7)', () => {
  it('la hoja escucha given y conserva v-model, las clases pendientes y stale', () => {
    const tag = TEMPLATE.match(/<GiveAuraSheet[^>]*>/)?.[0] ?? ''
    expect(tag).not.toBe('')
    expect(tag).toContain('@given="onGiftGiven"')
    expect(tag).toContain('@stale="giftsStore.load()"')
    expect(tag).toContain('v-model="giftSheetOpen"')
    expect(tag).toContain(':gifts="giftsStore.pending"')
  })

  it('onGiftGiven vuelve a pedir el perfil', () => {
    expect(onGiftGivenBody()).toContain('userStore.refreshProfile()')
  })

  it('onGiftGiven no vuelve a pedir los regalos (eso es de stale: no se pide dos veces)', () => {
    expect(onGiftGivenBody()).not.toContain('giftsStore')
  })
})
