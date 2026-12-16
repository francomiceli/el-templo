import { describe, it, expect } from 'vitest'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { caminoRichParts } from 'src/modules/camino/camino-content'
import {
  parseHtml,
  parseSketchFeedback,
  parseSketchScreens,
  parseSketchTotal,
  textOf,
  findAll,
  richTextOf,
  type ParsedScreen,
} from './sketch-html'

// Fase 228, plan 10 (R-04 / T-18 / F-05). Dos partes:
//  1. El parser propio de los HTML de los sketches (con un HTML chico de ejemplo).
//  2. El contenido de la app (`camino-content.ts`) contra los HTML aprobados 063 a 069.

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const sketchHtmlPath = (sketch: string): string =>
  join(appRoot, '..', '.planning', 'sketches', sketch, 'index.html')

// ───────────────────────── Parte 1: el parser ─────────────────────────

/** Una pantalla mínima: el cuerpo va dentro de `section.screen`. */
const screen = (n: number, cls: string, inner: string, attrs = ''): string =>
  `<section class="screen ${cls}" data-s="${n}"${attrs ? ` ${attrs}` : ''}>${inner}</section>`

const page = (sections: string, script = ''): string =>
  `<!doctype html><html><head><title>t &amp; t</title><style>.a > .b { color: red }</style></head>` +
  `<body><p>fuera de las pantallas</p>${sections}<script>${script}</script></body></html>`

const SKIP = '<div class="top"><div class="dots"></div><span class="skip">Saltear</span></div>'

