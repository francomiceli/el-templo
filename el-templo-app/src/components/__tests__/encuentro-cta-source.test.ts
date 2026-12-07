import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Sketch 047: el botón de anotarse con la ficha de Aura (`EncuentroCta.vue`) y su uso en la barra de la
// página. No hay @vue/test-utils (y no se instala): se lee el .vue como texto, igual que
// `encuentro-card-source.test.ts`. La plantilla se compara con los espacios colapsados y sin comentarios.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

interface Sfc {
  template: string
  script: string
  style: string
}

function split(source: string): Sfc {
  const scriptStart = source.indexOf('<script')
  const styleStart = source.indexOf('<style')
  return {
    template: stripHtmlComments(source.slice(0, scriptStart)).replace(/\s+/g, ' '),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: stripCodeComments(source.slice(styleStart)),
  }
}

/** Texto entre la llave que abre en `openAt` y su llave de cierre. */
function braceBlock(text: string, openAt: number): string {
  const start = text.indexOf('{', openAt)
  let depth = 0
  for (let i = start; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1
    if (text[i] === '}') {
      depth -= 1
      if (depth === 0) return text.slice(start + 1, i)
    }
  }
  throw new Error('llave sin cerrar')
}

function inOrderText(text: string, parts: string[]): boolean {
  let from = 0
  for (const part of parts) {
    const at = text.indexOf(part, from)
    if (at < 0) return false
    from = at + part.length
  }
  return true
}

const CTA = split(read('../EncuentroCta.vue'))
const BAR = split(read('../EncuentroActionBar.vue'))

const MOTION_AT = CTA.style.indexOf('@media (prefers-reduced-motion: no-preference)')
const MOTION = MOTION_AT >= 0 ? braceBlock(CTA.style, MOTION_AT) : ''
/** Los estilos sin el bloque de movimiento ni los @keyframes. */
function staticStyles(): string {
  let text = CTA.style.replace(MOTION, '')
  for (;;) {
    const at = text.indexOf('@keyframes')
    if (at < 0) return text
    const body = braceBlock(text, at)
    text = text.slice(0, at) + text.slice(text.indexOf(body, at) + body.length + 1)
  }
}

function keyframes(): Array<{ name: string; body: string }> {
  const out: Array<{ name: string; body: string }> = []
  const re = /@keyframes\s+([\w-]+)/g
  for (let m = re.exec(CTA.style); m !== null; m = re.exec(CTA.style)) {
    out.push({ name: m[1] ?? '', body: braceBlock(CTA.style, m.index) })
  }
  return out
}

/** Bloque de un selector de la hoja (por ejemplo `&__tok {`). */
function rule(selector: string): string {
  const at = CTA.style.indexOf(selector)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return braceBlock(CTA.style, at)
}

