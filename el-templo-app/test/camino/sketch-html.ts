/**
 * Parser mínimo y propio de los HTML de los sketches de Tu camino (fase 228, F-05: sin dependencias nuevas).
 *
 * No es un parser de HTML general: entiende lo que los sketches 063 a 069 usan (etiquetas bien cerradas,
 * atributos entre comillas, entidades comunes) y FALLA ante todo lo que no sabe ubicar. En particular,
 * `parseSketchScreens` lanza si queda en una pantalla texto que ningún extractor tomó: así un cambio del
 * HTML (o un texto nuevo) no pasa sin que el contenido de la app lo refleje.
 */
import type {
  CaminoFigure,
  CaminoImage,
  CaminoRing,
  CaminoRomanState,
  CaminoScreen,
  CaminoStepItem,
} from 'src/modules/camino/camino-content'

// ───────────────────────────── Árbol ─────────────────────────────

export interface ElementNode {
  type: 'element'
  tag: string
  attrs: Record<string, string>
  classes: string[]
  children: HtmlNode[]
  parent: ElementNode | null
}

export interface TextNode {
  type: 'text'
  /** Ya decodificado (entidades), sin colapsar. */
  value: string
  consumed: boolean
}

export type HtmlNode = ElementNode | TextNode

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
])

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

/** Decodifica `&amp; &lt; &gt; &quot; &#39; &apos; &#233; &#xE9; &nbsp;`. Una entidad desconocida lanza. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#x')) return String.fromCodePoint(parseInt(body.slice(2), 16))
    if (body.startsWith('#')) return String.fromCodePoint(parseInt(body.slice(1), 10))
    const named = NAMED_ENTITIES[body]
    if (named === undefined) throw new Error(`entidad desconocida ${whole}`)
    return named
  })
}

/** Colapsa solo espacios ASCII (no toca U+00A0) y recorta solo espacios ASCII. */
export function collapse(text: string): string {
  return text.replace(/[ \t\n\r\f]+/g, ' ').replace(/^ | $/g, '')
}

/** Quita doctype, comentarios, `<script>` y `<style>`. */
export function stripNonMarkup(html: string): string {
  return html
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
}

const TOKEN =
  /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*(\/?)>|([^<]+)|(<)/g

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/g

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const m of source.matchAll(ATTR)) {
    const name = (m[1] ?? '').toLowerCase()
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return attrs
}

/** Arma el árbol. Devuelve un elemento raíz `#root`. */
export function parseHtml(html: string): ElementNode {
  const root: ElementNode = {
    type: 'element',
    tag: '#root',
    attrs: {},
    classes: [],
    children: [],
    parent: null,
  }
  let top = root
  for (const m of stripNonMarkup(html).matchAll(TOKEN)) {
    if (m[6] !== undefined) throw new Error("'<' suelto que no abre una etiqueta")
    if (m[5] !== undefined) {
      top.children.push({ type: 'text', value: decodeEntities(m[5]), consumed: false })
      continue
    }
    const closing = m[1] === '/'
    const tag = (m[2] ?? '').toLowerCase()
    if (closing) {
      if (top === root || top.tag !== tag) {
        throw new Error(`etiqueta de cierre </${tag}> sin abrir (abierta: <${top.tag}>)`)
      }
      top = top.parent as ElementNode
      continue
    }
    const attrs = parseAttrs(m[3] ?? '')
    const el: ElementNode = {
      type: 'element',
      tag,
      attrs,
      classes: (attrs.class ?? '').split(/\s+/).filter((c) => c !== ''),
      children: [],
      parent: top,
    }
    top.children.push(el)
    if (!VOID_TAGS.has(tag) && m[4] !== '/') top = el
  }
  if (top !== root) throw new Error(`etiqueta <${top.tag}> sin cerrar`)
  return root
}

// ───────────────────────────── Helpers ─────────────────────────────

export function isElement(node: HtmlNode): node is ElementNode {
  return node.type === 'element'
}

export function hasClass(node: HtmlNode, cls: string): boolean {
  return isElement(node) && node.classes.includes(cls)
}