describe('parser propio de los sketches', () => {
  describe('árbol y entidades', () => {
    it('una etiqueta de cierre que no corresponde lanza con la etiqueta', () => {
      expect(() => parseHtml('<div><span>x</div></span>')).toThrow(/<\/div>/)
      expect(() => parseHtml('<div>x</div></div>')).toThrow(/<\/div>/)
    })

    it('una etiqueta sin cerrar lanza', () => {
      expect(() => parseHtml('<div><p>x</p>')).toThrow(/<div>/)
    })

    it('un «<» suelto lanza', () => {
      expect(() => parseHtml('<p>a < b</p>')).toThrow(/'<' suelto/)
    })

    it('decodifica las entidades y deja &nbsp; como U+00A0 sin colapsarlo', () => {
      const root = parseHtml(
        '<p class="x">&amp; &lt;b&gt; &quot;q&quot; &#39;s&#39; &apos; &#233; &#xE9; a&nbsp;&nbsp;b</p>',
      )
      const p = findAll(root, (el) => el.tag === 'p')[0]!
      expect(textOf(p)).toBe("& <b> \"q\" 's' ' é é a  b")
    })

    it('una entidad desconocida lanza', () => {
      expect(() => parseHtml('<p>&foo;</p>')).toThrow(/&foo;/)
    })

    it('colapsa solo espacios ASCII y recorta', () => {
      const root = parseHtml('<p>\n   uno \t dos\n</p>')
      expect(textOf(findAll(root, (el) => el.tag === 'p')[0]!)).toBe('uno dos')
    })

    it('un «>» dentro de un atributo entre comillas no corta la etiqueta', () => {
      const root = parseHtml('<div data-x="a > b" class=\'k l\'>t</div><br/><img src="a.webp">')
      const div = findAll(root, (el) => el.tag === 'div')[0]!
      expect(div.attrs['data-x']).toBe('a > b')
      expect(div.classes).toEqual(['k', 'l'])
      expect(findAll(root, (el) => el.tag === 'img')).toHaveLength(1)
    })

    it('ignora doctype, comentarios, script y style', () => {
      const root = parseHtml('<!doctype html><!-- <p>x</p> --><style>p { }</style><p>ok</p>')
      expect(findAll(root, (el) => el.tag === 'p')).toHaveLength(1)
    })
  })

  describe('texto con marcas', () => {
    it('.body con <b> da **…**', () => {
      const root = parseHtml('<p class="body">En <b>Reservas</b> elegís el día.</p>')
      expect(richTextOf(findAll(root, (el) => el.tag === 'p')[0]!)).toBe(
        'En **Reservas** elegís el día.',
      )
    })

    it('un ícono dentro del texto da [icon:x] y el número del paso se saltea', () => {
      const root = parseHtml(
        '<div class="step"><span class="n">2</span>Tocá el <span class="mi">help_outline</span> de cada bloque</div>',
      )
      expect(richTextOf(findAll(root, (el) => el.tag === 'div')[0]!)).toBe(
        'Tocá el [icon:help_outline] de cada bloque',
      )
    })

    it('un elemento inline que no se conoce lanza', () => {
      const root = parseHtml('<p class="body">a <i>b</i></p>')
      expect(() => richTextOf(findAll(root, (el) => el.tag === 'p')[0]!)).toThrow(/<i>/)
    })
  })

  describe('pantallas: detección de kind', () => {
    const kinds = (sections: string): string[] =>
      parseSketchScreens(page(sections)).map((s: ParsedScreen) => s.kind)

    it('cada marca da su kind', () => {
      const html = [
        screen(1, 'cine', `${SKIP}<div class="lines"><div class="ph"><p>x</p></div></div>`),
        screen(
          2,
          'quiz',
          `${SKIP}<div class="opts"><div class="opt">A<span class="mi"></span></div></div>`,
          'data-correct="A" data-ok="o" data-bad="b"',
        ),
        screen(3, 'goal', `${SKIP}<div class="opt">G<span class="mi">check_circle</span></div>`),
        screen(
          4,
          'pain',
          `${SKIP}<p class="frame-line">L</p><div class="opt">P<span class="mi">check_circle</span></div><p class="reflect">R</p>`,
        ),
        screen(
          5,
          '',
          `${SKIP}<div class="close-wrap"><h2 class="close-t">C</h2></div><div class="close-cta"><span class="btn">B</span></div>`,
        ),
        screen(6, '', `${SKIP}<div class="close-wrap welcome"><h2 class="close-t">W</h2></div>`),
        screen(7, '', `${SKIP}<div class="col"><p class="frame-line">K</p></div>`),
      ].join('')
      expect(kinds(html)).toEqual([
        'apertura',
        'pregunta',
        'objetivo',
        'dolor',
        'cierre',
        'bienvenida',
        'lamina',
      ])
    })

    it('el dolor pasa el .frame-line a lead y deja kicker en null', () => {
      const html = page(
        screen(
          1,
          'pain',
          `${SKIP}<p class="frame-line">Según antes:</p><h2 class="q-title">¿Qué?</h2><div class="opt">P<span class="mi">check_circle</span></div><p class="reflect">R</p><span class="btn">Listo</span>`,
        ),
      )
      expect(parseSketchScreens(html)[0]).toMatchObject({
        kind: 'dolor',
        kicker: null,
        lead: 'Según antes:',
        options: ['P'],
        answer: 'R',
      })
    })
  })

  describe('pantallas: extracción', () => {
    it('lámina con pasos, capturas, aro y figura de tipos', () => {
      const html = page(
        screen(
          1,
          '',
          `${SKIP}<div class="col"><div class="frame"><div class="card">` +
            '<p class="frame-line">Tu app</p><h2 class="q-title" style="margin-bottom:8px">Título</h2>' +
            '<p class="body">Uno <b>dos</b>.</p></div></div>' +
            '<ul class="types"><li class="type"><span class="mi">link</span>Combos</li></ul>' +
            '<p class="body">Después.</p>' +
            '<div class="step"><span class="n">1</span>Primero</div>' +
            '<div class="shot tall"><div class="in"><img src="assets/a.webp" alt="Alt A">' +
            '<div class="ring" style="left:60.5%; top:-3%; width:19%; height:106%"></div></div></div>' +
            '<div class="step"><span class="n">2</span>Segundo</div>' +
            '</div><div class="hint">Tocá para seguir</div>',
        ),
      )
      expect(parseSketchScreens(html)[0]).toStrictEqual({
        n: 1,
        kind: 'lamina',
        kicker: 'Tu app',
        title: 'Título',
        paragraphs: ['Uno **dos**.', 'Después.'],
        skip: true,
        primary: null,
        secondary: null,
        hint: 'Tocá para seguir',
        steps: [
          {
            n: '1',
            text: 'Primero',
            image: {
              src: 'a.webp',
              alt: 'Alt A',
              size: 'tall',
              ring: { left: 60.5, top: -3, width: 19, height: 106 },
            },
          },
          { n: '2', text: 'Segundo', image: null },
        ],
        figure: { kind: 'tipos', items: [{ icon: 'link', text: 'Combos' }] },
        figureAt: 1,
      })
    })

    it('figuras de bloques y de semanas', () => {
      const html = page(
        screen(
          1,
          '',
          `${SKIP}<div class="blocks"><div class="blk"><span class="n">1</span><div><div class="role">R</div><div class="name">N</div><div class="desc">D</div></div></div></div>`,
        ) +
          screen(
            2,
            '',
            `${SKIP}<div class="weeks"><i style="height:46%"></i><i class="soft" style="height:38%"></i></div><p class="weeks-cap">cap</p><p class="body">B</p>`,
          ),
      )
      const [a, b] = parseSketchScreens(html)
      expect(a).toMatchObject({
        figure: { kind: 'bloques', items: [{ label: 'R', title: 'N', text: 'D' }] },
        figureAt: 0,
      })
      expect(b).toMatchObject({
        figure: {
          kind: 'semanas',
          bars: [
            { height: 46, soft: false },
            { height: 38, soft: true },
          ],
          caption: 'cap',
        },
        figureAt: 0,
        paragraphs: ['B'],
      })
    })

    it('bienvenida con estados de los números romanos, y cierre con moneda', () => {
      const html = page(
        screen(
          1,
          '',
          `${SKIP}<div class="close-wrap welcome"><div class="romans"><i class="done">I</i><i class="next">II</i><i class="">III</i><i>IV</i><i class="done now">V</i></div><h2 class="close-t">T</h2></div>`,
        ) +
          screen(
            2,
            '',
            `${SKIP}<div class="close-wrap"><div class="coin"><div><div class="num">+5<sup>✦</sup></div><div class="lab">AURA</div></div></div><h2 class="close-t">T</h2></div><div class="close-cta"><span class="btn">B</span><span class="ghost">G</span></div>`,
          ),
      )
      const [a, b] = parseSketchScreens(html)
      expect(a).toMatchObject({
        kind: 'bienvenida',
        romans: ['I', 'II', 'III', 'IV', 'V'],
        romanStates: ['done', 'next', 'none', 'none', 'done-now'],
        coin: null,
      })
      expect(b).toMatchObject({
        kind: 'cierre',
        romans: [],
        coin: { amount: '+5', symbol: '✦', label: 'AURA' },
        primary: 'B',
        secondary: 'G',
      })
    })

    it('apertura: las frases en sus dos líneas', () => {
      const html = page(
        screen(
          1,
          'cine',
          `${SKIP}<div class="lines"><div class="ph"><p>a</p><p>b</p></div><div class="ph big"><p>c</p><div class="rule"></div></div></div>`,
        ),
      )
      expect(parseSketchScreens(html)[0]).toMatchObject({ phrases: [['a', 'b'], ['c']] })
    })

    it('pregunta: opciones sin el ícono, y correct/ok/bad de los atributos', () => {
      const html = page(
        screen(
          1,
          'quiz',
          `${SKIP}<p class="frame-line">Pregunta 1 de 2</p><h2 class="q-title">¿Q?</h2><div class="opts"><div class="opt">Sí<span class="mi"></span></div><div class="opt">No, &amp; más<span class="mi"></span></div></div><p class="feedback"></p><span class="btn">Seguir</span>`,
          'data-correct="No, &amp; más" data-ok="Bien." data-bad="Mal."',
        ),
      )
      expect(parseSketchScreens(html)[0]).toMatchObject({
        kind: 'pregunta',
        options: ['Sí', 'No, & más'],
        correct: 'No, & más',
        ok: 'Bien.',
        bad: 'Mal.',
        primary: 'Seguir',
      })
    })
  })

  describe('pantallas: lo que tiene que fallar', () => {
    const quiz = (inner: string, attrs: string): string =>
      page(screen(3, 'quiz', `${SKIP}${inner}`, attrs))

    it('data-correct que no es el texto de ninguna opción', () => {
      const html = quiz(
        '<div class="opt">A<span class="mi"></span></div>',
        'data-correct="B" data-ok="o" data-bad="b"',
      )
      expect(() => parseSketchScreens(html)).toThrow(/data-correct «B»/)
    })

    it('texto suelto dentro de una pantalla', () => {
      const html = page(
        screen(4, '', `${SKIP}<div class="col"><p class="sobra">texto suelto</p></div>`),
      )
      expect(() => parseSketchScreens(html)).toThrow('pantalla 4: texto sin mapear «texto suelto»')
    })

    it('un .shot que no sigue a un .step', () => {
      const html = page(
        screen(
          2,
          '',
          `${SKIP}<div class="col"><div class="shot"><div class="in"><img src="assets/a.webp" alt="a"></div></div></div>`,
        ),
      )
      expect(() => parseSketchScreens(html)).toThrow(/pantalla 2: \.shot que no sigue a un \.step/)
    })

    it('más de un .frame-line, más de un título o más de una figura', () => {
      expect(() =>
        parseSketchScreens(
          page(screen(1, '', `${SKIP}<p class="frame-line">a</p><p class="frame-line">b</p>`)),
        ),
      ).toThrow(/2 \.frame-line/)
      expect(() =>
        parseSketchScreens(
          page(screen(1, '', `${SKIP}<h2 class="q-title">a</h2><h2 class="q-title">b</h2>`)),
        ),
      ).toThrow(/2 \.q-title/)
      expect(() =>
        parseSketchScreens(
          page(screen(1, '', `${SKIP}<h2 class="q-title">a</h2><h2 class="close-t">b</h2>`)),
        ),
      ).toThrow(/\.q-title y \.close-t/)
      expect(() =>
        parseSketchScreens(
          page(screen(1, '', `${SKIP}<ul class="types"></ul><div class="weeks"></div>`)),
        ),
      ).toThrow(/más de una figura/)
    })

    it('una figura que todavía no tiene parser', () => {
      for (const cls of ['stairs', 'rules', 'flist', 'earn', 'gift']) {
        const html = page(screen(5, '', `${SKIP}<div class="${cls}"></div>`))
        expect(() => parseSketchScreens(html)).toThrow(`figura sin parser: .${cls}`)
      }
    })

    it('un .skip que no dice «Saltear»', () => {
      const html = page(screen(1, '', '<span class="skip">Salir</span>'))
      expect(() => parseSketchScreens(html)).toThrow(/«Saltear»/)
    })

    it('un .feedback con texto en el HTML', () => {
      const html = quiz(
        '<div class="opt">A<span class="mi"></span></div><p class="feedback">hola</p>',
        'data-correct="A" data-ok="o" data-bad="b"',
      )
      expect(() => parseSketchScreens(html)).toThrow(/feedback/)
    })

    it('un HTML sin pantallas', () => {
      expect(() => parseSketchScreens(page(''))).toThrow(/ninguna section\.screen/)
    })
  })

  describe('script', () => {
    const script = `
      const TOTAL = 7
      fb.innerHTML = '<b>¡Correcto!</b> ' + sec.dataset.ok
      fb.innerHTML = '<b>Casi.</b> ' + sec.dataset.bad
    `
    it('parseSketchFeedback lee los dos encabezados', () => {
      expect(parseSketchFeedback(page('', script))).toEqual({ ok: '¡Correcto!', bad: 'Casi.' })
    })

    it('parseSketchTotal lee const TOTAL = N', () => {
      expect(parseSketchTotal(page('', script))).toBe(7)
    })

    it('si no están, lanzan', () => {
      expect(() => parseSketchFeedback(page(''))).toThrow(/feedback/)
      expect(() => parseSketchTotal(page(''))).toThrow(/TOTAL/)
    })
  })

  describe('caminoRichParts', () => {
    it('negrita', () => {
      expect(caminoRichParts('En **Reservas** elegís')).toEqual([
        { kind: 'text', value: 'En ' },
        { kind: 'bold', value: 'Reservas' },
        { kind: 'text', value: ' elegís' },
      ])
    })

    it('ícono', () => {
      expect(caminoRichParts('Tocá el [icon:help_outline] de cada bloque')).toEqual([
        { kind: 'text', value: 'Tocá el ' },
        { kind: 'icon', value: 'help_outline' },
        { kind: 'text', value: ' de cada bloque' },
      ])
    })

    it('texto sin marcas, y partes vacías no se emiten', () => {
      expect(caminoRichParts('hola')).toEqual([{ kind: 'text', value: 'hola' }])
      expect(caminoRichParts('**a**')).toEqual([{ kind: 'bold', value: 'a' }])
      expect(caminoRichParts('')).toEqual([])
    })

    it('marcas sin cerrar lanzan', () => {
      expect(() => caminoRichParts('a **b')).toThrow(/Marca sin cerrar/)
      expect(() => caminoRichParts('**a** y **b')).toThrow(/Marca sin cerrar/)
      expect(() => caminoRichParts('a [icon:help_outline')).toThrow(/Marca sin cerrar/)
    })
  })
})
