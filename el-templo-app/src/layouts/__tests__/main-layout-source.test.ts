import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220 (NAV-02, NAV-03, NAV-04; T-220-01, T-220-04, T-220-20, T-220-21): primer test de
// `MainLayout.vue`. El layout no se puede montar en un test (no hay @vue/test-utils y no se instala),
// así que se lee como texto, igual que `community-consent-dialog-source.test.ts`. Lo que fija:
// la barra de abajo y el riel recorren la misma lista de `nav-tabs.ts`, el layout no vuelve a
// escribir lógica de la barra, y la apertura automática de "Empezá acá" pasa por la función pura
// sin consumir la oportunidad con el pop-up de consentimiento pendiente.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../MainLayout.vue')

function stripLineAndBlockComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripLineAndBlockComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)
const STYLE = stripLineAndBlockComments(SOURCE.slice(SOURCE.indexOf('<style')))

// Etiquetas de apertura de los dos botones de la lista (ningún atributo lleva `>`).
const LIST_TAGS = TEMPLATE.match(/<router-link\b[^>]*v-for="tab in navTabs"[^>]*>/g) ?? []
const DOT_TAGS = TEMPLATE.match(/<span\b[^>]*v-if="tab\.dot"[^>]*>/g) ?? []

const ARIA_CURRENT = `:aria-current="tab.active ? 'page' : undefined"`

describe('MainLayout: barra y riel con la misma lista (lectura del .vue)', () => {
  it('la plantilla tiene exactamente dos recorridos de navTabs (barra y riel)', () => {
    expect(TEMPLATE.match(/v-for="tab in navTabs"/g) ?? []).toHaveLength(2)
    expect(LIST_TAGS).toHaveLength(2)
  })

  it('los dos botones llevan :to="tab.to", la clase activa por tab.active y las claves por tab.key', () => {
    for (const tag of LIST_TAGS) {
      expect(tag).toContain(':to="tab.to"')
      expect(tag).toMatch(/:class="\{ '[a-z_-]+--active': tab\.active \}"/)
      expect(tag).toMatch(/:key="('rail-' \+ )?tab\.key"/)
    }
    // Las claves no usan la dirección (dos botones pueden compartirla) ni el índice.
    expect(LIST_TAGS.some((tag) => /:key="[^"]*tab\.to/.test(tag))).toBe(false)
    expect(LIST_TAGS.some((tag) => /:key="[^"]*index/.test(tag))).toBe(false)
  })

  it('los dos botones marcan aria-current="page" con la misma expresión (propuesta 20)', () => {
    for (const tag of LIST_TAGS) expect(tag).toContain(ARIA_CURRENT)
    expect(TEMPLATE.split(ARIA_CURRENT).length - 1).toBeGreaterThanOrEqual(2)
  })

  it('el riel usa las clases de riel y la barra las de barra, sin cruzarse', () => {
    const [rail, bar] = LIST_TAGS
    expect(rail).toContain('desktop-rail__tab')
    expect(rail).not.toContain('mobile-tab')
    expect(bar).toContain('mobile-tab')
    expect(bar).not.toContain('desktop-rail')
  })

  it('hay exactamente dos puntos (barra y riel), con role="status" y el texto de la lista', () => {
    expect(DOT_TAGS).toHaveLength(2)
    for (const tag of DOT_TAGS) {
      expect(tag).toContain('role="status"')
      expect(tag).toContain(':aria-label="tab.dot.label"')
      expect(tag).toContain('tab-dot')
    }
  })
})

