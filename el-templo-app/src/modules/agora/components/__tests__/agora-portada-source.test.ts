import { describe, expect, it } from 'vitest'
import { AGORA_COPY, AGORA_COVER_COPY } from 'src/constants/agora-copy'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { code, expectNoMeasuring, fnBody, openingTag, read, split, styleBlock } from './sfc-source'

// Sketch 048 (variante D): la portada de Ágora y sus dos pantallas de detalle. No hay @vue/test-utils (y no se
// instala): se leen los .vue como texto (mismo método que `agora-encuentros-source`). Lo que dibuja cada estado se
// prueba en `utils/__tests__/agora-cover.test.ts` (función pura); acá se ata el armado.

const here = import.meta.url
const PAGE = split(read(here, '../../pages/AgoraPage.vue'))
const OLIMPO_PAGE = split(read(here, '../../pages/AgoraOlimpoPage.vue'))
const ENCUENTROS_PAGE = split(read(here, '../../pages/AgoraEncuentrosPage.vue'))
const COVER = split(read(here, '../AgoraCoverOlimpo.vue'))
const LAYOUT = split(read(here, '../../../../layouts/MainLayout.vue'))
const HEADER = split(read(here, '../AgoraDetailHeader.vue'))
const ACTIONS = code(read(here, '../../composables/useAgoraEncuentroActions.ts'))
const SEEN = code(read(here, '../../composables/useAgoraSeen.ts'))

