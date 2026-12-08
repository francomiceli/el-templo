import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 221 (plan 18, COM-01 a COM-05, D-06 a D-18): la lista del Olimpo, la fila propia, los carteles y el panel
// que los conecta con el store. No hay @vue/test-utils: se leen los .vue como texto. La plantilla se compara
// con los espacios colapsados y sin comentarios.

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

const BOARD = split(read('../OlimpoBoard.vue'))
const GATE = split(read('../OlimpoGate.vue'))
const PANEL = split(read('../OlimpoPanel.vue'))
const PAGE = split(read('../../pages/AgoraOlimpoPage.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Bloque de estilos de un selector: desde `selector {` hasta la primera llave que cierra, con espacios colapsados. */
function styleBlock(style: string, selector: string): string {
  const at = style.indexOf(`${selector} {`)
  expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
  return style.slice(at, style.indexOf('}', at)).replace(/\s+/g, ' ')
}

/** Cuerpo de una función del script, desde su firma hasta la llave que la cierra en la columna 0. */
function fnBody(script: string, signature: string): string {
  const at = script.indexOf(signature)
  expect(at, `no se encontró ${signature}`).toBeGreaterThanOrEqual(0)
  return script.slice(at, script.indexOf('\n}', at))
}

const MEASURING = ['getBoundingClientRect', 'offsetWidth', 'offsetHeight', 'ResizeObserver']

function expectNoMeasuring(sfc: Sfc): void {
  for (const forbidden of MEASURING) {
    expect(sfc.script, forbidden).not.toContain(forbidden)
    expect(sfc.template, forbidden).not.toContain(forbidden)
  }
}

function expectNoMotion(sfc: Sfc): void {
  for (const forbidden of ['transition:', 'animation:', '@keyframes']) {
    expect(sfc.style, forbidden).not.toContain(forbidden)
  }
}

describe('OlimpoBoard: la lista (D-06 a D-08, D-14, D-15)', () => {
  it('es una lista no numerada con nombre y filas con su aria, lo visible oculto', () => {
    expect(BOARD.template).not.toContain('<ol')
    const ul = openingTag(BOARD.template, '<ul')
    expect(ul).toContain('role="list"')
    expect(ul).toContain(':aria-label="listLabel"')
    const li = openingTag(BOARD.template, 'v-for="(row, index) in rows"')
    expect(li.startsWith('<li')).toBe(true)
    expect(li).toContain(':aria-label="row.aria"')
    expect(BOARD.template).toContain('<span class="olimpo-row__inner" aria-hidden="true">')
  })

  it('las filas salen de un v-for sobre rows y usan MemberAvatar de 40', () => {
    expect(BOARD.template).toContain('<MemberAvatar')
    expect(BOARD.template.match(/:size="40"/g)?.length).toBeGreaterThanOrEqual(2)
    expect(BOARD.template).toContain('{{ row.rankLabel }}')
    expect(BOARD.template).toContain('{{ row.name }}')
    expect(BOARD.template).toContain('{{ row.auraText }}')
  })

  // 2026-12-08 (pedido de Franco): tocar una fila abre el desglose de su Aura. Reemplaza a "las filas no se tocan"
  // de la fase 221: ahora cada fila lleva UN botón nativo que la cubre, y solo si el servidor mandó su clave.
  it('desglose: cada fila lleva un solo botón nativo que la cubre, solo si trae su clave', () => {
    const rows = BOARD.template.slice(
      BOARD.template.indexOf('<ul'),
      BOARD.template.indexOf('</ul>'),
    )
    expect(rows.match(/<button/g)).toHaveLength(2)
    expect(rows.match(/class="olimpo-row__open"/g)).toHaveLength(2)
    const rowButton = openingTag(rows, '@click="onOpenRow(row)"')
    expect(rowButton).toContain('v-if="row.ref"')
    expect(rowButton).toContain('type="button"')
    expect(rowButton).toContain(':aria-label="breakdownButtonAria(row)"')
    const meButton = openingTag(rows, '@click="onOpenMe"')
    expect(meButton).toContain('v-if="ownRow.ref"')
    expect(meButton).toContain('type="button"')
    expect(meButton).toContain(':aria-label="AGORA_COPY.breakdownMineAria"')
    // Sigue sin roles inventados ni tabindex: el botón nativo alcanza.
    for (const forbidden of ['role="button"', 'role="link"', 'tabindex']) {
      expect(rows, forbidden).not.toContain(forbidden)
    }
  })

  it('desglose: el botón no cambia el dibujo de la fila (cubre la fila, sin fondo ni borde)', () => {
    expect(styleBlock(BOARD.style, '.olimpo-row')).toContain('position: relative')
    const open = styleBlock(BOARD.style, '&__open')
    expect(open).toContain('position: absolute')
    expect(open).toContain('inset: 0')
    expect(open).toContain('border: 0')
    expect(open).toContain('background: none')
  })

  it('desglose: la lista solo avisa qué fila se tocó (emite el destino); no pide nada ni guarda estado', () => {
    expect(BOARD.script).toContain('open: [target: OlimpoBreakdownTarget]')
    expect(fnBody(BOARD.script, 'function onOpenRow(')).toContain("emit('open', target)")
    expect(fnBody(BOARD.script, 'function onOpenMe(')).toContain("emit('open', target)")
    expect(BOARD.script).not.toContain('useAgoraStore')
    expect(BOARD.script).not.toContain('api.')
  })

  it('la línea del corte va una sola vez y solo si hay cutLine', () => {
    expect(BOARD.template.match(/\{\{ cutLine \}\}/g)?.length).toBe(1)
    const tag = openingTag(BOARD.template, 'class="olimpo-cut"')
    expect(tag).toContain('v-if="cutLine"')
  })

  it('tu fila va DENTRO de la lista, al final y solo con showMe: nada pegado abajo (UAT 2026-12-02)', () => {
    expect(BOARD.template).not.toContain('q-page-sticky')
    const own = openingTag(BOARD.template, 'olimpo-row--own')
    expect(own.startsWith('<li')).toBe(true)
    expect(own).toContain('v-if="ownRow"')
    expect(own).toContain(':aria-label="ownRow.aria"')
    const at = BOARD.template.indexOf('olimpo-row--own')
    expect(at).toBeGreaterThan(BOARD.template.indexOf('class="olimpo-cut"'))
    expect(at).toBeLessThan(BOARD.template.indexOf('</ul>'))
    expect(BOARD.script).toContain("props.state === 'board' || props.state === 'empty'")
    expect(BOARD.script).toContain('props.me && props.showMe')
    // Con la lista vacía (estado 'empty') la superficie se dibuja igual para alojar tu fila.
    expect(openingTag(BOARD.template, 'class="olimpo-board__surface"')).toContain('|| ownRow')
  })

  it('tu fila dice la distancia al puesto de arriba y no deja relleno para una ficha flotante', () => {
    expect(BOARD.script).toContain('own.gapText')
    expect(BOARD.template).toContain('{{ ownRowSub }}')
    expect(BOARD.template).not.toContain('olimpo-board--with-me')
    expect(BOARD.style).not.toContain('padding-bottom: 88px')
  })

  it('los tres estados están en la plantilla y la lista vacía ya no tiene enlace al período pasado', () => {
    expect(BOARD.template).toContain('aria-busy="true"')
    expect(BOARD.template).toContain('{{ AGORA_COPY.olimpoLoading }}')
    const alert = openingTag(BOARD.template, 'role="alert"')
    expect(alert).toContain('olimpo-board__state')
    expect(BOARD.template).toContain('{{ AGORA_COPY.olimpoLoadError }}')
    expect(BOARD.template).toContain('{{ ENCUENTROS_COPY.retry }}')
    expect(BOARD.script).toContain('retry: []')
    expect(BOARD.script).not.toContain('see-last-week')
    expect(BOARD.template).not.toContain('see-last-week')
    expect(BOARD.template).toContain("state === 'empty'")
    expect(BOARD.template).toContain('<OlimpoRichText :parts="empty.body" />')
  })

  it('con la lista vacía la fila propia se sigue dibujando', () => {
    expect(BOARD.script).toContain("props.state === 'board' || props.state === 'empty'")
  })

  it('estilos: tu fila al final con su línea, la fila resaltada, atenuado, primero y alto de fila', () => {
    expect(styleBlock(BOARD.style, '.olimpo-row--own')).toContain(
      'border-top: 1px solid rgba(246, 220, 192, 0.14)',
    )
    const mine = styleBlock(BOARD.style, '&--me')
    expect(mine).toContain('background: rgba(246, 236, 221, 0.12)')
    expect(mine).toContain('box-shadow: inset 3px 0 0 $pd-terra-btn-bg')
    const first = styleBlock(BOARD.style, '&--first .olimpo-row__rank')
    expect(first).toContain('font-size: 18px')
    expect(styleBlock(BOARD.style, '.olimpo-row')).toContain('min-height: 54px')
    expect(styleBlock(BOARD.style, '&__surface')).toContain('background: rgba(48, 22, 9, 0.42)')
  })

  it('el dorado es solo el Aura (la lista, también en tu fila); sin azul', () => {
    expect(styleBlock(BOARD.style, '&__aura')).toContain('color: $pd-gold-bright')
    expect(BOARD.style.match(/\$pd-gold-bright/g)).toHaveLength(1)
    expect(BOARD.style.replace(/\$pd-gold-bright/g, '')).not.toMatch(/gold/i)
    expect(styleBlock(BOARD.style, '&__aura')).not.toContain('$pd-aura-deep')
    for (const blue of ['#1976d2', 'blue', '$primary', '$info'])
      expect(BOARD.style, blue).not.toContain(blue)
  })

  it('no mide, no se mueve, no ordena y no habla con el store ni la API', () => {
    expectNoMeasuring(BOARD)
    expectNoMotion(BOARD)
    for (const forbidden of ['sort(', 'useAgoraStore', 'api.']) {
      expect(BOARD.script, forbidden).not.toContain(forbidden)
      expect(BOARD.template, forbidden).not.toContain(forbidden)
    }
  })
})

describe('OlimpoGate: los carteles (D-17)', () => {
  it('es una sección con su título h3', () => {
    const section = openingTag(GATE.template, '<section')
    expect(section).toContain(':aria-labelledby="titleId"')
    const h3 = openingTag(GATE.template, '<h3')
    expect(h3).toContain(':id="titleId"')
    expect(GATE.template).toContain('{{ view.title }}')
    expect(GATE.template).toContain('{{ view.body }}')
  })

  it('el botón solo existe con una acción y la emite', () => {
    const button = openingTag(GATE.template, '<button')
    expect(button).toContain('v-if="view.action"')
    expect(button).toContain('type="button"')
    expect(GATE.script).toContain("go: [action: 'perfil' | 'planes']")
    expect(GATE.template).toContain('onGo')
  })

  it('no tiene interruptor ni frases que señalen a quien no participa', () => {
    expect(GATE.template).not.toContain('q-toggle')
    for (const phrase of ['eligieron aparecer', 'te ocultaste', 'ocult']) {
      expect(GATE.template.toLowerCase(), phrase).not.toContain(phrase)
      expect(GATE.script.toLowerCase(), phrase).not.toContain(phrase)
    }
    expectNoMeasuring(GATE)
    expectNoMotion(GATE)
    expect(GATE.script).not.toContain('useAgoraStore')
  })
})

describe('OlimpoPanel: el panel conectado al store (D-28, D-29)', () => {
  it('el título es un h2 con id y tabindex -1 que existe solo para el lector de pantalla (sketch 051)', () => {
    const h2 = openingTag(PANEL.template, '<h2')
    expect(h2).toContain('id="agora-olimpo"')
    expect(h2).toContain('tabindex="-1"')
    expect(h2).toContain('class="olimpo-panel__sr"')
    expect(PANEL.template).toContain('{{ AGORA_COPY.olimpoTitle }}')
    expect(PANEL.template.match(/<h2/g)).toHaveLength(1)
    const sr = styleBlock(PANEL.style, '&__sr')
    expect(sr).toContain('position: absolute')
    expect(sr).toContain('clip: rect(0, 0, 0, 0)')
    expect(PANEL.script).toContain('defineExpose({ focusTitle })')
  })

  it('al montar pide con lo que trae `initial` y NO reinicia el store (lo reinicia la portada, sketch 048)', () => {
    const mounted = PANEL.script.slice(PANEL.script.indexOf('onMounted('))
    const body = mounted.slice(0, mounted.indexOf('\n})'))
    expect(body).toContain('store.loadOlimpo(props.initial ?? undefined)')
    expect(body).not.toContain('resetOlimpo(')
  })

  it('declara la prop `initial` (por defecto null) y `closedFirst` (por defecto false), del aviso del lunes', () => {
    expect(PANEL.script).toContain('initial?: Partial<OlimpoSelection> | null')
    expect(PANEL.script).toContain('closedFirst?: boolean')
    expect(PANEL.script).toMatch(/withDefaults\([\s\S]*initial: null, closedFirst: false/)
  })

  it('hay UNA sola llamada de carga inicial al montar', () => {
    const mounted = PANEL.script.slice(PANEL.script.indexOf('onMounted('))
    const body = mounted.slice(0, mounted.indexOf('\n})'))
    expect(body.match(/store\.loadOlimpo\(/g) ?? []).toHaveLength(1)
  })

  it('el foco no desplaza la pantalla (el desplazamiento lo hace la página) y va primero a la pieza quieta', () => {
    expect(PANEL.script).toContain('focus({ preventScroll: true })')
    const focus = fnBody(PANEL.script, 'function focusTitle')
    expect(focus.indexOf('closedRef.value.focus()')).toBeGreaterThanOrEqual(0)
    expect(focus.indexOf('closedRef.value.focus()')).toBeLessThan(
      focus.indexOf('titleRef.value?.focus'),
    )
  })

  it('cada selector pide la tabla del cruce nuevo en el período en curso, sin flechas', () => {
    expect(PANEL.script).toContain("store.loadOlimpo({ table: target.key, period: 'esta' })")
    expect(PANEL.script).toContain("store.loadOlimpo({ table: key, period: 'esta' })")
    expect(PANEL.script).toContain('olimpoAxesTable(axes.value, measure, kind)')
    expect(PANEL.template).toContain('@select-measure="onMeasure"')
    expect(PANEL.template).toContain('@select-kind="onKind"')
    expect(PANEL.template).toContain('@select="onTable"')
    // La sede la elige el botón de la página, no el panel.
    expect(PANEL.script).not.toContain('onScope')
    expect(PANEL.template).not.toContain('<OlimpoScopes')
  })

  it('el cartel y los controles están en ramas distintas del mismo v-if', () => {
    const gate = openingTag(PANEL.template, '<OlimpoGate')
    expect(gate).toContain('v-if="gateView"')
    expect(PANEL.template).toContain('<template v-else>')
    const gateAt = PANEL.template.indexOf('<OlimpoGate')
    const elseAt = PANEL.template.indexOf('<template v-else>')
    expect(gateAt).toBeLessThan(elseAt)
    for (const control of [
      '<OlimpoAxes',
      '<OlimpoTables',
      '<OlimpoRuleTip',
      '<OlimpoClosed',
      '<OlimpoPodium',
      '<OlimpoBoard',
    ]) {
      expect(PANEL.template.indexOf(control), control).toBeGreaterThan(elseAt)
    }
  })

  it('el motivo sale de access.reason y no se deduce del perfil', () => {
    expect(PANEL.script).toContain('access.canSee')
    expect(PANEL.script).toContain('olimpoGateView(')
    expect(PANEL.script).toContain('access.reason')
    for (const forbidden of ['communityConsent', 'communityAllowed', 'planStatus']) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
      expect(PANEL.template, forbidden).not.toContain(forbidden)
    }
  })

  it('el cartel lleva a Perfil o a Planes', () => {
    // A dónde lleva cada botón lo decide `olimpoGateRoute` (lo comparte la portada): se prueba en olimpo-view.
    expect(PANEL.script).toContain('router.push(olimpoGateRoute(action))')
  })

  it('los selectores van antes de la bajada y estas antes que la pieza quieta, el podio y la lista', () => {
    const order = [
      '<OlimpoAxes',
      '<OlimpoRuleTip',
      '<OlimpoClosed',
      '<OlimpoPodium',
      '<OlimpoBoard',
    ]
    const at = order.map((tag) => PANEL.template.indexOf(tag))
    expect(at.every((n) => n >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('con grilla, el bloque de abajo es una región con el nombre de la tabla; con el respaldo, el tabpanel de siempre', () => {
    const body = openingTag(PANEL.template, ':id="PANEL_ID"')
    expect(body).toContain(":role=\"axes ? 'region' : 'tabpanel'\"")
    expect(body).toContain(':aria-label="axes ? table.name : undefined"')
    expect(body).toContain(':aria-labelledby="axes ? undefined : `olimpo-tab-${table.key}`"')
    expect(PANEL.template).toContain(':panel-id="PANEL_ID"')
  })

  it('anuncia la combinación con un status solo para lector de pantalla', () => {
    const status = openingTag(PANEL.template, 'role="status"')
    expect(status).toContain('role="status"')
    expect(PANEL.script).toContain('boardAnnounceText(')
    expect(PANEL.template).toContain('{{ announce }}')
  })

  it('el globo de la regla se cierra con la combinación elegida y recibe el renglón del tiempo', () => {
    const tip = openingTag(PANEL.template, '<OlimpoRuleTip')
    expect(tip).toContain(':close-key="comboKey"')
    expect(PANEL.script).toContain('olimpoComboKey(')
    expect(tip).toContain(':period-kind="table.period"')
    expect(tip).toContain(':when-label="when.label"')
    expect(tip).toContain(':when-closes="when.closes"')
    expect(PANEL.script).toContain('olimpoWhenView(')
  })

  it('Reintentar vuelve a pedir la combinación actual y no hay enlace a la semana pasada', () => {
    expect(PANEL.template).toContain('@retry="onRetry"')
    expect(PANEL.script).toContain('store.loadOlimpo()')
    expect(PANEL.template).not.toContain('see-last-week')
    expect(PANEL.script).not.toContain("store.loadOlimpo({ period: 'pasada' })")
  })

  it('la lista cerrada se pide solo con el aviso o con la lista de ahora vacía, sin tocar la selección', () => {
    expect(PANEL.script).toContain('store.loadClosedBoard()')
    expect(PANEL.script).toContain("noticeActive.value || boardState.value === 'empty'")
    expect(PANEL.script).toContain('showClosedPiece(')
    expect(PANEL.script).toContain('olimpoClosedKey(selection.value)')
    const piece = openingTag(PANEL.template, '<OlimpoClosed')
    expect(piece).toContain('v-if="closedView"')
  })

  it('la pieza quieta del aviso vale solo en la combinación que pidió el aviso', () => {
    const notice = PANEL.script.slice(PANEL.script.indexOf('const noticeActive'))
    const body = notice.slice(0, notice.indexOf('\n})'))
    expect(body).toContain('props.closedFirst')
    expect(body).toContain('initial.table === sel.table')
    expect(body).toContain('initial.scope === sel.scope')
  })

  it('D-29: el tipo de período sale de la tabla elegida y solo se pasa', () => {
    expect(PANEL.script).toContain('store.olimpoMeta')
    expect(PANEL.template).toContain(':period-kind="table.period"')
    expect(PANEL.script).toContain('olimpoMeView(data.me, current.period, sel.period)')
    expect(PANEL.script).toContain('store.olimpoPeriods[')
    // El panel no escribe ningún nombre de tabla ni de período: llegan del servidor.
    for (const forbidden of ["'semana'", "'recibida'", "'mes'", "'week'", "'month'"]) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
      expect(PANEL.template, forbidden).not.toContain(forbidden)
    }
  })

  it('tu fila de abajo solo aparece si no estás ya en el podio ni en la lista (se mira la lista completa)', () => {
    expect(PANEL.script).toContain('showMe: showOwnRow(meView, allRows.value)')
    expect(PANEL.script).toContain('allRows.value.slice(podium.value.listFrom)')
  })

  it('no mide, no se mueve, no ordena ni compara Aura', () => {
    expectNoMeasuring(PANEL)
    expectNoMotion(PANEL)
    expect(PANEL.script).not.toContain('sort(')
    for (const forbidden of ['.aura >', '.aura <', '.aura ===']) {
      expect(PANEL.script, forbidden).not.toContain(forbidden)
    }
  })

  it('la pantalla del Olimpo monta el panel debajo del botón que vuelve a la portada, con la sede a la derecha', () => {
    expect(PAGE.template).toContain(
      '<OlimpoPanel ref="olimpoPanel" :initial="initial" :closed-first="closedFirst" />',
    )
    expect(PAGE.template).toContain('<AgoraDetailHeader tone="terra">')
    expect(PAGE.template).toContain(
      '<OlimpoScopes :scopes="scopes" :selected="selectedScope" @select="onScope" />',
    )
    const back = PAGE.template.indexOf('<AgoraDetailHeader')
    const panel = PAGE.template.indexOf('<OlimpoPanel')
    expect(back).toBeGreaterThanOrEqual(0)
    expect(back).toBeLessThan(panel)
  })
})

// ── Desglose de una fila (2026-12-08) ───────────────────────────────────────

const SHEET = split(read('../OlimpoBreakdownSheet.vue'))

describe('OlimpoPanel: el desglose de una fila', () => {
  it('la lista y el podio avisan el toque y el panel abre la hoja', () => {
    expect(openingTag(PANEL.template, '<OlimpoBoard v-bind="boardProps"')).toContain(
      '@open="onOpenBreakdown"',
    )
    expect(openingTag(PANEL.template, '<OlimpoPodium :podium="podium"')).toContain(
      '@open="onOpenBreakdown"',
    )
    const sheet = openingTag(PANEL.template, '<OlimpoBreakdownSheet')
    expect(sheet).toContain('v-model="breakdownOpen"')
    expect(sheet).toContain(':target="breakdownTarget"')
    expect(sheet).toContain(':status="breakdownStatus"')
    expect(sheet).toContain(':view="breakdownView"')
    expect(sheet).toContain('@retry="loadBreakdown"')
  })

  it('pide el desglose con la selección a la vista y la clave de la fila, por el store', () => {
    const body = fnBody(PANEL.script, 'async function loadBreakdown(')
    expect(body).toContain('store.loadOlimpoBreakdown({ ...sel }, target.ref)')
    // Una respuesta vieja (otra fila, otra tabla) no pisa a la nueva.
    expect(body).toContain('const seq = ++breakdownSeq')
    expect(body).toContain('if (seq !== breakdownSeq) return')
  })

  it('cambiar de tabla o de sede cierra la hoja y descarta lo que estaba en vuelo', () => {
    const at = PANEL.script.indexOf('watch(comboKey, () => {')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = PANEL.script.slice(at, PANEL.script.indexOf('})', at))
    expect(body).toContain('breakdownSeq++')
    expect(body).toContain('breakdownOpen.value = false')
  })

  it('la frase "Tocá a alguien…" va solo con una lista a la vista y filas con clave', () => {
    expect(openingTag(PANEL.template, 'class="olimpo-panel__hint"')).toContain(
      'v-if="showBreakdownHint"',
    )
    expect(PANEL.template).toContain('{{ AGORA_COPY.breakdownHint }}')
    expect(PANEL.script).toContain(
      "boardState.value === 'board' && allRows.value.some((row) => row.ref !== null)",
    )
  })
})

describe('OlimpoBreakdownSheet: la hoja del desglose', () => {
  it('es una hoja de abajo que se cierra como la de sedes (arrastre, atrás, cambio de ruta)', () => {
    expect(openingTag(SHEET.template, '<q-dialog')).toContain('position="bottom"')
    expect(SHEET.script).toContain('useSheetSwipeDismiss')
    expect(SHEET.script).toContain('useBackButtonClose(close)')
    expect(SHEET.script).toContain('() => route.fullPath')
    expect(SHEET.script).toContain('swipe.cleanup()')
    expect(SHEET.script).toContain('backClose.cleanup()')
  })

  it('PRIVACIDAD: de cada renglón dibuja solo su texto y su número; no conoce regalos, personas ni motivos', () => {
    expect(SHEET.template).toContain('v-for="line in view.lines"')
    expect(SHEET.template).toContain('{{ line.amountText }}')
    expect(SHEET.template).toContain('{{ line.label }}')
    const used = [...SHEET.template.matchAll(/line\.([a-zA-Z]+)/g)].map((m) => m[1])
    expect([...new Set(used)].sort()).toEqual(['amountText', 'aria', 'key', 'label', 'negative'])
    for (const forbidden of ['giver', 'reason', 'gift', 'userId', 'memberId']) {
      expect(SHEET.template + SHEET.script, forbidden).not.toContain(forbidden)
    }
  })

  it('no pide nada ni guarda estado: lo recibe todo por props', () => {
    expect(SHEET.script).not.toContain('useAgoraStore')
    expect(SHEET.script).not.toContain('api.')
    for (const prop of ['modelValue', 'target', 'subtitle', 'status', 'view']) {
      expect(SHEET.script, prop).toContain(`${prop}:`)
    }
  })

  it('los cuatro estados: cargando, error con reintento, "ya no figura" sin reintento, y la lista con su total', () => {
    expect(openingTag(SHEET.template, `v-if="status === 'loading'"`)).toContain('role="status"')
    expect(SHEET.template).toContain('{{ AGORA_COPY.breakdownLoading }}')
    expect(openingTag(SHEET.template, `v-else-if="status === 'error'"`)).toContain('role="alert"')
    expect(SHEET.template).toContain('{{ AGORA_COPY.breakdownError }}')
    expect(SHEET.template.match(/<button/g)).toHaveLength(1)
    expect(openingTag(SHEET.template, '<button')).toContain(`@click="emit('retry')"`)
    expect(openingTag(SHEET.template, `v-else-if="status === 'gone'"`)).toContain('role="alert"')
    expect(SHEET.template).toContain('{{ AGORA_COPY.breakdownGone }}')
    expect(SHEET.template).toContain('{{ AGORA_COPY.breakdownTotal }}')
    expect(SHEET.template).toContain('{{ view.totalText }}')
  })

  it('WebKit: no mide el DOM ni escribe estado según lo medido', () => {
    for (const forbidden of [
      'getBoundingClientRect',
      'offsetHeight',
      'scrollHeight',
      'clientHeight',
      'ResizeObserver',
      'onUpdated',
    ]) {
      expect(SHEET.script, forbidden).not.toContain(forbidden)
    }
  })
})