describe('MainLayout: sin lógica propia de la barra (lectura del .vue)', () => {
  it('el script arma la barra con buildNavTabs y los avisos con oraculoNotices', () => {
    expect(SCRIPT).toContain('buildNavTabs(')
    expect(SCRIPT).toContain('oraculoNotices(')
  })

  it('no quedan las funciones ni los computed viejos de la barra', () => {
    expect(SCRIPT).not.toContain('function dotFor')
    expect(SCRIPT).not.toContain('function isTabActive')
    expect(SCRIPT).not.toContain('showIntroBadge')
    expect(SCRIPT).not.toContain('showPlanBadge')
    expect(SCRIPT).not.toContain('mobileTabs')
    expect(SCRIPT).not.toContain("startsWith('/planes')")
    expect(SCRIPT).not.toContain("startsWith('/training")
  })

  it('no hay etiquetas ni íconos de la barra escritos en el layout', () => {
    for (const word of ["'Guía'", "'Planes'", "'Oráculo'", "'Ágora'"]) {
      expect(SCRIPT).not.toContain(word)
    }
    for (const word of [
      'menu_book',
      'card_membership',
      'auto_stories',
      'ANATOMIA_ALUMNOS_ENABLED',
    ]) {
      expect(SCRIPT).not.toContain(word)
      expect(TEMPLATE).not.toContain(word)
    }
  })

  it('al punto le pasa las mismas entradas que la portada de Oráculo', () => {
    const start = SCRIPT.indexOf('oraculoNotices({')
    expect(start).toBeGreaterThanOrEqual(0)
    const call = SCRIPT.slice(start, SCRIPT.indexOf('})', start))
    expect(call).toContain('userStore.planStatus?.hasUnseenPlanUpdate')
    expect(call).toContain('introStoriesSeenAt: userStore.profile?.introStoriesSeenAt')
    expect(call).toContain('memberSince: userStore.profile?.memberSince')
    expect(call).toContain('role: userStore.profile?.role')
  })

  it('al buildNavTabs le pasa avisos, la ruta actual y la evaluación', () => {
    const start = SCRIPT.indexOf('buildNavTabs({')
    expect(start).toBeGreaterThanOrEqual(0)
    const call = SCRIPT.slice(start, SCRIPT.indexOf('})', start))
    expect(call).toContain('path: route.path')
    expect(call).toContain('evaluationEligible: progressionStore.evaluationEligible')
    expect(call).toContain('notices:')
  })
})

describe('MainLayout: apertura automática de "Empezá acá" (D-03, D-04)', () => {
  const FROM = SCRIPT.indexOf('decideIntroAutoOpen(')

  it('decide con la función pura, con el gate y el intento ya hecho como entradas', () => {
    expect(FROM).toBeGreaterThanOrEqual(0)
    const call = SCRIPT.slice(FROM, SCRIPT.indexOf('})', FROM))
    expect(call).toContain('gate')
    expect(call).toContain('alreadyChecked: introStoriesChecked')
    expect(call).toContain('profile')
  })

  it('el watch observa el perfil y consentStore.gate', () => {
    const start = SCRIPT.lastIndexOf('watch(', FROM)
    expect(start).toBeGreaterThanOrEqual(0)
    const head = SCRIPT.slice(start, FROM)
    expect(head).toContain('() => userStore.profile')
    expect(head).toContain('() => consentStore.gate')
    // Fase 222.1 (DP-8): también cuando llega el estado de El comienzo.
    expect(head).toContain('() => comienzoStore.loaded')
  })

  it('pasa el estado de El comienzo a la función pura (222.1, DP-8)', () => {
    const wait = SCRIPT.indexOf("if (decision === 'wait')", FROM)
    expect(wait).toBeGreaterThan(FROM)
    const call = SCRIPT.slice(FROM, wait)
    expect(call).toContain('comienzo: comienzoAutoOpenStatus(')
    expect(call).toContain('loaded: comienzoStore.loaded')
    expect(call).toContain('ok: comienzoStore.lastLoadOk')
    expect(call).toContain('state: comienzoStore.state')
  })

  it('la regla de quién tiene la tarjeta no se duplica en el layout (222.1, DP-8)', () => {
    expect(SCRIPT).not.toContain('state.eligible')
    expect(SCRIPT).not.toContain('comienzoStore.state?.eligible')
    expect(SCRIPT).not.toContain('comienzoStore.state.eligible')
  })

  it('navega solo con INTRO_AUTO_OPEN_ROUTE: ni a mano a las historias ni a la portada', () => {
    expect(SCRIPT).toContain('router.push(INTRO_AUTO_OPEN_ROUTE)')
    expect(SCRIPT).not.toContain("router.push({ name: 'guia' })")
    expect(SCRIPT).not.toContain("name: 'guia-inicio'")
    expect(SCRIPT).not.toContain("name: 'guia'")
  })

  it('no queda ninguna condición del perfil ni del gate escrita en la apertura', () => {
    expect(SCRIPT).not.toContain('profile.introStoriesSeenAt')
    expect(SCRIPT).not.toContain('profile.onboardingCompleted')
    expect(SCRIPT).not.toContain("gate === 'handled'")
    expect(SCRIPT).not.toContain("gate === 'pending'")
    expect(SCRIPT).not.toContain("gate === 'unknown'")
  })

  it('"wait" sale ANTES de marcar el intento y el intento se marca antes de navegar (D-04)', () => {
    const wait = SCRIPT.indexOf("if (decision === 'wait') return", FROM)
    const mark = SCRIPT.indexOf('introStoriesChecked = true', FROM)
    const push = SCRIPT.indexOf('router.push(INTRO_AUTO_OPEN_ROUTE)', FROM)
    expect(wait).toBeGreaterThanOrEqual(0)
    expect(mark).toBeGreaterThanOrEqual(0)
    expect(push).toBeGreaterThanOrEqual(0)
    expect(wait).toBeLessThan(mark)
    expect(mark).toBeLessThan(push)
  })

  it('el intento se marca en un solo lugar', () => {
    expect(SCRIPT.match(/introStoriesChecked = true/g) ?? []).toHaveLength(1)
  })

  it('la navegación vive dentro de la rama decision === "open"', () => {
    const open = SCRIPT.indexOf("decision === 'open'", FROM)
    const push = SCRIPT.indexOf('router.push(INTRO_AUTO_OPEN_ROUTE)', FROM)
    expect(open).toBeGreaterThanOrEqual(0)
    expect(open).toBeLessThan(push)
    const between = SCRIPT.slice(open, push)
    expect(between).not.toContain(';')
    expect(between).not.toContain('}')
  })
})