const byClass =
  (cls: string) =>
  (el: ElementNode): boolean =>
    el.classes.includes(cls)

/** Descendientes que cumplen `pred`, en orden de documento. */
export function findAll(node: ElementNode, pred: (el: ElementNode) => boolean): ElementNode[] {
  const found: ElementNode[] = []
  const visit = (n: ElementNode): void => {
    for (const child of n.children) {
      if (!isElement(child)) continue
      if (pred(child)) found.push(child)
      visit(child)
    }
  }
  visit(node)
  return found
}

/** Un solo descendiente que cumple `pred` (o null). Más de uno → lanza. */
export function findOne(
  node: ElementNode,
  pred: (el: ElementNode) => boolean,
  what = 'elemento',
): ElementNode | null {
  const found = findAll(node, pred)
  if (found.length > 1) throw new Error(`hay ${found.length} ${what} y se esperaba uno`)
  return found[0] ?? null
}

function markConsumed(node: ElementNode): void {
  for (const child of node.children) {
    if (isElement(child)) markConsumed(child)
    else child.consumed = true
  }
}

/**
 * Texto de un elemento: concatena sus textos, colapsa y recorta. Marca consumido cada texto leído. Los
 * subárboles que cumplen `skip` se ignoran (pero se marcan consumidos).
 */
export function textOf(node: ElementNode, skip?: (el: ElementNode) => boolean): string {
  const parts: string[] = []
  const visit = (n: ElementNode): void => {
    for (const child of n.children) {
      if (!isElement(child)) {
        child.consumed = true
        parts.push(child.value)
      } else if (skip?.(child)) {
        markConsumed(child)
      } else {
        visit(child)
      }
    }
  }
  visit(node)
  return collapse(parts.join(''))
}

/** Texto con marcas: `<b>` → `**…**`, `.mi` → `[icon:…]`, `.n` (número de paso) se saltea. */
export function richTextOf(node: ElementNode): string {
  let out = ''
  for (const child of node.children) {
    if (!isElement(child)) {
      child.consumed = true
      out += child.value
    } else if (hasClass(child, 'n')) {
      markConsumed(child)
    } else if (hasClass(child, 'mi')) {
      const name = textOf(child)
      if (!/^[a-z_]+$/.test(name)) throw new Error(`ícono con nombre raro «${name}»`)
      out += `[icon:${name}]`
    } else if (child.tag === 'b') {
      out += `**${richTextOf(child)}**`
    } else {
      throw new Error(`elemento inline sin parser: <${child.tag}>`)
    }
  }
  return collapse(out)
}