describe('EncuentroCta: estructura (lectura del .vue)', () => {
  it('es un <button type="button"> nativo, no un q-btn, con @click.stop', () => {
    expect(CTA.template).toMatch(/^\s*<template>\s*<button\b[^>]*type="button"/)
    expect(CTA.template).not.toContain('<q-btn')
    expect(CTA.template).toContain('@click.stop="onClick"')
    expect(CTA.template).not.toContain(':loading')
  })

  it('el nombre accesible sale de ariaLabel y las capas decorativas van aria-hidden', () => {
    expect(CTA.template).toContain(':aria-label="ariaLabel"')
    for (const layer of [
      'enc-cta__shadow',
      'enc-cta__ring',
      'enc-cta__mat',
      'enc-cta__face',
      'enc-cta__curtain',
      'enc-cta__tokpos',
    ]) {
      const at = CTA.template.indexOf(`class="${layer}"`)
      expect(at, layer).toBeGreaterThanOrEqual(0)
      const tag = CTA.template.slice(
        CTA.template.lastIndexOf('<', at),
        CTA.template.indexOf('>', at),
      )
      expect(tag, layer).toContain('aria-hidden="true"')
    }
  })

  it('las piezas del sketch: sq > shadow, ring, body > (mat, face, curtain) y la ficha fuera del recorte', () => {
    const order = [
      'class="enc-cta__sq"',
      'class="enc-cta__shadow"',
      'class="enc-cta__ring"',
      'class="enc-cta__body"',
      'class="enc-cta__mat"',
      'class="enc-cta__face"',
      'class="enc-cta__curtain"',
      'class="enc-cta__tokpos"',
      'class="enc-cta__tokw"',
      'class="enc-cta__tok-sh"',
    ]
    let cursor = -1
    for (const part of order) {
      const at = CTA.template.indexOf(part, cursor + 1)
      expect(at, part).toBeGreaterThan(cursor)
      cursor = at
    }
    // La ficha visible está después del cierre de .body (si no, el recorte la taparía al salir por arriba).
    const bodyAt = CTA.template.indexOf('class="enc-cta__body"')
    const tokposAt = CTA.template.indexOf('class="enc-cta__tokpos"')
    const curtainAt = CTA.template.indexOf('class="enc-cta__curtain"')
    expect(tokposAt).toBeGreaterThan(curtainAt)
    const between = CTA.template.slice(
      CTA.template.lastIndexOf('<', bodyAt),
      CTA.template.lastIndexOf('<', tokposAt),
    )
    const opens = between.match(/<span\b/g) ?? []
    const closes = between.match(/<\/span\s*>/g) ?? []
    expect(opens.length, 'la .body se cierra antes de la ficha visible').toBe(closes.length)
  })

  it('sin Aura no hay anillo, ficha visible ni copia de la ficha (v-if="hasAura")', () => {
    for (const part of [
      'class="enc-cta__ring"',
      'class="enc-cta__slot"',
      'class="enc-cta__tokpos"',
    ]) {
      const at = CTA.template.indexOf(part)
      const tag = CTA.template.slice(
        CTA.template.lastIndexOf('<', at),
        CTA.template.indexOf('>', at),
      )
      expect(tag, part).toContain('v-if="hasAura"')
    }
  })

  it('la cortina dice "Sumaste" con la marca ✦N, o "Te sumaste" sin Aura', () => {
    expect(CTA.script).toContain('ENCUENTROS_COPY.joinedWithAura')
    expect(CTA.script).toContain('ENCUENTROS_COPY.joined')
    expect(CTA.template).toContain('name="check_circle"')
    expect(CTA.template).toContain('size="18px"')
    expect(CTA.template).toContain('{{ mark }}')
  })

  it('ya anotado no se puede tocar: aria-disabled y sin evento', () => {
    expect(CTA.template).toContain(`:aria-disabled="going ? 'true' : undefined"`)
    expect(CTA.script).toMatch(/phase\.value !== 'rest' \|\| props\.busy \|\| props\.going/)
  })

  it('la fase sale de nextCtaPhase y la inicial es "going ? going : rest" (abrir anotado no festeja)', () => {
    expect(CTA.script).toMatch(
      /import \{[^}]*\bnextCtaPhase\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    expect(CTA.script).toContain("ref<CtaPhase>(props.going ? 'going' : 'rest')")
    expect(CTA.script).toContain('nextCtaPhase(phase.value, event, props.going)')
  })

  it('avisa cada cambio de fase (`phase`), antes de que el toque avise `attend`', () => {
    expect(CTA.script).toContain('phase: [phase: CtaPhase]')
    const enter = CTA.script.slice(CTA.script.indexOf('function enter('))
    const body = enter.slice(0, enter.indexOf('\n}'))
    expect(inOrderText(body, ['phase.value = next', "emit('phase', next)"])).toBe(true)
  })

  it('el toque pasa a "reward" y avisa en el mismo momento; solo desde el reposo y sin pedido en curso', () => {
    const at = CTA.script.indexOf('function onClick')
    const fn = braceBlock(CTA.script, at)
    expect(fn).toContain("phase.value !== 'rest'")
    expect(fn.indexOf("dispatch('tap')")).toBeGreaterThanOrEqual(0)
    expect(fn.indexOf("dispatch('tap')")).toBeLessThan(fn.indexOf("emit('attend')"))
  })

  it('la invitación: IntersectionObserver, una vez por encuentro (Set de ids a nivel de módulo) y se desconecta', () => {
    expect(CTA.script).toContain('new IntersectionObserver(')
    expect(CTA.script).toMatch(
      /<script lang="ts">\s*[\s\S]*const invitedEncuentros = new Set<number>\(\)[\s\S]*<script setup/,
    )
    expect(CTA.script).toContain('invitedEncuentros.has(id)')
    expect(CTA.script).toContain('invitedEncuentros.add(id)')
    expect(CTA.script).toContain('observer?.disconnect()')
    expect(CTA.script).toMatch(
      /onBeforeUnmount\(\(\) => \{[\s\S]*disconnect\(\)[\s\S]*clearTimer\(\)/,
    )
    expect(CTA.script).toContain('inviteTimes(')
    // La cantidad de repeticiones va en la variable CSS --inv.
    expect(CTA.script).toContain("'--inv': inviteTimes(")
  })

  it('el botón no se achica al confirmar: recuerda la ficha hasta volver al reposo (la palabra es siempre la misma)', () => {
    expect(CTA.script).toContain('const keptAura = ref<number | null>(props.aura)')
    expect(CTA.script).toMatch(
      /const shownAura = computed\(\s*\(\) =>\s*props\.aura \?\?\s*\(phase\.value === 'rest' \? null : \(keptAura\.value \?\? \(props\.earned > 0 \? props\.earned : null\)\)\),\s*\)/,
    )
    // Con una sola palabra ("Quiero ir") no hay nada que congelar: el rótulo es la prop tal cual.
    expect(CTA.script).not.toContain('lockedLabel')
    expect(CTA.script).not.toContain('shownLabel')
    expect(CTA.template).toContain('{{ label }}')
    expect(CTA.template).toContain('+{{ shownAura }}')
    expect(CTA.template).not.toContain('{{ aura }}')
  })

  it('no mide el layout desde JavaScript', () => {
    for (const forbidden of [
      'getBoundingClientRect',
      'offsetWidth',
      'offsetHeight',
      'ResizeObserver',
    ]) {
      expect(CTA.script, forbidden).not.toContain(forbidden)
    }
  })
})

describe('EncuentroCta: movimiento (lectura del .vue)', () => {
  it('existe el bloque prefers-reduced-motion: no-preference y trae las animaciones', () => {
    expect(MOTION_AT).toBeGreaterThanOrEqual(0)
    expect(MOTION).toContain('animation:')
  })

  it('ninguna animation ni transition queda fuera de ese bloque (con movimiento reducido solo quedan las poses)', () => {
    const outside = staticStyles()
    expect(outside).not.toMatch(/\banimation\s*:/)
    expect(outside).not.toMatch(/\btransition\s*:/)
  })

  it('los @keyframes mueven solo transform y opacity', () => {
    const all = keyframes()
    expect(all.length).toBeGreaterThanOrEqual(12)
    for (const { name, body } of all) {
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1])
      expect(props.length, name).toBeGreaterThan(0)
      for (const prop of props) {
        expect(['transform', 'opacity', 'animation-timing-function'], `${name}: ${prop}`).toContain(
          prop,
        )
      }
    }
  })

  it('las transiciones tampoco tocan otra cosa que transform y opacity', () => {
    const transitions = [...MOTION.matchAll(/transition:\s*([a-z-]+)/g)].map((m) => m[1])
    expect(transitions.length).toBeGreaterThan(0)
    for (const prop of transitions) expect(['transform', 'opacity']).toContain(prop)
  })

  it('la presión es CSS (:active) de 100 ms y escala 0,97', () => {
    expect(MOTION).toContain('&--rest:active &__sq')
    expect(MOTION).toContain('transform: scale(0.97)')
    expect(MOTION).toContain('transition: transform 100ms ease-out')
    expect(MOTION).toContain('transform: translateY(-3px) scale(1.06)')
  })

  it('tiempos de la recompensa: rebote 400, anillo 520, ficha 340 a los 40, cortina 260 a los 200, marca 240 a los 560, chispa 450 a los 780', () => {
    for (const part of [
      'enc-cta-bump 400ms cubic-bezier(0.2, 1.3, 0.4, 1) both',
      'enc-cta-ring 520ms ease-out both',
      'enc-cta-take 340ms cubic-bezier(0.3, 0, 0.6, 1) 40ms both',
      'enc-cta-curtain-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1) 200ms both',
      'enc-cta-fade-out 220ms linear 200ms both',
      'enc-cta-roll-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1) 560ms both',
      'enc-cta-twinkle 450ms cubic-bezier(0.3, 1.6, 0.5, 1) 780ms both',
    ]) {
      expect(MOTION, part).toContain(part)
    }
  })

  it('tiempos de la baja: marca 240, cortina 220 a los 240, sombra 220 a los 240, ficha 240 a los 300', () => {
    for (const part of [
      'enc-cta-drop 240ms cubic-bezier(0.5, 0, 0.8, 0.4) both',
      'enc-cta-curtain-out 220ms cubic-bezier(0.5, 0, 0.8, 0.4) 240ms both',
      'enc-cta-fade-in 220ms linear 240ms both',
      'enc-cta-back 240ms cubic-bezier(0.2, 0.8, 0.2, 1) 300ms both',
    ]) {
      expect(MOTION, part).toContain(part)
    }
  })

  it('invitación: ciclo de 5 s con 1.200 ms de espera y --inv repeticiones; el reflejo, el saltito y la chispa', () => {
    for (const part of [
      'enc-cta-hop 5s linear 1200ms var(--inv)',
      'enc-cta-hop-sh 5s linear 1200ms var(--inv)',
      'enc-cta-twinkle-slow 5s linear 1200ms var(--inv)',
      'enc-cta-sheen 5s linear 1200ms var(--inv)',
    ]) {
      expect(MOTION, part).toContain(part)
    }
  })

  it('intensidad según --n: rebote 1,012 + 0,008·n y anillo 0,2 + 0,15·n; ancho: 1,035', () => {
    expect(CTA.style).toContain('--bump: calc(1.012 + 0.008 * var(--n))')
    expect(CTA.style).toContain('--ro: calc(0.2 + 0.15 * var(--n))')
    expect(CTA.style).toContain('--rsx: 1.035')
    expect(CTA.style).toContain('--rsx: 1.08')
  })

  it('el retraso es el número a secas: sin calc(Xms - var(--t)) ni animation-play-state del sketch', () => {
    expect(CTA.style).not.toContain('--t)')
    expect(CTA.style).not.toContain('--ps')
    expect(CTA.style).not.toContain('animation-play-state')
  })
})

describe('EncuentroCta: valores de estilo del sketch (lectura del .vue)', () => {
  it('botón: 96 px de ancho mínimo, 44 de alto mínimo (48 ancho), radio 10, Geologica 600 15 px', () => {
    const root = rule('.enc-cta {')
    expect(root).toContain('min-width: 96px')
    expect(root).toContain('min-height: 44px')
    expect(root).toContain('border-radius: 10px')
    expect(root).toContain("font-family: 'Geologica', sans-serif")
    expect(root).toContain('font-weight: 600')
    expect(root).toContain('font-size: 15px')
    expect(root).toContain('letter-spacing: 0.3px')
    expect(rule('&--wide {')).toContain('min-height: 48px')
    expect(root).toContain('outline: 2px solid $pd-terra-ink')
    expect(root).toContain('outline-offset: 3px')
  })

  it('fondo del degradé de pd-cta, sin el destello ::after de pd-cta', () => {
    const mat = rule('&__mat {')
    expect(mat).toContain('linear-gradient(135deg, $pd-btn-a, $pd-btn-b)')
    expect(mat).toContain('inset 0 1px 0 rgba(255, 255, 255, 0.18)')
    expect(CTA.style).not.toContain('@include pd-cta')
    expect(CTA.style).not.toContain('pd-sheen')
    expect(rule('&__shadow {')).toContain('box-shadow: 0 4px 14px rgba(126, 69, 41, 0.45)')
  })

  it('relleno de la cara: 0 5px 0 18px y 12 px entre palabra y ficha (ancho: 7 px a la derecha)', () => {
    const face = rule('&__face {')
    expect(face).toContain('padding: 0 5px 0 18px')
    expect(face).toContain('gap: 12px')
    expect(CTA.style).toMatch(/&--wide &__face \{[^}]*padding-right: 7px/)
    expect(CTA.style).toMatch(/&--wide &__tokpos \{[^}]*right: 7px/)
    expect(rule('&__tokpos {')).toContain('right: 5px')
  })

  it('ficha: 34 px mínimo, relleno 0 10 px, radio 8, marfil, filete dorado y sombra suave', () => {
    const tok = rule('&__tok {')
    expect(tok).toContain('min-height: 34px')
    expect(tok).toContain('padding: 0 10px')
    expect(tok).toContain('border-radius: 8px')
    expect(tok).toContain('linear-gradient(180deg, $pd-aura-ivory-a, $pd-gold-tint)')
    expect(tok).toContain('inset 0 0 0 1.5px $fillet')
    expect(tok).toContain('0 1px 2px rgba(58, 26, 8, 0.4)')
    expect(CTA.style).toContain('$fillet: #d9bf74')
    // Sin aro oscuro alrededor.
    expect(tok).not.toMatch(/0 0 0 [2-9]px/)
  })

  it('número de la ficha: Montserrat 800 19 px en $pd-aura-deep; chispa al 72 % en $pd-aura-spark', () => {
    const tok = rule('&__tok {')
    expect(tok).toContain("font-family: 'Montserrat', sans-serif")
    expect(tok).toContain('font-weight: 800')
    expect(tok).toContain('font-size: 19px')
    expect(tok).toContain('color: $pd-aura-deep')
    const spark = rule('&__spark {')
    expect(spark).toContain('font-size: 0.72em')
    expect(spark).toContain('color: $pd-aura-spark')
  })

  it('sombra de la ficha levantada, reflejo y anillo', () => {
    expect(rule('&__tok-sh {')).toContain('box-shadow: 0 4px 7px rgba(38, 16, 4, 0.55)')
    expect(rule('&__tok-sheen {')).toMatch(
      /linear-gradient\(\s*100deg,\s*transparent calc\(50% - 9px\),\s*rgba\(212, 180, 106, 0\.5\) 50%,\s*transparent calc\(50% \+ 9px\)\s*\)/,
    )
    const ring = rule('&__ring {')
    expect(ring).toContain('border: 2px solid $pd-gold')
    expect(ring).toContain('border-radius: 10px')
    expect(ring).toContain('opacity: 0')
  })

  it('cortina salvia: tinte y texto de $pd-sage, 14 px, ícono de 18 px, relleno 0 14px, separación 8 px', () => {
    expect(rule('&__curtain {')).toContain('background: $pd-sage-tint')
    const vas = rule('&__vas {')
    expect(vas).toContain('color: $pd-sage')
    expect(vas).toContain('font-size: 14px')
    expect(vas).toContain('padding: 0 14px')
    expect(vas).toContain('gap: 8px')
  })

  it('marca ganada: Montserrat 800 13 px en $pd-gold-ink', () => {
    const earn = rule('&__earn {')
    expect(earn).toContain('font-weight: 800')
    expect(earn).toContain('font-size: 13px')
    expect(earn).toContain('color: $pd-gold-ink')
  })

  it('poses quietas: anotado apaga el fondo y la cara; reward y going dejan la cortina abajo y la ficha en 0', () => {
    const outside = staticStyles()
    expect(outside).toMatch(/&--going &__mat,\s*&--going &__face \{\s*opacity: 0/)
    expect(outside).toMatch(/&--reward &__tokw,\s*&--going &__tokw \{\s*opacity: 0/)
    expect(outside).toMatch(/&--reward &__shadow,\s*&--going &__shadow \{\s*opacity: 0/)
    expect(outside).toMatch(/&--reward &__curtain,\s*&--going &__curtain \{\s*transform: none/)
  })

  it('usa solo tokens de la app (más el filete y el brillo del anillo) y ningún azul', () => {
    expect(CTA.style).not.toMatch(/blue|azul/i)
    const hexes = CTA.style.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
    expect(hexes.filter((hex) => !['#fff', '#d9bf74'].includes(hex.toLowerCase()))).toEqual([])
  })
})

describe('EncuentroActionBar: el botón compartido entre asisto y vas (lectura del .vue)', () => {
  it('asisto y vas son UN solo EncuentroAttend ancho (no dos ramas que se desmontan)', () => {
    expect(BAR.template.match(/<EncuentroAttend\b/g) ?? []).toHaveLength(1)
    expect(BAR.template).not.toMatch(/<EncuentroCta\b/)
    const at = BAR.template.indexOf('<EncuentroAttend')
    const tag = BAR.template.slice(at, BAR.template.indexOf('/>', at))
    expect(BAR.template.slice(BAR.template.lastIndexOf('<template', at), at)).toContain(
      `v-if="state === 'asisto' || state === 'vas'"`,
    )
    expect(tag).toMatch(/\bwide\b/)
    expect(tag).toContain(':label="goingWord"')
    expect(tag).toContain(':going="state === \'vas\'"')
    expect(tag).not.toMatch(/\binvite\b/)
    expect(tag).not.toContain('loading')
  })

  it('sin la nota de Aura (H15) y el enlace "Darme de baja" va centrado debajo, en vas', () => {
    expect(BAR.template).not.toContain('auraNote')
    expect(BAR.template).toContain(`v-if="state === 'vas' && canLeave"`)
    expect(BAR.template).toContain('{{ ENCUENTROS_COPY.leave }}')
    expect(BAR.template).toContain('class="enc-bar__leave"')
    const leave = BAR.style.slice(BAR.style.indexOf('&__leave {'))
    expect(leave.slice(0, leave.indexOf('}'))).toContain('justify-content: center')
  })

  it('la pastilla vieja de "En lista" ya no existe; "Lista de espera" y "Reservar" siguen con su q-btn', () => {
    expect(BAR.template).not.toContain('ENCUENTROS_COPY.going')
    expect(BAR.template).toContain('ENCUENTROS_COPY.waitlistPage')
    expect(BAR.template).toContain(':loading="busy"')
    expect(BAR.template).toContain('ENCUENTROS_COPY.reserve')
  })

  it('el número de la ficha sale de asistoAuraBackdrop y el nombre accesible de attendAriaLabel', () => {
    expect(BAR.script).toContain('asistoAuraBackdrop(props.encuentro)')
    expect(BAR.script).toContain('attendAriaLabel(props.encuentro, props.state)')
  })

  it('la palabra del botón sale de attendButtonLabel (el texto del admin o "Quiero ir"), no de un texto fijo', () => {
    expect(BAR.script).toContain('attendButtonLabel(props.encuentro)')
    expect(BAR.script).toMatch(
      /import \{[^}]*\battendButtonLabel\b[^}]*\} from 'src\/utils\/encuentro-view'/,
    )
    expect(BAR.template).not.toContain(':label="ENCUENTROS_COPY.attend"')
  })

  it('el botón del enlace en el lugar de "Quiero ir" sale de replacesGoingLinkButton y se le pasa a EncuentroAttend', () => {
    expect(BAR.script).toContain('replacesGoingLinkButton(props.encuentro, props.state)')
    expect(BAR.template).toContain(':replaces-link="replacesLink"')
  })
})

describe('EncuentroCta: el botón del enlace en el lugar de "Quiero ir" (lectura del .vue)', () => {
  const onClick = (): string => {
    const at = CTA.script.indexOf('function onClick(')
    expect(at, 'no se encontró onClick').toBeGreaterThanOrEqual(0)
    return braceBlock(CTA.script, at)
  }

  it('recibe `link` (null por defecto) y no habla con la API', () => {
    expect(CTA.script).toContain('link?: EncuentroLink | null')
    expect(CTA.script).toMatch(/withDefaults\([\s\S]*?link: null[\s\S]*?\)/)
    expect(CTA.script).not.toMatch(/\bapi\b|useEncuentros|fetch\(/)
  })

  it('al tocar abre el enlace en el MISMO gesto, antes de pedir la inscripción y sin esperar nada', () => {
    const body = onClick()
    expect(
      inOrderText(body, [
        'props.busy',
        'openExternal(props.link.url)',
        "dispatch('tap')",
        "emit('attend')",
      ]),
    ).toBe(true)
    // Sincrónico: ni `await` ni promesas ni temporizadores entre el toque y la apertura.
    expect(CTA.script).not.toMatch(/\basync\b|\bawait\b|\.then\(/)
    expect(body).not.toMatch(/setTimeout|nextTick/)
    expect(CTA.script).toMatch(/import \{ openExternal \} from 'src\/utils\/open-external'/)
    expect(CTA.script).not.toContain('window.open')
  })

  it('con el botón ocupado, ya anotado o fuera del reposo no abre nada (el guard va primero)', () => {
    const body = onClick()
    expect(body.indexOf("phase.value !== 'rest'")).toBeLessThan(body.indexOf('openExternal'))
    expect(body.indexOf('props.going')).toBeLessThan(body.indexOf('openExternal'))
    // Sin `link` no se abre nada: el botón "Quiero ir" de siempre.
    expect(body).toContain('if (props.link !== null) openExternal')
  })

  it('se viste de claro u oscuro según link.premium, y suma el ícono de enlace externo', () => {
    expect(CTA.template).toContain("'enc-cta--link': shownLink !== null")
    expect(CTA.template).toContain(
      "'enc-cta--link-light': shownLink !== null && !shownLink.premium",
    )
    expect(CTA.template).toContain(
      "'enc-cta--link-premium': shownLink !== null && shownLink.premium",
    )
    expect(CTA.template).toContain('v-if="shownLink"')
    expect(CTA.template).toContain('name="open_in_new"')
    expect(CTA.template).toContain('{{ label }}')
  })

  it('el aspecto se recuerda durante la confirmación y la baja, y se suelta en el reposo (como la ficha)', () => {
    expect(CTA.script).toContain('const keptLink = ref<EncuentroLink | null>(props.link)')
    expect(CTA.script).toContain(
      "const shownLink = computed(() => props.link ?? (phase.value === 'rest' ? null : keptLink.value))",
    )
  })

  it('la ficha de Aura y la cortina "Sumaste" son las mismas: no hay otra ficha para el enlace', () => {
    expect(CTA.template.match(/enc-cta__tokpos/g)).toHaveLength(1)
    expect(CTA.template.match(/enc-cta__curtain/g)).toHaveLength(1)
    expect(CTA.template).toContain('+{{ shownAura }}')
  })

  it('claro: fondo blanco con borde terracota; oscuro: superficie oscura con el degradé del marco', () => {
    const light = CTA.style.slice(CTA.style.indexOf('&--link-light &__mat'))
    expect(braceBlock(light, 0)).toContain('background: #fff')
    expect(braceBlock(light, 0)).toContain('border: 1.5px solid $pd-terra-ink')
    // El borde lleva el radio del cuerpo: si no, el recorte redondeado se come las esquinas.
    expect(braceBlock(light, 0)).toContain('border-radius: 10px')
    const premium = CTA.style.slice(CTA.style.indexOf('&--link-premium &__mat'))
    const body = braceBlock(premium, 0)
    expect(body).toContain('linear-gradient($pd-surface, $pd-surface) padding-box')
    expect(body).toContain('$pd-dark-border-sheen border-box')
    expect(body).toContain('border-radius: 10px')
  })

  it('el texto largo se corta con puntos suspensivos y el botón no se pasa del lugar que le toca', () => {
    expect(braceBlock(CTA.style, CTA.style.indexOf('&__lbl-text {'))).toContain(
      'text-overflow: ellipsis',
    )
    const link = braceBlock(CTA.style, CTA.style.indexOf('&--link {'))
    expect(link).toContain('max-width: 100%')
    expect(link).toContain('min-width: 0')
  })

  it('también el botón de anotarse con un texto propio largo se achica y corta con puntos suspensivos', () => {
    const whole = braceBlock(CTA.style, CTA.style.indexOf('.enc-cta {'))
    const base = whole.slice(0, whole.indexOf('&:focus-visible'))
    expect(base).toContain('flex: 0 1 auto')
    expect(base).toContain('max-width: 100%')
    expect(braceBlock(CTA.style, CTA.style.indexOf('&__sq {'))).toContain('min-width: 0')
    expect(braceBlock(CTA.style, CTA.style.indexOf('&__face {'))).toContain('min-width: 0')
  })
})