describe('AgoraPage: la portada', () => {
  // Sketch 050: el bloque COMPLETO de un selector (con sus @media anidados), contando llaves. `styleBlock` corta en
  // la primera llave que cierra y no ve los anchos grandes.
  function fullRule(selector: string): string {
    const at = PAGE.style.indexOf(`${selector} {`)
    expect(at, `no se encontró ${selector}`).toBeGreaterThanOrEqual(0)
    let depth = 0
    for (let i = PAGE.style.indexOf('{', at); i < PAGE.style.length; i++) {
      if (PAGE.style[i] === '{') depth++
      else if (PAGE.style[i] === '}' && --depth === 0) return PAGE.style.slice(at, i + 1)
    }
    throw new Error(`sin cierre: ${selector}`)
  }

  it('un solo <h1>: la línea "Ágora · la plaza de El Templo", antes y AFUERA de la pila', () => {
    expect(PAGE.template.match(/<h1\b/g) ?? []).toHaveLength(1)
    expect(openingTag(PAGE.template, '<h1')).toContain('class="agora-page__ins"')
    expect(PAGE.template).toContain('{{ AGORA_TAB_LABEL }} · {{ AGORA_COVER_COPY.tagline }}')
    expect(AGORA_TAB_LABEL).toBe('Ágora')
    expect(AGORA_COVER_COPY.tagline).toBe('la plaza de El Templo')
    const h1 = PAGE.template.indexOf('<h1')
    const h1End = PAGE.template.indexOf('</h1>')
    const stack = PAGE.template.indexOf('class="agora-page__stack"')
    expect(h1End).toBeGreaterThan(h1)
    expect(h1End).toBeLessThan(stack)
    // La línea no es solo para lector de pantalla: ya no existe la clase vieja.
    expect(PAGE.template).not.toContain('agora-page__sr')
    expect(PAGE.style).not.toContain('agora-page__sr')
  })

  it('tres secciones en orden fijo: TU RESUMEN (condicional), ENCUENTROS (título, enlace y tarjeta) y después OLIMPO', () => {
    const order = [
      '<h1',
      'AGORA_COPY.resumenTitle',
      '<AgoraPeriodCard',
      'AGORA_COPY.encuentrosTitle',
      'class="agora-page__more"',
      '<EncuentroCard',
      'AGORA_COPY.olimpoTitle',
      '<AgoraCoverOlimpo',
    ]
    let cursor = -1
    for (const part of order) {
      const at = PAGE.template.indexOf(part, cursor + 1)
      expect(at, `${part} fuera de orden o ausente`).toBeGreaterThan(cursor)
      cursor = at
    }
    // El enlace va adentro del encabezado de la sección, antes de la tarjeta.
    const head = PAGE.template.slice(
      PAGE.template.lastIndexOf('<header', PAGE.template.indexOf('id="agora-sec-encuentros"')),
      PAGE.template.indexOf('</header>', PAGE.template.indexOf('id="agora-sec-encuentros"')),
    )
    expect(head).toContain('class="agora-page__more"')
    // Ni el panel del Olimpo ni la fila de encuentros ni los pasados: eso está a un toque.
    for (const detail of ['<OlimpoPanel', '<AgoraEncuentrosRail', '<AgoraPastEncuentros']) {
      expect(PAGE.template, detail).not.toContain(detail)
    }
  })

  it('exactamente tres <h2>, con los títulos de las secciones, TU RESUMEN primero (condicional) y después Encuentros', () => {
    const titles = PAGE.template.match(/<h2\b[^>]*>([^<]*)<\/h2>/g) ?? []
    expect(titles).toHaveLength(3)
    expect(titles[0]).toContain('{{ AGORA_COPY.resumenTitle }}')
    expect(titles[1]).toContain('{{ AGORA_COPY.encuentrosTitle }}')
    expect(titles[2]).toContain('{{ AGORA_COPY.olimpoTitle }}')
    expect(AGORA_COPY.resumenTitle).toBe('TU RESUMEN')
    expect(AGORA_COPY.encuentrosTitle).toBe('Encuentros')
    expect(AGORA_COPY.olimpoTitle).toBe('Olimpo')
    expect(PAGE.template.match(/<section\b/g) ?? []).toHaveLength(3)
  })

  it('TU RESUMEN va primero en la pila y la sección entera es condicional (D-11): sin tarjeta, ni el título', () => {
    const stack = PAGE.template.indexOf('class="agora-page__stack"')
    const section = PAGE.template.indexOf('<section', stack)
    const tag = openingTag(PAGE.template.slice(section), '<section')
    expect(tag).toContain('v-if="resumenVisible"')
    expect(tag).toContain('aria-labelledby="agora-sec-resumen"')
    expect(section).toBeLessThan(PAGE.template.indexOf('agora-sec-encuentros'))
    expect(PAGE.script).toContain(
      'const resumenVisible = computed(() => resumenSkeleton.value || resumenReady.value)',
    )
    expect(AGORA_COPY.resumenLoading).toBe('Cargando tu resumen')
  })

  it('TU RESUMEN usa lo del plan 15 y la tarjeta; Compartir abre la pantalla de compartir con la pieza elegida', () => {
    for (const part of [
      'useSharePeriod()',
      'periodTabs(',
      'initialPeriodTab(',
      'periodCardView(',
    ]) {
      expect(PAGE.script, part).toContain(part)
    }
    const tag = openingTag(PAGE.template, '<AgoraPeriodCard')
    expect(tag).toContain(':tabs="resumenTabs"')
    expect(tag).toContain(':selected="resumenTab"')
    expect(tag).toContain(':view="resumenView"')
    expect(tag).toContain(':relief="resumenRelief"')
    // La tarjeta va siempre con «Las anillas»: no lee el fondo que el alumno eligió al compartir.
    expect(PAGE.script).toContain('const resumenRelief = DEFAULT_PIECE_RELIEF')
    expect(PAGE.script).not.toMatch(/useShareReliefStorage|reliefStorage/)
    expect(tag).toContain('@select="onResumenSelect"')
    expect(tag).toContain('@share="onResumenShare"')
    const fn = fnBody(PAGE.script, 'function onResumenShare(')
    expect(fn.indexOf('periodPendingPiece(')).toBeGreaterThanOrEqual(0)
    expect(fn.indexOf('pieceStore.open(')).toBeLessThan(
      fn.indexOf("router.push({ name: 'compartir' })"),
    )
    expect(fn.indexOf("router.push({ name: 'compartir' })")).toBeGreaterThanOrEqual(0)
  })

  it('el esqueleto de TU RESUMEN solo si la última vez hubo tarjeta; la marca se guarda solo tras una respuesta buena', () => {
    expect(PAGE.script).toContain('const RESUMEN_SKELETON_PX = 296')
    expect(openingTag(PAGE.template, ':height="RESUMEN_SKELETON_PX"')).toContain('<CardSkeleton')
    expect(PAGE.script).toContain(
      "resumen.status.value === 'loading' && cardFlags.hadContent('agoraResumen')",
    )
    const watchStart = PAGE.script.indexOf('watch(resumen.status')
    expect(watchStart).toBeGreaterThanOrEqual(0)
    const body = PAGE.script.slice(watchStart, PAGE.script.indexOf('\n})', watchStart))
    expect(body).toContain("if (status !== 'ready') return")
    expect(body).toContain("cardFlags.record('agoraResumen', resumenTabs.value.length > 0)")
    // El error no es un contenido distinto: no se anota nada fuera de ese watch.
    expect(PAGE.script.match(/cardFlags\.record\(/g) ?? []).toHaveLength(1)
  })

  it('TU RESUMEN pide el dato al montar, lo suelta al desmontar y no muestra cuadro de error', () => {
    const mounted = PAGE.script.slice(PAGE.script.indexOf('onMounted('))
    expect(mounted.slice(0, mounted.indexOf('\n})'))).toContain('resumen.load()')
    expect(PAGE.script).toMatch(/onBeforeUnmount\(\(\) => \{\s*cleanup\(\)\s*resumen\.cleanup\(\)/)
    const section = PAGE.template.slice(
      PAGE.template.indexOf('agora-sec-resumen'),
      PAGE.template.indexOf('agora-sec-encuentros'),
    )
    expect(section).not.toContain('<AgoraNotice')
    expect(section).not.toContain("'error'")
  })

  it('nada se nombra dos veces: la tarjeta del Olimpo no dice OLIMPO y la del encuentro no dice su rótulo', () => {
    expect(COVER.template).not.toContain('AGORA_COPY.olimpoTitle')
    expect(COVER.template).not.toContain('agora-cover__kicker')
    expect(COVER.style).not.toContain('agora-cover__kicker')
    expect(COVER.style).not.toContain('&__kicker')
    expect(PAGE.template).not.toContain('ENCUENTROS_COPY.kicker')
    expect(PAGE.script).not.toContain('ENCUENTROS_COPY.kicker')
  })

  it('la tarjeta del Olimpo recibe lo que arma la función pura y avisa con `open`', () => {
    const tag = openingTag(PAGE.template, '<AgoraCoverOlimpo')
    expect(tag).toContain(':view="cover"')
    expect(tag).toContain(':tall="tall"')
    expect(tag).toContain('@open="onOpenCover"')
    expect(PAGE.script).toContain('buildAgoraCover(')
    expect(PAGE.script).toContain('coverCardState(')
  })

  it('el encuentro es EncuentroCard tal como se ve en Mi Templo (sin `context`), sin fila de rótulo y con el punto de novedad', () => {
    const tag = openingTag(PAGE.template, '<EncuentroCard')
    expect(tag).not.toContain('context=')
    expect(tag).toContain(':kicker="null"')
    expect(tag).toContain(':is-new="next.isNew"')
    expect(tag).toContain(':busy="busyId === next.encuentro.id"')
    expect(tag).toContain(':now="todayBookingStore.now"')
    expect(PAGE.script).toContain(
      "import EncuentroCard from 'src/modules/progression/components/EncuentroCard.vue'",
    )
  })

  it('siempre el más cercano en fecha: el primero que manda el servidor, aunque otro sea "Nuevo"', () => {
    expect(PAGE.script).toContain('const next = computed(() => store.upcoming[0] ?? null)')
    for (const forbidden of ['.sort(', '.find(', '.filter(', '.isNew']) {
      expect(PAGE.script.slice(PAGE.script.indexOf('const next ='))).toBeDefined()
      expect(fnBody(PAGE.script, 'const next ='), forbidden).not.toContain(forbidden)
    }
  })

  it('el estado de la fila de encuentros sale de upcomingRailState: esqueleto, error con reintento, vacío y tarjeta', () => {
    expect(PAGE.script).toContain('upcomingRailState(store.upcomingStatus, store.upcoming.length)')
    for (const state of ['loading', 'error', 'empty']) {
      expect(PAGE.template, state).toContain(`encuentroState === '${state}'`)
    }
    expect(PAGE.template).toContain(':title="AGORA_COVER_COPY.noUpcomingTitle"')
    expect(AGORA_COVER_COPY.noUpcomingTitle).toBe('Ninguno por ahora')
    expect(PAGE.template).toContain(':text="AGORA_COPY.noUpcomingBody"')
  })

  it('ENCUENTROS baja al final solo sin encuentros a futuro: el orden sale de la función pura y cada sección se dibuja una vez', () => {
    expect(PAGE.script).toContain(
      "import { agoraSectionOrder, encuentrosPlacement, upcomingRailState } from 'src/utils/agora-view'",
    )
    expect(PAGE.script).toMatch(
      /const sectionOrder = computed\(\(\) =>\s*agoraSectionOrder\(encuentrosPlacement\(store\.upcomingStatus, store\.upcoming\)\),\s*\)/,
    )
    expect(PAGE.template).toContain('<template v-for="key in sectionOrder" :key="key">')
    // Una sola copia de cada sección (nada de duplicar la de ENCUENTROS) y en el orden de siempre en el fuente.
    for (const key of ['resumen', 'encuentros', 'olimpo']) {
      expect(
        PAGE.template.match(new RegExp(`aria-labelledby="agora-sec-${key}"`, 'g')) ?? [],
      ).toHaveLength(1)
    }
    expect(PAGE.template).toContain('<template v-if="key === \'resumen\'">')
    expect(PAGE.template).toContain('<template v-else-if="key === \'encuentros\'">')
    expect(PAGE.template).toContain('<template v-else-if="key === \'olimpo\'">')
    // La sección no se oculta nunca: la sección de ENCUENTROS no tiene `v-if` propio.
    expect(openingTag(PAGE.template, 'aria-labelledby="agora-sec-encuentros"')).not.toContain(
      'v-if',
    )
    // Sin CSS que reordene (el orden visual es el del DOM: el de lectura y el del teclado) ni nada que mida.
    expect(styleBlock(PAGE.style, '.agora-page__sec')).not.toContain('order')
    expectNoMeasuring(PAGE)
    expect(PAGE.script).not.toContain('console.')
    expect(PAGE.script).not.toContain(': any')
  })

  it('el orden no se guarda en ningún lado: ni localStorage ni Preferences ni un watch que escriba estado', () => {
    for (const forbidden of ['localStorage', 'Preferences', 'sessionStorage']) {
      expect(PAGE.script, forbidden).not.toContain(forbidden)
    }
    const at = PAGE.script.indexOf('const sectionOrder =')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(PAGE.script.slice(at, PAGE.script.indexOf('\n)\n', at))).not.toContain('.value =')
    expect(PAGE.script).not.toMatch(/watch\([^)]*(upcoming|sectionOrder)/)
  })

  it('el enlace del rótulo ENCUENTROS sale de coverEncuentrosLink, lleva a la lista y se nombra con el texto largo', () => {
    expect(PAGE.script).toContain('coverEncuentrosLink(store.upcoming.length, store.past.length)')
    expect(fnBody(PAGE.script, 'function goEncuentros(')).toContain(
      'router.push({ name: AGORA_ENCUENTROS_ROUTE_NAME })',
    )
    const link = openingTag(PAGE.template, 'class="agora-page__more"')
    expect(link).toContain('@click="goEncuentros"')
    expect(link).toContain(':aria-label="encuentrosLink.aria"')
    expect(PAGE.template).toContain('{{ encuentrosLink.text }}')
    // El área tocable de 44 px sigue (el renglón mide 16).
    const more = styleBlock(PAGE.style, '.agora-page__more')
    expect(more).toContain('min-height: 16px')
    expect(more).toContain('order: 2')
    expect(fullRule('.agora-page__more')).toContain('height: 44px')
  })

  it('la tarjeta del Olimpo abre el detalle; los carteles, el Perfil o los planes', () => {
    const fn = fnBody(PAGE.script, 'function onOpenCover(')
    expect(fn).toContain(
      "if (action === 'olimpo') void router.push({ name: AGORA_OLIMPO_ROUTE_NAME })",
    )
    expect(fn).toContain('router.push(olimpoGateRoute(action))')
  })

  it('al montar reinicia el Olimpo y hace UNA sola llamada: la tabla del mes (sede y período del servidor)', () => {
    const mounted = PAGE.script.slice(PAGE.script.indexOf('onMounted('))
    const body = mounted.slice(0, mounted.indexOf('\n})'))
    const reset = body.indexOf('store.resetOlimpo()')
    const load = body.indexOf('store.loadOlimpo(COVER_REQUEST)')
    expect(reset).toBeGreaterThanOrEqual(0)
    expect(load).toBeGreaterThan(reset)
    expect(body.match(/loadOlimpo\(/g) ?? []).toHaveLength(1)
    expect(body).toContain('store.loadPast()')
    expect(body).toContain('seen.loadList()')
  })

  it('anotarse refresca ESA tarjeta (la lógica vive en el composable) y la portada la deja ocupada hasta entonces', () => {
    expect(PAGE.script).toContain('useAgoraEncuentroActions()')
    expect(PAGE.script.match(/useAgoraEncuentroActions\(\)/g) ?? []).toHaveLength(1)
    expect(PAGE.script).not.toContain('useEncuentroActions(')
    expect(PAGE.script).toMatch(/onBeforeUnmount\(\(\) => \{\s*cleanup\(\)/)
    const tag = openingTag(PAGE.template, '<EncuentroCard')
    expect(tag).toContain('@attend="onAttend(next.encuentro, $event)"')
    expect(tag).toContain('@reserve="onReserve(next.encuentro)"')
    expect(tag).toContain('@open="onOpen(next.encuentro.id)"')
  })

  it('el punto de la barra se apaga igual que antes: con la lista de esta entrada y sin pop-up de consentimiento', () => {
    expect(PAGE.script).toContain('const seen = useAgoraSeen()')
    // El "visto" del punto lo manda el composable; la página solo guarda su marca de primera visita en el teléfono.
    expect(PAGE.script).not.toContain('store.markSeen(')
    expect(PAGE.script).not.toContain('refreshUnseenCount(')
  })

  it('el aviso del lunes tocado dentro de la portada pasa al detalle del Olimpo con su query', () => {
    const start = PAGE.script.indexOf('watch(\n  () => route.query')
    expect(start).toBeGreaterThanOrEqual(0)
    const body = PAGE.script.slice(start, PAGE.script.indexOf('\n)\n', start))
    expect(body).toContain('parseAgoraDeepLink(query)')
    expect(body).toContain(
      'router.replace({ name: AGORA_OLIMPO_ROUTE_NAME, query: { ...route.query } })',
    )
  })

  it('limpia una query ajena con router.replace, pero no la del aviso (esa la lleva al detalle)', () => {
    expect(PAGE.script).toContain(
      'if (Object.keys(route.query).length > 0 && !parseAgoraDeepLink(route.query)) {',
    )
    expect(PAGE.script).toContain('router.replace({ name: AGORA_ROUTE_NAME, query: {} })')
  })

  it('primera visita: marca guardada en el teléfono, se lee al entrar y se escribe enseguida', () => {
    expect(PAGE.script).toContain("const FIRST_VISIT_TIP = 'agora-portada'")
    const mounted = PAGE.script.slice(PAGE.script.indexOf('onMounted('))
    const read = mounted.indexOf('tips.hasSeen(userId, FIRST_VISIT_TIP)')
    const write = mounted.indexOf('tips.markSeen(userId, FIRST_VISIT_TIP)')
    expect(read).toBeGreaterThanOrEqual(0)
    expect(write).toBeGreaterThan(read)
    expect(mounted.slice(read, write)).toContain('firstVisit.value = true')
  })

  it('q-page transparente en columna; la pila crece para llenar la pantalla y nunca se corta', () => {
    const page = styleBlock(PAGE.style, '.agora-page')
    expect(page).toContain('background-color: transparent')
    expect(page).toContain('display: flex')
    expect(page).toContain('flex-direction: column')
    const stack = fullRule('.agora-page__stack')
    expect(stack).toContain('flex: 1 0 auto')
    expect(stack).toContain('gap: 22px')
    expect(PAGE.style).toContain('@media (min-width: 412px)')
    expect(stack).not.toContain('overflow')
  })

  it('sin hueco arriba: la línea con -1 px de margen, la pila sin padding de arriba mayor a 10 px y la barra sin sombra', () => {
    const ins = styleBlock(PAGE.style, '.agora-page__ins')
    expect(ins).toContain('margin: -1px 0 -8px')
    expect(ins).toContain('position: relative')
    // El degradé es un ::before con máscara: el texto no se apaga.
    expect(fullRule('.agora-page__ins')).toContain('mask-image: linear-gradient(')
    expect(fullRule('.agora-page__ins')).toContain('&::before {')
    // Ninguna regla de la página pone aire de arriba a la página (el hueco claro de la ronda 4).
    expect(styleBlock(PAGE.style, '.agora-page')).not.toContain('padding')
    const stack = fullRule('.agora-page__stack')
    const paddings = [...stack.matchAll(/(?<![-\w])padding:\s*([^;]+);/g)].map((m) => m[1])
    expect(paddings.length).toBeGreaterThanOrEqual(2)
    for (const value of paddings) {
      const top = Number.parseFloat(value.trim().split(/\s+/)[0])
      expect(top, value).toBeLessThanOrEqual(10)
    }
    // MainLayout: la barra no se eleva en la portada (solo `/agora`, no el Olimpo ni la lista).
    expect(LAYOUT.template).toContain(':elevated="!isMiTemplo && !isAgoraCover"')
    expect(LAYOUT.script).toContain(
      'const isAgoraCover = computed(() => route.path === AGORA_PATH)',
    )
  })

  it('los títulos de sección usan mt-block-title en tinta, con el filete que se apaga a la derecha', () => {
    const title = styleBlock(PAGE.style, '.agora-page__title')
    expect(title).toContain('@include mt-block-title')
    expect(title).toContain('color: $pd-ink')
    expect(PAGE.style).toContain("@import 'src/css/brand';")
    const head = fullRule('.agora-page__head')
    expect(head).toContain('&::after {')
    expect(head).toContain('order: 1')
    // Título a 8 px de su tarjeta (10 en teléfonos anchos).
    expect(styleBlock(PAGE.style, '.agora-page__sec')).toContain('gap: 8px')
  })

  it('los esqueletos reservan su alto con nombre propio (sin números sueltos)', () => {
    expect(PAGE.script).toContain('const COVER_SKELETON_PX = 348')
    expect(PAGE.script).toContain('const ENCUENTRO_COVER_SKELETON_PX =')
    expect(openingTag(PAGE.template, ':height="ENCUENTRO_COVER_SKELETON_PX"')).toContain(
      '<CardSkeleton',
    )
    expect(PAGE.template).not.toContain(':height="ENCUENTRO_CARD_SKELETON_PX"')
  })

  it('no mide el layout, no se mueve y no dice la palabra prohibida', () => {
    expectNoMeasuring(PAGE)
    for (const forbidden of ['transition', 'animation', '@keyframes', 'scrollIntoView']) {
      expect(PAGE.script, forbidden).not.toContain(forbidden)
      expect(PAGE.style, forbidden).not.toContain(forbidden)
    }
    const word = ['ran', 'king'].join('')
    for (const part of [PAGE.template, PAGE.script]) expect(part.toLowerCase()).not.toContain(word)
    expect(PAGE.script).not.toContain('console.')
  })
})

describe('AgoraCoverOlimpo: la tarjeta del Olimpo', () => {
  it('toda la tarjeta es UN solo botón; sin botón (menores) es una sección quieta', () => {
    expect(COVER.template).toContain(":is=\"interactive ? 'button' : 'section'\"")
    expect(COVER.template.match(/<button\b/g) ?? []).toHaveLength(0)
    expect(COVER.template.match(/<a\b/g) ?? []).toHaveLength(0)
    expect(COVER.script).toContain("props.view.kind === 'board' || props.view.action !== null")
    expect(openingTag(COVER.template, '<component')).toContain(':aria-label="view.aria"')
  })

  it('"Ver más" es un dibujo (span) dentro del botón, no otro botón', () => {
    const cta = openingTag(COVER.template, 'class="agora-cover__cta"')
    expect(cta.startsWith('<span')).toBe(true)
    expect(cta).toContain('aria-hidden="true"')
  })

  it('el material es el de la tarjeta de planes de Oráculo (mixins pd-*, terracota)', () => {
    for (const mixin of [
      '@include pd-frame;',
      '@include pd-frame-terracota;',
      '@include pd-card;',
      '@include pd-card-terracota;',
      '@include pd-line;',
      '@include pd-line-terracota;',
    ]) {
      expect(COVER.style, mixin).toContain(mixin)
    }
    // Ningún azul y el dorado solo en el Aura.
    expect(COVER.style.toLowerCase()).not.toMatch(/blue|#00[0-9a-f]{2}ff|#1[0-9a-f]{2}[0-9a-f]ff/)
    expect(COVER.style.match(/\$pd-gold-bright/g)?.length).toBeGreaterThanOrEqual(3)
  })

  it('título y botón con los tamaños y pesos de las tarjetas de Oráculo; el título arranca pegado arriba', () => {
    const ttl = styleBlock(COVER.style, '&__ttl')
    expect(ttl).toContain('margin-top: 0')
    expect(ttl).toContain('font-size: 22px')
    expect(ttl).toContain('font-weight: 700')
    const cta = styleBlock(COVER.style, '&__cta')
    expect(cta).toContain('min-height: 46px')
    expect(cta).toContain('background: $pd-terra-btn-bg')
    expect(cta).not.toContain('animation')
  })

  it('el único movimiento es la entrada del número, detrás de prefers-reduced-motion: no-preference', () => {
    expect(COVER.style.match(/animation:/g) ?? []).toHaveLength(1)
    const guard = COVER.style.indexOf('@media (prefers-reduced-motion: no-preference)')
    expect(guard).toBeGreaterThanOrEqual(0)
    expect(COVER.style.indexOf('animation:')).toBeGreaterThan(guard)
    expect(COVER.style).not.toContain('transition')
  })

  it('las iniciales (sin foto) van en marfil con terracota solo acá; el avatar del resto de la app no cambia', () => {
    // La cara de uno y las caras de un puesto compartido; el lugar vacío no lleva avatar.
    expect(COVER.template.match(/tone="ivory"/g)?.length).toBe(2)
    const avatar = split(read(here, '../../../../components/MemberAvatar.vue'))
    expect(avatar.script).toContain("tone: 'terracotta'")
    expect(avatar.template).toContain("'member-avatar--ivory': !showImage && tone === 'ivory'")
  })

  it('no mide el layout', () => {
    expectNoMeasuring(COVER)
  })
})

describe('AgoraDetailHeader: el botón que vuelve a la portada', () => {
  it('vuelve atrás si veníamos de la portada y, si no, la reemplaza (sin vueltas de más en el historial)', () => {
    const fn = fnBody(HEADER.script, 'function goBack(')
    expect(fn).toContain('if (previous === AGORA_PATH) router.back()')
    expect(fn).toContain('router.replace({ name: AGORA_ROUTE_NAME })')
  })
  it('es un botón de 44 px de alto con el nombre de la sección', () => {
    expect(HEADER.template).toContain('{{ AGORA_TAB_LABEL }}')
    expect(styleBlock(HEADER.style, '&__back')).toContain('min-height: 44px')
  })
})

describe('AgoraOlimpoPage: el detalle del Olimpo', () => {
  it('aloja OlimpoPanel debajo del botón de volver (con la sede a la derecha), sin rediseñarlo', () => {
    expect(OLIMPO_PAGE.template).toContain(
      '<OlimpoPanel ref="olimpoPanel" :initial="initial" :closed-first="closedFirst" />',
    )
    expect(OLIMPO_PAGE.template.indexOf('<AgoraDetailHeader')).toBeLessThan(
      OLIMPO_PAGE.template.indexOf('<OlimpoPanel'),
    )
    expect(OLIMPO_PAGE.template.match(/<h1\b/g) ?? []).toHaveLength(1)
  })

  it('desde la portada abre con lo que ya guardó el store; sin nada guardado pide la tabla del mes', () => {
    expect(OLIMPO_PAGE.script).toContain('parseAgoraDeepLink(route.query)')
    expect(OLIMPO_PAGE.script).toMatch(
      /const initial = ref<Partial<OlimpoSelection> \| null>\(\s*deepLink\s*\?\s*\{ table: deepLink\.table, period: 'esta', scope: deepLink\.scope \}\s*:\s*store\.selection\s*\?\s*null\s*:\s*COVER_REQUEST,?\s*\)/,
    )
  })

  it('no reinicia el store (la portada ya lo hizo) y no marca "visto" (acá no se ven encuentros)', () => {
    expect(OLIMPO_PAGE.script).not.toContain('resetOlimpo(')
    expect(OLIMPO_PAGE.script).not.toContain('markSeen(')
    expect(OLIMPO_PAGE.script).not.toContain('useAgoraSeen')
    expect(OLIMPO_PAGE.script).not.toContain('loadUpcoming(')
  })

  it('el aviso del lunes (221 D-20): tabla semanal y todas las sedes, esta semana, con la pieza quieta primero, y lleva el foco', () => {
    // El aviso sigue llegando como `semana=pasada`: la app nueva pide la semana EN CURSO y muestra la pasada quieta.
    expect(OLIMPO_PAGE.script).toContain("const closedFirst = ref(deepLink?.period === 'pasada')")
    const watchStart = OLIMPO_PAGE.script.indexOf('watch(\n  () => route.query')
    expect(watchStart).toBeGreaterThanOrEqual(0)
    const body = OLIMPO_PAGE.script.slice(
      watchStart,
      OLIMPO_PAGE.script.indexOf('\n)\n', watchStart),
    )
    expect(body).toContain('parseAgoraDeepLink(query)')
    expect(body).toContain(
      "initial.value = { table: link.table, period: 'esta', scope: link.scope }",
    )
    expect(body).toContain("closedFirst.value = link.period === 'pasada'")
    expect(body).toContain(
      "store.loadOlimpo({ table: link.table, period: 'esta', scope: link.scope })",
    )
    expect(body).toContain('applyDeepLinkLanding()')
    const mounted = OLIMPO_PAGE.script.slice(OLIMPO_PAGE.script.indexOf('onMounted('))
    expect(mounted.slice(0, mounted.indexOf('\n})'))).toContain('applyDeepLinkLanding()')
    const landing = fnBody(OLIMPO_PAGE.script, 'async function applyDeepLinkLanding')
    expect(landing.indexOf('await olimpoSettled()')).toBeGreaterThanOrEqual(0)
    expect(landing.indexOf('await nextTick()')).toBeGreaterThan(
      landing.indexOf('await olimpoSettled()'),
    )
    expect(landing).toContain('focusTitle()')
  })

  it('la sede es un botón del encabezado que pide solo la sede, en el período en curso', () => {
    expect(OLIMPO_PAGE.script).toContain("store.loadOlimpo({ scope: key, period: 'esta' })")
    expect(OLIMPO_PAGE.script).toContain('store.olimpoMeta?.scopes')
  })

  it('limpia la dirección con router.replace y query: {} solo si la query traía algo (T-221-78)', () => {
    expect(OLIMPO_PAGE.script).toMatch(
      /if \(Object\.keys\(route\.query\)\.length > 0\)\s*void router\.replace\(\{ name: AGORA_OLIMPO_ROUTE_NAME, query: \{\} \}\)/,
    )
  })

  it('no calcula posiciones ni mide (T-221-80)', () => {
    for (const word of ['getBoundingClientRect', 'offsetTop', 'scrollTop =', 'window.scrollTo(']) {
      expect(OLIMPO_PAGE.script, word).not.toContain(word)
    }
    expectNoMeasuring(OLIMPO_PAGE)
  })
})

describe('AgoraEncuentrosPage: la lista de encuentros', () => {
  it('todos los próximos en vertical y los que ya pasaron', () => {
    expect(ENCUENTROS_PAGE.template).toContain('<AgoraEncuentrosRail')
    expect(openingTag(ENCUENTROS_PAGE.template, '<AgoraEncuentrosRail')).toContain('vertical')
    expect(ENCUENTROS_PAGE.template).toContain('<AgoraPastEncuentros :items="store.past" />')
    expect(ENCUENTROS_PAGE.template).toContain('<AgoraDetailHeader')
    expect(ENCUENTROS_PAGE.template.match(/<h1\b/g) ?? []).toHaveLength(1)
  })

  it('los eventos de la fila se atan a las acciones del composable', () => {
    const rail = openingTag(ENCUENTROS_PAGE.template, '<AgoraEncuentrosRail')
    for (const handler of [
      '@attend="onAttend"',
      '@reserve="onReserve"',
      '@open="onOpen"',
      '@retry="onRetry"',
      ':busy-id="busyId"',
    ]) {
      expect(rail, handler).toContain(handler)
    }
    expect(ENCUENTROS_PAGE.script).toContain('useAgoraEncuentroActions()')
    expect(ENCUENTROS_PAGE.script).toMatch(/onBeforeUnmount\(\(\) => \{\s*cleanup\(\)/)
  })

  it('con la lista de la portada no vuelve a pedirla (le quitaría los "Nuevo"); los pasados sí', () => {
    const mounted = ENCUENTROS_PAGE.script.slice(ENCUENTROS_PAGE.script.indexOf('onMounted('))
    const body = mounted.slice(0, mounted.indexOf('\n})'))
    expect(body).toContain('seen.loadList(true)')
    expect(body).toContain('store.loadPast()')
    expect(ENCUENTROS_PAGE.script).not.toContain('store.loadUpcoming(')
  })

  it('solo marca "visto" si todavía quedan encuentros sin ver (la portada ya lo hizo)', () => {
    expect(ENCUENTROS_PAGE.script).toContain('useAgoraSeen({ requireUnseen: true })')
  })

  it('no mide el layout', () => {
    expectNoMeasuring(ENCUENTROS_PAGE)
  })
})

describe('useAgoraEncuentroActions: anotarse desde la portada o la lista', () => {
  it('una sola instancia de las acciones y busyId incluye el refresco de la tarjeta', () => {
    expect(ACTIONS.match(/useEncuentroActions\(\)/g) ?? []).toHaveLength(1)
    expect(ACTIONS).toContain(
      'const busyId = computed(() => actions.busyId.value ?? refreshingId.value)',
    )
  })

  it('después de anotarse refresca ESA tarjeta y no recarga la fila entera', () => {
    const body = fnBody(ACTIONS, 'async function onAttend(')
    expect(body).toContain('actions.attend(')
    expect(body).toContain('store.refreshEncuentro(')
    expect(body).not.toContain('loadUpcoming(')
    expect(body).toMatch(/'ok'/)
    expect(body).toMatch(/'lleno'/)
    // Queda ocupada desde que se toca hasta que la tarjeta se refrescó.
    expect(body.indexOf('refreshingId.value = e.id')).toBeLessThan(body.indexOf('actions.attend('))
    expect(body).toContain('finally')
  })

  it('reservar y abrir van por el composable de la app', () => {
    expect(ACTIONS).toContain('actions.goToReservas(')
    expect(ACTIONS).toContain('actions.openEncuentro(')
    expect(ACTIONS).toContain('actions.cleanup()')
  })

  it('sin hooks de desmontaje adentro (convención de los composables)', () => {
    expect(ACTIONS).not.toContain('onUnmounted')
    expect(ACTIONS).not.toContain('onBeforeUnmount')
  })
})

describe('useAgoraSeen: el punto del botón Ágora (221 D-24)', () => {
  it('marca visto solo cuando shouldMarkAgoraSeen lo permite, y una sola vez en el script', () => {
    expect(SEEN).toContain('shouldMarkAgoraSeen(')
    expect(SEEN.match(/markSeen\(/g) ?? []).toHaveLength(1)
    const cond = SEEN.search(/if \(\s*shouldMarkAgoraSeen\(/)
    const flag = SEEN.indexOf('marked.value = true')
    const mark = SEEN.indexOf('store.markSeen()')
    expect(cond).toBeGreaterThanOrEqual(0)
    expect(flag).toBeGreaterThan(cond)
    expect(mark).toBeGreaterThan(flag)
    expect(SEEN.slice(flag, mark)).not.toContain('}')
  })

  it('un watch mira el estado de la lista y el consentimiento, no solo el montaje', () => {
    expect(SEEN).toContain('useCommunityConsentStore()')
    const at = SEEN.indexOf('shouldMarkAgoraSeen(')
    const start = SEEN.lastIndexOf('watch(', at)
    expect(start).toBeGreaterThanOrEqual(0)
    const head = SEEN.slice(start, at)
    expect(head).toContain('() => store.upcomingStatus')
    expect(head).toContain('() => consentStore.gate')
    expect(SEEN.slice(at)).toContain('{ immediate: true }')
  })

  it('no marca antes de que llegue la lista de ESTA entrada (el store guarda la de la visita anterior)', () => {
    expect(SEEN).toContain('const listFresh = ref(false)')
    expect(SEEN).toMatch(
      /store\.loadUpcoming\(\)\.then\(\(result\) => \{\s*if \(result === 'ok'\) listFresh\.value = true/,
    )
    expect(SEEN).toContain("upcomingStatus: fresh ? upcomingStatus : 'loading'")
  })

  it('con `requireUnseen` no repite un "visto" que ya se mandó', () => {
    expect(SEEN).toContain('if (options.requireUnseen && unseenCount === 0) return')
  })

  it('con `reuse` y una lista cargada en esta sesión no la vuelve a pedir', () => {
    const fn = fnBody(SEEN, 'function loadList(')
    expect(fn.indexOf("reuse && store.upcomingStatus === 'ok'")).toBeGreaterThanOrEqual(0)
    expect(fn.indexOf('return')).toBeLessThan(fn.indexOf('store.loadUpcoming()'))
  })

  it('no pide el conteo del punto: lo pide el layout', () => {
    expect(SEEN).not.toContain('refreshUnseenCount(')
  })
})