/** Número del `prop:N%` de un atributo `style`. Si falta → lanza. */
export function percent(style: string | undefined, prop: string): number {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?\\d+(?:\\.\\d+)?)%`).exec(style ?? '')
  if (!m) throw new Error(`style sin ${prop} en %: «${style ?? ''}»`)
  return Number(m[1])
}

// ───────────────────────────── Pantallas ─────────────────────────────

type ScreenBase = Pick<
  CaminoScreen,
  'n' | 'kicker' | 'title' | 'paragraphs' | 'skip' | 'primary' | 'secondary' | 'hint'
>

/**
 * La moneda tal como la dibuja el HTML del sketch: con el monto («+5», «+20»). En el contenido de la app la moneda
 * ya no lleva monto (se resuelve en tiempo de ejecución, decisión de Franco del 16-12, plan 228-30).
 */
export interface ParsedCoin {
  amount: string
  symbol: string
  label: string
}

type WithParsedCoin<T> = T extends { coin: unknown }
  ? Omit<T, 'coin'> & { coin: ParsedCoin | null }
  : T

/** Como `CaminoScreen`, pero las opciones de objetivo y dolor son solo las etiquetas y la moneda lleva su monto. */
export type ParsedScreen =
  | WithParsedCoin<Exclude<CaminoScreen, { kind: 'objetivo' | 'dolor' }>>
  | (ScreenBase & { kind: 'objetivo'; options: string[] })
  | (ScreenBase & { kind: 'dolor'; lead: string; options: string[]; answer: string })

const FIGURE_CLASSES = [
  'blocks',
  'types',
  'weeks',
  'stairs',
  'rules',
  'flist',
  'earn',
  'gift',
] as const

function parseShot(shot: ElementNode, fail: (msg: string) => Error): CaminoImage {
  const inner = findOne(shot, byClass('in'), '.in de un .shot')
  if (!inner) throw fail('.shot sin .in')
  for (const child of inner.children) {
    if (isElement(child) && child.tag !== 'img' && !hasClass(child, 'ring')) {
      throw fail(`.shot con un <${child.tag}> que no se conoce`)
    }
  }
  const img = findOne(inner, (el) => el.tag === 'img', 'img de un .shot')
  if (!img) throw fail('.shot sin img')
  const src = img.attrs.src ?? ''
  if (!/^assets\/[^/]+$/.test(src)) throw fail(`img con src raro «${src}»`)
  const ringEl = findOne(inner, byClass('ring'), '.ring de un .shot')
  let ring: CaminoRing | null = null
  if (ringEl) {
    const style = ringEl.attrs.style
    ring = {
      left: percent(style, 'left'),
      top: percent(style, 'top'),
      width: percent(style, 'width'),
      height: percent(style, 'height'),
    }
  }
  return {
    src: src.slice('assets/'.length),
    alt: img.attrs.alt ?? '',
    size: shot.classes.includes('tall') ? 'tall' : shot.classes.includes('mid') ? 'mid' : 'full',
    ring,
  }
}

function parseSteps(sec: ElementNode, fail: (msg: string) => Error): CaminoStepItem[] {
  const claimed = new Set<ElementNode>()
  const steps = findAll(sec, byClass('step')).map((step) => {
    const nEl = findOne(step, byClass('n'), '.n de un .step')
    if (!nEl) throw fail('.step sin .n')
    const n = textOf(nEl)
    const text = richTextOf(step)
    const siblings = (step.parent?.children ?? []).filter(isElement)
    const next = siblings[siblings.indexOf(step) + 1]
    let image: CaminoImage | null = null
    if (next && hasClass(next, 'shot')) {
      claimed.add(next)
      image = parseShot(next, fail)
    }
    return { n, text, image }
  })
  for (const shot of findAll(sec, byClass('shot'))) {
    if (!claimed.has(shot)) throw fail('.shot que no sigue a un .step')
  }
  return steps
}

/** Un descendiente obligatorio (uno solo); si falta o hay más de uno → lanza con el número de pantalla. */
function need(
  node: ElementNode,
  pred: (el: ElementNode) => boolean,
  what: string,
  fail: (msg: string) => Error,
): ElementNode {
  const found = findOne(node, pred, what)
  if (!found) throw fail(`falta ${what}`)
  return found
}

function parseFigure(
  sec: ElementNode,
  fail: (msg: string) => Error,
): { figure: CaminoFigure | null; figureAt: number } {
  const known: readonly string[] = FIGURE_CLASSES
  const els = findAll(sec, (el) => el.classes.some((c) => known.includes(c)))
  if (els.length === 0) return { figure: null, figureAt: 0 }
  if (els.length > 1) throw fail('hay más de una figura')
  const el = els[0] as ElementNode

  const all = findAll(sec, () => true)
  const figureAt = all.slice(0, all.indexOf(el)).filter(byClass('body')).length

  if (el.classes.includes('blocks')) {
    const items = findAll(el, byClass('blk')).map((blk) => {
      const pick = (cls: string): string => {
        const found = findOne(blk, byClass(cls), `.${cls} de un .blk`)
        if (!found) throw fail(`.blk sin .${cls}`)
        return textOf(found)
      }
      const nEl = findOne(blk, byClass('n'), '.n de un .blk')
      if (nEl) textOf(nEl)
      return { label: pick('role'), title: pick('name'), text: pick('desc') }
    })
    return { figure: { kind: 'bloques', items }, figureAt }
  }
  if (el.classes.includes('types')) {
    const items = findAll(el, byClass('type')).map((li) => {
      const icon = findOne(li, byClass('mi'), '.mi de un .type')
      if (!icon) throw fail('.type sin .mi')
      return { icon: textOf(icon), text: textOf(li, byClass('mi')) }
    })
    return { figure: { kind: 'tipos', items }, figureAt }
  }
  if (el.classes.includes('stairs')) {
    const bars = findAll(el, (b) => b.tag === 'i').map((b) => {
      const on = b.classes.includes('on')
      const label = b.attrs['data-l']
      if (on && label === undefined) throw fail('escalón .on sin data-l')
      if (!on && label !== undefined) throw fail('escalón con data-l y sin .on')
      return { height: percent(b.attrs.style, 'height'), label: on ? (label ?? null) : null }
    })
    if (bars.length === 0) throw fail('.stairs sin escalones')
    const endsEl = findOne(sec, byClass('stairs-ends'), '.stairs-ends')
    if (!endsEl) throw fail('.stairs sin .stairs-ends')
    const spans = findAll(endsEl, (s) => s.tag === 'span').map((s) => textOf(s))
    const [lo, hi] = spans
    if (spans.length !== 2 || lo === undefined || hi === undefined) {
      throw fail(`.stairs-ends con ${spans.length} span y se esperaban 2`)
    }
    return { figure: { kind: 'escalones', bars, ends: [lo, hi] }, figureAt }
  }
  if (el.classes.includes('rules')) {
    const items = findAll(el, byClass('rule-i')).map((rule) => {
      const icon = findOne(rule, byClass('mi'), '.mi de un .rule-i')
      if (!icon) throw fail('.rule-i sin .mi')
      return { icon: textOf(icon), text: textOf(rule, byClass('mi')) }
    })
    if (items.length === 0) throw fail('.rules sin .rule-i')
    return { figure: { kind: 'reglas', items }, figureAt }
  }
  if (el.classes.includes('flist')) {
    const items = findAll(el, (li) => li.tag === 'li').map((li) => ({
      title: textOf(need(li, (e) => e.tag === 'b', 'b de un .flist li', fail)),
      text: textOf(need(li, (e) => e.tag === 'span', 'span de un .flist li', fail)),
    }))
    if (items.length === 0) throw fail('.flist sin li')
    return { figure: { kind: 'lista', items }, figureAt }
  }
  if (el.classes.includes('earn')) {
    const items = findAll(el, (li) => li.tag === 'li').map((li) => ({
      amount: textOf(need(li, byClass('amt'), '.amt de un .earn li', fail)),
      title: textOf(need(li, (e) => e.tag === 'b', 'b de un .earn li', fail)),
      text: textOf(need(li, byClass('d'), '.d de un .earn li', fail)),
    }))
    if (items.length === 0) throw fail('.earn sin li')
    return { figure: { kind: 'aura', items }, figureAt }
  }
  if (el.classes.includes('gift')) {
    const items = el.children.filter(isElement).map((div) => {
      if (div.tag !== 'div') throw fail(`.gift con un <${div.tag}> que no se conoce`)
      const amt = need(div, byClass('amt'), '.amt de un .gift div', fail)
      return { amount: textOf(amt), text: textOf(div, byClass('amt')) }
    })
    if (items.length === 0) throw fail('.gift sin div')
    return { figure: { kind: 'regalo', items }, figureAt }
  }
  const bars = findAll(el, (b) => b.tag === 'i').map((b) => ({
    height: percent(b.attrs.style, 'height'),
    soft: b.classes.includes('soft'),
  }))
  const cap = findOne(sec, byClass('weeks-cap'), '.weeks-cap')
  if (!cap) throw fail('.weeks sin .weeks-cap')
  return { figure: { kind: 'semanas', bars, caption: textOf(cap) }, figureAt }
}

function parseRomans(sec: ElementNode): { romans: string[]; romanStates: CaminoRomanState[] } {
  const wrap = findOne(sec, byClass('romans'), '.romans')
  const items = wrap ? findAll(wrap, (el) => el.tag === 'i') : []
  const romanStates = items.map((i): CaminoRomanState => {
    const done = i.classes.includes('done')
    const now = i.classes.includes('now')
    const next = i.classes.includes('next')
    if (done && now && !next) return 'done-now'
    if (done && !now && !next) return 'done'
    if (next && !done && !now) return 'next'
    if (!done && !now && !next) return 'none'
    throw new Error(`número romano con clases raras «${i.classes.join(' ')}»`)
  })
  return { romans: items.map((i) => textOf(i)), romanStates }
}

function parseCoin(sec: ElementNode, fail: (msg: string) => Error): ParsedCoin | null {
  const coin = findOne(sec, byClass('coin'), '.coin')
  if (!coin) return null
  const num = findOne(coin, byClass('num'), '.num')
  const sup = num ? findOne(num, (el) => el.tag === 'sup', 'sup de .num') : null
  const lab = findOne(coin, byClass('lab'), '.lab')
  if (!num || !sup || !lab) throw fail('.coin incompleta (.num, sup y .lab)')
  return {
    amount: textOf(num, (el) => el.tag === 'sup'),
    symbol: textOf(sup),
    label: textOf(lab),
  }
}

function parseScreen(sec: ElementNode): ParsedScreen {
  const n = Number(sec.attrs['data-s'])
  const fail = (msg: string): Error => new Error(`pantalla ${n}: ${msg}`)
  if (!Number.isInteger(n))
    throw new Error(`section.screen con data-s raro «${sec.attrs['data-s']}»`)
  const one = (cls: string): ElementNode | null => findOne(sec, byClass(cls), `.${cls}`)
  const text = (cls: string): string | null => {
    const el = one(cls)
    return el ? textOf(el) : null
  }

  // Ignorados explícitos: decoración sin texto.
  for (const cls of ['dots', 'ob-bg', 'ob-wash'])
    findAll(sec, byClass(cls)).forEach((e) => textOf(e))

  const frameLine = text('frame-line')
  const qTitle = text('q-title')
  const closeTitle = text('close-t')
  if (qTitle !== null && closeTitle !== null) throw fail('hay .q-title y .close-t')
  const paragraphs = findAll(sec, byClass('body')).map(richTextOf)
  const skipEl = one('skip')
  if (skipEl && textOf(skipEl) !== 'Saltear') throw fail('el .skip no dice «Saltear»')

  const base = {
    n,
    kicker: frameLine,
    title: qTitle ?? closeTitle,
    paragraphs,
    skip: skipEl !== null,
    primary: text('btn'),
    secondary: text('ghost'),
    hint: text('hint'),
  }

  const cls = sec.classes
  const closeWrap = one('close-wrap')
  const hasCta = one('close-cta') !== null
  const kind = cls.includes('cine')
    ? 'apertura'
    : cls.includes('quiz')
      ? 'pregunta'
      : cls.includes('goal')
        ? 'objetivo'
        : cls.includes('pain')
          ? 'dolor'
          : hasCta
            ? 'cierre'
            : closeWrap && closeWrap.classes.includes('welcome')
              ? 'bienvenida'
              : 'lamina'
  if (kind === 'lamina' && closeWrap) throw fail('.close-wrap que no es bienvenida ni cierre')

  const steps = parseSteps(sec, fail)
  const { figure, figureAt } = parseFigure(sec, fail)
  if (kind !== 'lamina' && (steps.length > 0 || figure !== null)) {
    throw fail('pasos o figura en una pantalla que no es una lámina')
  }

  let screen: ParsedScreen
  switch (kind) {
    case 'apertura': {
      // La bienvenida (`.greet`) va dentro de la frase final, pero es un campo aparte del contenido.
      const greetNodes = findAll(sec, byClass('greet')).flatMap((g) =>
        findAll(g, (el) => el.tag === 'p'),
      )
      const phrases = findAll(sec, byClass('ph')).map((ph) =>
        findAll(ph, (el) => el.tag === 'p' && !greetNodes.includes(el)).map((p) => textOf(p)),
      )
      const greeting = greetNodes.map((p) => textOf(p))
      findAll(sec, byClass('rule')).forEach((e) => textOf(e))
      screen = { ...base, kind, phrases, greeting }
      break
    }
    case 'bienvenida':
    case 'cierre':
      screen = { ...base, kind, ...parseRomans(sec), coin: parseCoin(sec, fail) }
      break
    case 'lamina':
      screen = { ...base, kind, steps, figure, figureAt }
      break
    case 'pregunta': {
      const options = findAll(sec, byClass('opt')).map((o) => textOf(o, byClass('mi')))
      const correct = sec.attrs['data-correct']
      const ok = sec.attrs['data-ok']
      const bad = sec.attrs['data-bad']
      if (correct === undefined || ok === undefined || bad === undefined) {
        throw fail('pregunta sin data-correct, data-ok o data-bad')
      }
      if (!options.includes(correct)) throw fail(`data-correct «${correct}» no es ninguna opción`)
      const fb = one('feedback')
      if (fb && textOf(fb) !== '') throw fail('el .feedback del HTML tiene que estar vacío')
      screen = { ...base, kind, options, correct, ok, bad }
      break
    }
    case 'objetivo': {
      const options = findAll(sec, byClass('opt')).map((o) => textOf(o, byClass('mi')))
      screen = { ...base, kind, options }
      break
    }
    case 'dolor': {
      const options = findAll(sec, byClass('opt')).map((o) => textOf(o, byClass('mi')))
      const answer = text('reflect')
      if (frameLine === null || answer === null) throw fail('dolor sin .frame-line o sin .reflect')
      screen = { ...base, kicker: null, kind, lead: frameLine, options, answer }
      break
    }
  }

  const walk = (node: ElementNode): void => {
    for (const child of node.children) {
      if (isElement(child)) walk(child)
      else if (!child.consumed && collapse(child.value) !== '') {
        throw fail(`texto sin mapear «${collapse(child.value)}»`)
      }
    }
  }
  walk(sec)
  return screen
}

/** Las pantallas (`section.screen[data-s]`) del HTML, en orden. */
export function parseSketchScreens(html: string): ParsedScreen[] {
  const root = parseHtml(html)
  const sections = findAll(root, (el) => el.tag === 'section' && el.classes.includes('screen'))
  if (sections.length === 0) throw new Error('el HTML no tiene ninguna section.screen')
  return sections.map(parseScreen)
}

/**
 * Texto del `.skip` de cada pantalla, en orden de documento (`null` si la pantalla no tiene `.skip`).
 * `parseSketchScreens` ya exige que diga «Saltear»; esto deja el texto exacto para compararlo contra
 * `CAMINO_SKIP_LABEL` (228-13), sin sumar campos a `ParsedScreen`.
 */
export function parseSketchSkipLabels(html: string): (string | null)[] {
  const root = parseHtml(html)
  return findAll(root, (el) => el.tag === 'section' && el.classes.includes('screen')).map((sec) => {
    const skip = findOne(sec, byClass('skip'), '.skip')
    return skip ? textOf(skip) : null
  })
}

/** `{ ok, bad }` del `<script>`: las dos negritas de `'<b>…</b> ' + sec.dataset.ok|bad`. */
export function parseSketchFeedback(html: string): { ok: string; bad: string } {
  const pick = (key: 'ok' | 'bad'): string => {
    const m = new RegExp(`'<b>([^<]*)</b> ' \\+ sec\\.dataset\\.${key}`).exec(html)
    if (!m) throw new Error(`el <script> no tiene el feedback «${key}»`)
    return m[1] as string
  }
  return { ok: pick('ok'), bad: pick('bad') }
}

/** `const TOTAL = N` del `<script>`. */
export function parseSketchTotal(html: string): number {
  const m = /const TOTAL = (\d+)/.exec(html)
  if (!m) throw new Error('el <script> no tiene `const TOTAL = N`')
  return Number(m[1])
}