describe('MainLayout: lo demás del layout sigue intacto', () => {
  it('la cola de avisos y el pedido de reseña siguen esperando el gate (219.1, T-220-20)', () => {
    expect(SCRIPT).toContain("gate === 'clear' && authStore.isAuthenticated")
    expect(SCRIPT).toContain('maybeRequestReview')
    expect(SCRIPT).toContain("consentStore.gate === 'clear'")
  })

  it('isNewMember se sigue usando solo para el tip del QR', () => {
    expect(SCRIPT.match(/isNewMember\(/g) ?? []).toHaveLength(1)
    expect(SCRIPT).toContain('isNewMember(userStore.profile?.memberSince)')
  })
})

describe('MainLayout: cierre de sesión (T-220-01)', () => {
  it('limpia el resumen del plan junto a los demás reset, en la rama de logout', () => {
    expect(SCRIPT.match(/planSummaryStore\.reset\(\)/g) ?? []).toHaveLength(1)
    const encuentros = SCRIPT.indexOf('encuentrosStore.reset()')
    const plan = SCRIPT.indexOf('planSummaryStore.reset()')
    expect(encuentros).toBeGreaterThanOrEqual(0)
    expect(plan).toBeGreaterThan(encuentros)
    // Entre uno y otro no se cierra la rama; y antes del cierre del watch no hay otro bloque.
    expect(SCRIPT.slice(encuentros, plan)).not.toContain('}')
    const close = SCRIPT.indexOf('{ immediate: true }', plan)
    expect(close).toBeGreaterThan(plan)
    const tail = SCRIPT.slice(plan, close)
    expect(tail).toContain('inboxStore.reset()')
    // La rama de logout es la `else` del watch de isAuthenticated.
    const branch = SCRIPT.lastIndexOf('} else {', plan)
    expect(branch).toBeGreaterThanOrEqual(0)
    expect(SCRIPT.slice(branch, plan)).toContain('avisosStore.reset()')
  })

  it('limpia El comienzo en la rama de logout (222.1, T-222.1-29)', () => {
    expect(SCRIPT.match(/comienzoStore\.reset\(\)/g) ?? []).toHaveLength(1)
    const reset = SCRIPT.indexOf('comienzoStore.reset()')
    expect(reset).toBeGreaterThanOrEqual(0)
    // La rama de logout es la `else` del watch de isAuthenticated.
    const branch = SCRIPT.lastIndexOf('} else {', reset)
    expect(branch).toBeGreaterThanOrEqual(0)
    expect(SCRIPT.slice(branch, reset)).toContain('avisosStore.reset()')
    // Sin cerrar la rama entre el `else` y el reset.
    expect(SCRIPT.slice(branch + 1, reset)).not.toContain('}')
  })

  it('el layout no marca "visto" ni toca el pedido del resumen (D-13)', () => {
    expect(SCRIPT).not.toContain('markPlanSummarySeen')
    expect(SCRIPT).not.toContain('plan-summary')
  })
})

describe('MainLayout: aspecto del punto (DP-23)', () => {
  it('.tab-dot usa el mixin compartido y ya no escribe los valores a mano', () => {
    const start = STYLE.indexOf('.tab-dot {')
    expect(start).toBeGreaterThanOrEqual(0)
    const rule = STYLE.slice(start, STYLE.indexOf('}', start))
    expect(rule).toContain('@include pd-novelty-dot')
    expect(STYLE).not.toContain('box-shadow: 0 0 0 2px #7e4529')
    expect(STYLE).not.toContain('#f0e6d6')
  })
})

describe('MainLayout: punto de Ágora (221 D-24)', () => {
  it('buildNavTabs recibe agoraUnseen ligado al conteo del store de Ágora', () => {
    const call = SCRIPT.slice(SCRIPT.indexOf('buildNavTabs({'))
    expect(call.slice(0, call.indexOf('})'))).toContain('agoraUnseen: agoraStore.unseenCount')
  })

  it('la plantilla no cambia: el punto se dibuja con tab.dot en la barra y en el riel', () => {
    expect(DOT_TAGS).toHaveLength(2)
  })
})

describe('MainLayout: el conteo del punto de Ágora espera al consentimiento (221 D-24, 220 D-04)', () => {
  it('se pide dentro del watch de consentStore.gate, en la rama clear con sesión iniciada', () => {
    const evaluate = SCRIPT.indexOf('avisosStore.evaluate()')
    expect(evaluate).toBeGreaterThanOrEqual(0)
    const start = SCRIPT.lastIndexOf('watch(', evaluate)
    const end = SCRIPT.indexOf('{ immediate: true }', evaluate)
    const block = SCRIPT.slice(start, end)
    expect(block).toContain('() => consentStore.gate')
    expect(block).toMatch(
      /if \(gate === 'clear' && authStore\.isAuthenticated\) \{[^}]*void agoraStore\.refreshUnseenCount\(\)/,
    )
  })

  it('no se pide en el watch de isAuthenticated (ahí no se sabe si hay un pop-up pendiente)', () => {
    const login = SCRIPT.indexOf('void inboxStore.refreshCount()')
    expect(login).toBeGreaterThanOrEqual(0)
    const start = SCRIPT.lastIndexOf('watch(', login)
    const end = SCRIPT.indexOf('{ immediate: true }', login)
    expect(SCRIPT.slice(start, end)).not.toContain('refreshUnseenCount(')
  })

  it('onVisibilityChange lo vuelve a pedir, solo con consentStore.gate en clear', () => {
    const start = SCRIPT.indexOf('function onVisibilityChange(): void {')
    expect(start).toBeGreaterThanOrEqual(0)
    const body = SCRIPT.slice(start, SCRIPT.indexOf('\n}\n', start))
    expect(body).toMatch(
      /if \(consentStore\.gate === 'clear'\)\s*\{?\s*void agoraStore\.refreshUnseenCount\(\)/,
    )
    expect(body.match(/refreshUnseenCount\(/g) ?? []).toHaveLength(1)
  })

  it('al cerrar sesión se vacía lo de Ágora, en la rama de logout', () => {
    expect(SCRIPT.match(/agoraStore\.reset\(\)/g) ?? []).toHaveLength(1)
    const reset = SCRIPT.indexOf('agoraStore.reset()')
    const branch = SCRIPT.lastIndexOf('} else {', reset)
    expect(branch).toBeGreaterThanOrEqual(0)
    expect(SCRIPT.slice(branch, reset)).toContain('avisosStore.reset()')
  })
})

describe('MainLayout: El comienzo se carga después del consentimiento (222.1, DP-8, T-222.1-31)', () => {
  it('el load() está dentro del if de la rama clear del watch de consentStore.gate', () => {
    // Dos lugares: este watch y el regreso a primer plano (onVisibilityChange, más abajo).
    expect(SCRIPT.match(/void comienzoStore\.load\(\)/g) ?? []).toHaveLength(2)
    const evaluate = SCRIPT.indexOf('avisosStore.evaluate()')
    expect(evaluate).toBeGreaterThanOrEqual(0)
    const start = SCRIPT.lastIndexOf('watch(', evaluate)
    const end = SCRIPT.indexOf('{ immediate: true }', evaluate)
    const block = SCRIPT.slice(start, end)
    expect(block).toContain('() => consentStore.gate')
    expect(block).toMatch(
      /if \(gate === 'clear' && authStore\.isAuthenticated\) \{[^}]*void comienzoStore\.load\(\)/,
    )
  })

  it('no se carga en el watch de isAuthenticated (ahí no se sabe si hay un pop-up pendiente)', () => {
    const login = SCRIPT.indexOf('void inboxStore.refreshCount()')
    expect(login).toBeGreaterThanOrEqual(0)
    const start = SCRIPT.lastIndexOf('watch(', login)
    const end = SCRIPT.indexOf('{ immediate: true }', login)
    expect(SCRIPT.slice(start, end)).not.toContain('comienzoStore.load(')
  })

  it('el layout no lo pide en ningún otro lugar (solo el watch del gate y el regreso a primer plano)', () => {
    expect(SCRIPT.match(/comienzoStore\.load\(/g) ?? []).toHaveLength(2)
  })

  it('onVisibilityChange lo vuelve a pedir al volver a primer plano, solo con consentStore.gate en clear', () => {
    const start = SCRIPT.indexOf('function onVisibilityChange(): void {')
    expect(start).toBeGreaterThanOrEqual(0)
    const body = SCRIPT.slice(start, SCRIPT.indexOf('\n}\n', start))
    expect(body).toMatch(
      /if \(consentStore\.gate === 'clear'\)\s*\{?\s*void comienzoStore\.load\(\)/,
    )
    // Y solo cuando la app está visible con sesión: es el cuerpo del `if` de visibilidad.
    expect(body).toContain("document.visibilityState === 'visible' && authStore.isAuthenticated")
    expect(body.indexOf('comienzoStore.load(')).toBeGreaterThan(
      body.indexOf("document.visibilityState === 'visible'"),
    )
  })
})

describe('MainLayout: la pieza lista para compartir (fase 223, D-09, T-223-61)', () => {
  it('el splash está montado una sola vez, después del vencimiento del plan y antes de los avisos del staff', () => {
    expect(TEMPLATE.match(/<SharePieceSplash\s*\/>/g) ?? []).toHaveLength(1)
    const expiry = TEMPLATE.indexOf('<PlanExpiryDialog />')
    const splash = TEMPLATE.indexOf('<SharePieceSplash />')
    const aviso = TEMPLATE.indexOf('<AvisoPromptDialog />')
    expect(expiry).toBeGreaterThanOrEqual(0)
    expect(splash).toBeGreaterThan(expiry)
    expect(aviso).toBeGreaterThan(splash)
  })

  it('los pop-ups de siempre siguen montados', () => {
    for (const tag of [
      '<CommunityConsentDialog />',
      '<PushPermissionDialog />',
      '<ImprovementPromptDialog />',
      '<RatingPromptDialog />',
      '<PlanExpiryDialog />',
      '<AvisoPromptDialog />',
      '<AddressPromptDialog />',
    ]) {
      expect(TEMPLATE).toContain(tag)
    }
  })

  it('al cerrar sesión se limpia la pieza pendiente, en la misma rama que el reset de los avisos', () => {
    expect(SCRIPT.match(/sharePieceStore\.reset\(\)/g) ?? []).toHaveLength(1)
    expect(SCRIPT).toContain('const sharePieceStore = useSharePieceStore()')
    const reset = SCRIPT.indexOf('sharePieceStore.reset()')
    const branch = SCRIPT.lastIndexOf('} else {', reset)
    expect(branch).toBeGreaterThanOrEqual(0)
    expect(SCRIPT.slice(branch, reset)).toContain('avisosStore.reset()')
    expect(SCRIPT.slice(branch + 1, reset)).not.toContain('}')
  })

  it('no hay un segundo pedido de avisos ni otra forma de abrir la pieza desde el layout', () => {
    expect(SCRIPT.match(/avisosStore\.evaluate\(\)/g) ?? []).toHaveLength(1)
    expect(SCRIPT).not.toContain("name: 'compartir'")
  })
})

describe('MainLayout: sin avisos encima de Compartir al volver de la cámara', () => {
  it('la cola de avisos no se evalúa si la apertura arrancó volviendo a Compartir', () => {
    expect(SCRIPT).toContain('if (!sharePieceStore.resumed) void avisosStore.evaluate()')
    // Es la única llamada: no queda otra sin la condición.
    expect(SCRIPT.match(/avisosStore\.evaluate\(\)/g) ?? []).toHaveLength(1)
  })
})
