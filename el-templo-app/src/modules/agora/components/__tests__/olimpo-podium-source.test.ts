import { describe, it, expect } from 'vitest'
import { code, expectNoMeasuring, openingTag, read, split, styleBlock } from './sfc-source'

// Sketch 051 (dirección D, Los laureles): el podio, la pieza quieta, el texto con partes, el cartel y la cabecera.
// No hay @vue/test-utils: se leen los .vue como texto (mismo método que olimpo-panel-source).

const PODIUM = split(read(import.meta.url, '../OlimpoPodium.vue'))
const CLOSED = split(read(import.meta.url, '../OlimpoClosed.vue'))
const RICH = split(read(import.meta.url, '../OlimpoRichText.vue'))
const GATE = split(read(import.meta.url, '../OlimpoGate.vue'))
const HEADER = split(read(import.meta.url, '../AgoraDetailHeader.vue'))
const PAGE = split(read(import.meta.url, '../../pages/AgoraOlimpoPage.vue'))
const VIEW = code(read(import.meta.url, '../../../../utils/olimpo-view.ts'))

const REDUCED_MOTION = '@media (prefers-reduced-motion: no-preference)'

describe('OlimpoPodium: el podio alineado (la corrección de Franco: "a veces el 2 parece más arriba que el 1")', () => {
  it('la fila apoya todos los lugares abajo: align-items: flex-end', () => {
    const row = styleBlock(PODIUM.style, '&__row')
    expect(row).toContain('display: flex')
    expect(row).toContain('align-items: flex-end')
  })

  it('ningún lugar lleva un escalón propio: ni padding-top ni margin-top en todo el podio', () => {
    expect(PODIUM.style).not.toContain('padding-top')
    expect(PODIUM.style).not.toContain('margin-top')
    expect(PODIUM.template).not.toContain('padding-top')
    expect(PODIUM.template).not.toContain('margin-top')
    // Tampoco se cuelga desde arriba: ningún lugar se alinea por su cuenta.
    expect(PODIUM.style).not.toContain('align-self')
    expect(PODIUM.style).not.toContain('flex-start')
    expect(PODIUM.style).not.toContain('top: calc')
  })

  it('los pisos de alto fijo son iguales para todos: el nombre 20 px y el Aura 32 px, sin alto propio por puesto', () => {
    expect(styleBlock(PODIUM.style, '&__name')).toContain('height: 20px')
    expect(styleBlock(PODIUM.style, '&__aura')).toContain('height: 32px')
    for (const variant of [
      '&__seat--first &__name',
      '&__seat--many &__name',
      '&__seat--first &__aura',
      '&__seat--many &__aura',
    ]) {
      expect(styleBlock(PODIUM.style, variant), variant).not.toMatch(/[\s{;]height:/)
    }
  })

  it('lo único que cambia de alto es el medallón: el del 1.º con laurel es más grande y sobresale hacia arriba', () => {
    const big = styleBlock(PODIUM.style, '&__seat--big &__medal')
    expect(big).toContain('width: 116px')
    expect(big).toContain('height: 96px')
    const compact = PODIUM.style.slice(
      PODIUM.style.indexOf('@media (max-width: 389px) {\n    &__seat--big'),
    )
    expect(compact).toContain('width: 108px')
    expect(compact).toContain('height: 92px')
    // El 2.º y el 3.º no tienen ninguna regla propia de tamaño, de relleno ni de lugar.
    for (const word of ['--second', '--third', '--r2', '--r3', 'nth-child(2) &__medal']) {
      expect(PODIUM.style, word).not.toContain(word)
    }
  })

  it('los números de Aura comparten la línea de base con el interlineado, no con un relleno', () => {
    expect(styleBlock(PODIUM.style, '&__aura')).toContain('line-height: 39px')
    expect(styleBlock(PODIUM.style, '&__seat--first &__aura')).toContain('line-height: 32px')
    expect(styleBlock(PODIUM.style, '&__seat--many &__aura')).toContain('line-height: 35px')
  })

  it('el orden en pantalla es una propiedad (order) y el de lectura el del servidor: la plantilla recorre items', () => {
    expect(PODIUM.template).toContain('v-for="(item, index) in podium.items"')
    expect(PODIUM.template).toContain(':style="{ order: item.slot }"')
  })

  it('con la penumbra detrás del podio: sin ella el dorado del Aura no llega a 4,5:1', () => {
    const before = styleBlock(PODIUM.style, '&::before')
    expect(before).toContain('radial-gradient')
    expect(before).toContain('rgba(48, 22, 9, 0.52)')
    expect(before).toContain('z-index: -1')
    expect(before).toContain('left: -16px')
    expect(PODIUM.style).toContain('isolation: isolate')
    // A 360 el margen de la pantalla es de 14: la penumbra no se sale.
    expect(PODIUM.style).toContain('left: -14px')
  })

  it('la penumbra se funde arriba con una máscara, no se corta de golpe (UAT 2026-12-02)', () => {
    const before = styleBlock(PODIUM.style, '&::before')
    expect(before).toContain('mask-image: linear-gradient(180deg, transparent 0, #000 46%)')
    expect(before).toContain('-webkit-mask-image')
  })

  it('los rótulos de puesto se leen grandes: 14 px y el del 1.º 16 px (UAT 2026-12-02)', () => {
    expect(styleBlock(PODIUM.style, '&__tag')).toContain('font-size: 14px')
    expect(styleBlock(PODIUM.style, '&__seat--first &__tag')).toContain('font-size: 16px')
  })

  it('el dorado es solo el Aura: una vez en el estilo y nada más de oro', () => {
    expect(PODIUM.style.match(/\$pd-gold-bright/g)).toHaveLength(1)
    expect(styleBlock(PODIUM.style, '&__aura')).toContain('color: $pd-gold-bright')
    expect(PODIUM.style.replace(/\$pd-gold-bright/g, '')).not.toMatch(/gold/i)
    expect(PODIUM.template).not.toMatch(/gold/i)
  })

  it('sin azul', () => {
    for (const blue of ['#1976d2', 'blue', '$primary', '$info']) {
      expect(PODIUM.style, blue).not.toContain(blue)
    }
  })

  it('el movimiento va solo dentro de prefers-reduced-motion: no-preference', () => {
    const at = PODIUM.style.indexOf(REDUCED_MOTION)
    expect(at).toBeGreaterThanOrEqual(0)
    const uses = [...PODIUM.style.matchAll(/animation(?:-delay)?:/g)].map((m) => m.index ?? -1)
    expect(uses.length).toBeGreaterThan(0)
    for (const use of uses) expect(use).toBeGreaterThan(at)
    expect(PODIUM.style).not.toContain('transition:')
  })

  it('no ordena, no compara Aura ni puestos, no mide y no habla con el store ni la API', () => {
    for (const forbidden of [
      'sort(',
      'reverse(',
      '.aura >',
      '.aura <',
      '.aura ===',
      'useAgoraStore',
      'api.',
    ]) {
      expect(PODIUM.script, forbidden).not.toContain(forbidden)
      expect(PODIUM.template, forbidden).not.toContain(forbidden)
    }
    for (const forbidden of ['item.rank ===', 'item.rank <', 'item.rank >', 'item.rank -']) {
      expect(PODIUM.template, forbidden).not.toContain(forbidden)
    }
    expectNoMeasuring(PODIUM)
  })

  it('el laurel es un dibujo dentro del componente (SVG aria-hidden), sin archivos nuevos', () => {
    const svg = openingTag(PODIUM.template, '<svg')
    expect(svg).toContain('aria-hidden="true"')
    expect(svg).toContain('v-if="item.laurel"')
    expect(PODIUM.style).not.toContain('url(')
  })

  it('cada lugar se lee con su aria y lo visible va oculto; el lugar libre se esconde entero', () => {
    const li = openingTag(PODIUM.template, 'class="olimpo-podium__seat"')
    expect(li).toContain(':aria-label="item.aria || undefined"')
    expect(li).toContain(":aria-hidden=\"item.kind === 'free' ? 'true' : undefined\"")
    expect(PODIUM.template).toContain('AGORA_COPY.podiumAria')
    expect(openingTag(PODIUM.template, 'class="olimpo-podium__name"')).toContain(
      'aria-hidden="true"',
    )
    expect(openingTag(PODIUM.template, 'class="olimpo-podium__aura"')).toContain(
      'aria-hidden="true"',
    )
  })

  it('las caras son MemberAvatar marfil de los tamaños que el componente ya tiene (el que sale del modelo y 40 del grupo)', () => {
    expect(PODIUM.template.match(/<MemberAvatar/g)).toHaveLength(2)
    expect(PODIUM.template).toContain(':size="item.avatarSize"')
    expect(PODIUM.template).toContain(':size="40"')
    expect(PODIUM.template.match(/tone="ivory"/g)).toHaveLength(2)
  })

  it('el 1.º con laurel lleva el filete oscuro y quien mira, el doble aro blanco', () => {
    expect(styleBlock(PODIUM.style, '&__seat--big &__medal :deep(.member-avatar)')).toContain(
      '0 0 0 3px #5e3620',
    )
    const me = PODIUM.style.slice(PODIUM.style.indexOf('&__seat--me &__medal'))
    expect(me).toContain('0 0 0 5px rgba(255, 255, 255, 0.35)')
  })
})

describe('El modelo del podio: la regla vive en olimpo-view y no en el componente', () => {
  it('olimpoPodium no ordena y lee rank y cut del servidor', () => {
    const fn = VIEW.slice(
      VIEW.indexOf('export function olimpoPodium'),
      VIEW.indexOf('export interface OlimpoNotes'),
    )
    expect(fn).not.toContain('.sort(')
    expect(fn).toContain('board.cut.aura === first.aura')
    expect(fn).toContain('.filter((r) => r <= PODIUM_SEATS)')
  })
})

describe('OlimpoClosed: la pieza quieta no es un control', () => {
  it('sin botones, enlaces ni clicks: no se navega hacia atrás en el tiempo', () => {
    for (const forbidden of [
      '<button',
      '<a ',
      '@click',
      'role="button"',
      'role="link"',
      'href',
      'router',
      'q-btn',
    ]) {
      expect(CLOSED.template, forbidden).not.toContain(forbidden)
    }
    for (const forbidden of ['emit(', 'defineEmits', 'router', 'useAgoraStore']) {
      expect(CLOSED.script, forbidden).not.toContain(forbidden)
    }
  })

  it('es una sección nombrada por su título, que puede recibir el foco sin desplazar', () => {
    const section = openingTag(CLOSED.template, '<section')
    expect(section).toContain(':aria-labelledby="titleId"')
    const title = openingTag(CLOSED.template, '<h3')
    expect(title).toContain(':id="titleId"')
    expect(title).toContain('tabindex="-1"')
    expect(CLOSED.script).toContain('focus({ preventScroll: true })')
    expect(CLOSED.script).toContain('defineExpose({ focus })')
  })

  it('el Aura es lo único dorado, no hay azul y el movimiento está bajo prefers-reduced-motion', () => {
    expect(CLOSED.style.match(/\$pd-gold-bright/g)).toHaveLength(1)
    expect(CLOSED.style.replace(/\$pd-gold-bright/g, '')).not.toMatch(/gold/i)
    for (const blue of ['#1976d2', 'blue', '$primary', '$info'])
      expect(CLOSED.style, blue).not.toContain(blue)
    const at = CLOSED.style.indexOf(REDUCED_MOTION)
    expect(at).toBeGreaterThanOrEqual(0)
    for (const m of CLOSED.style.matchAll(/animation:/g)) expect(m.index ?? -1).toBeGreaterThan(at)
    expectNoMeasuring(CLOSED)
  })

  it('el texto de tu resultado se arma en partes y se dibuja con OlimpoRichText', () => {
    expect(CLOSED.template).toContain('<OlimpoRichText :parts="view.me" />')
  })
})

describe('OlimpoRichText: texto con partes, sin HTML crudo', () => {
  it('lo fuerte va en negrita y el Aura en dorado con chispa, todo por interpolación', () => {
    expect(RICH.template).not.toContain('v-html')
    expect(RICH.template).toContain("part.kind === 'strong'")
    expect(RICH.template).toContain("part.kind === 'aura'")
    expect(RICH.style.match(/\$pd-gold-bright/g)).toHaveLength(1)
  })
})

describe('OlimpoGate: el cartel sobre el terracota', () => {
  it('lleva el podio vacío de fondo como dibujo: escondido para el lector y sin nombres', () => {
    const deco = openingTag(GATE.template, 'class="olimpo-gate-wrap__deco"')
    expect(deco).toContain('aria-hidden="true"')
    expect(GATE.template).toContain('<OlimpoPodium :podium="emptyPodium" ghost />')
    expect(GATE.script).toContain('olimpoPodium({ rows: [], cut: null, me: null })')
  })

  it('sin azul y sin dorado (el dorado es solo Aura)', () => {
    for (const blue of ['#1976d2', 'blue', '$primary', '$info'])
      expect(GATE.style, blue).not.toContain(blue)
    expect(GATE.style).not.toMatch(/gold/i)
  })
})

describe('AgoraDetailHeader y la página del Olimpo', () => {
  it('la cabecera tiene tono terra (texto blanco) y un lugar a la derecha para la sede', () => {
    expect(HEADER.script).toContain("tone?: 'light' | 'terra'")
    expect(HEADER.template).toContain("'agora-detail-header--terra': tone === 'terra'")
    expect(HEADER.template).toContain('<slot name="end" />')
    expect(styleBlock(HEADER.style, '&--terra &__back')).toContain('color: $pd-terra-text-strong')
  })

  it('la página pone el fondo terracota con la foto y el velo, recortados en 430 px', () => {
    expect(PAGE.style).toContain('$pd-terra-page-a')
    expect(PAGE.style).toContain('$pd-terra-page-b')
    expect(PAGE.style).toContain('$pd-terra-page-c')
    expect(styleBlock(PAGE.style, '&__clip')).toContain('height: 430px')
    expect(PAGE.style).toContain("url('/agora-olimpo.webp')")
    expect(styleBlock(PAGE.style, '&__photo')).toContain(
      'filter: sepia(0.55) saturate(0.7) contrast(1.05)',
    )
    expect(PAGE.style).toContain('rgba(120, 65, 38, 0.93)')
  })

  it('el aviso del lunes pide la semana en curso y prende closedFirst si el aviso era de la pasada', () => {
    expect(PAGE.script).toContain("period: 'esta'")
    expect(PAGE.script).toContain("deepLink?.period === 'pasada'")
    expect(PAGE.script).toContain("closedFirst.value = link.period === 'pasada'")
    expect(PAGE.script).not.toContain('period: deepLink.period')
  })
})

// ── Desglose de una fila (2026-12-08) ───────────────────────────────────────

describe('OlimpoPodium: tocar un lugar abre el desglose de esa persona', () => {
  it('un lugar de una sola persona lleva un botón nativo que lo cubre; un grupo, un lugar libre y el dibujo de fondo no', () => {
    expect(PODIUM.template.match(/<button/g)).toHaveLength(1)
    const button = openingTag(PODIUM.template, 'class="olimpo-podium__open"')
    expect(button).toContain('v-if="seatTarget(item)"')
    expect(button).toContain('type="button"')
    expect(button).toContain(':aria-label="seatAria(item)"')
    expect(button).toContain('@click="onOpen(item)"')
    const at = PODIUM.script.indexOf('function seatTarget(')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = PODIUM.script.slice(at, PODIUM.script.indexOf('\n}', at))
    expect(body).toContain("if (props.ghost || item.kind !== 'seat' || !face) return null")
    expect(body).toContain('return breakdownTargetOfRow(face)')
  })

  it('solo avisa el toque (emite el destino): no pide nada', () => {
    expect(PODIUM.script).toContain('open: [target: OlimpoBreakdownTarget]')
    expect(PODIUM.script).toContain("emit('open', target)")
    expect(PODIUM.script).not.toContain('useAgoraStore')
  })

  it('el botón cubre el lugar sin moverlo: absoluto dentro de un lugar relativo, sin fondo ni borde', () => {
    const open = styleBlock(PODIUM.style, '&__open')
    expect(open).toContain('position: absolute')
    expect(open).toContain('border: 0')
    expect(open).toContain('background: none')
    expect(styleBlock(PODIUM.style, '&--tap')).toContain('position: relative')
  })
})
