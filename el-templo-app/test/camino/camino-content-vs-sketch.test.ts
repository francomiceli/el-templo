import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CAMINO_BACKGROUNDS,
  CAMINO_CHAPTERS,
  CAMINO_FEEDBACK,
  CAMINO_SKIP_LABEL,
  caminoChapter,
  caminoRichParts,
  type CaminoChapter,
  type CaminoScreen,
} from 'src/modules/camino/camino-content'
import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'
import { QUIZ_QUESTIONS_V2 } from 'src/modules/onboarding/types'
import {
  parseHtml,
  parseSketchFeedback,
  parseSketchScreens,
  parseSketchSkipLabels,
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

    it('figuras de escalones, reglas, lista, Aura y regalo, con su figureAt', () => {
      const html = page(
        screen(
          1,
          '',
          `${SKIP}<p class="body">A</p><div class="stairs" style="margin-top:30px"><i style="height:28%"></i><i class="on" data-l="tu versión" style="height:46%"></i></div>` +
            '<div class="stairs-ends"><span>más simple</span><span>más difícil</span></div><p class="body">B</p>',
        ) +
          screen(
            2,
            '',
            `${SKIP}<p class="body">A</p><div class="rules"><div class="rule-i"><span class="mi">timer</span>contra el reloj</div></div><p class="body">B</p>`,
          ) +
          screen(
            3,
            '',
            `${SKIP}<ul class="flist"><li><b>I Go, You Go</b><span>Uno trabaja.</span></li></ul><p class="body">B</p>`,
          ) +
          screen(
            4,
            '',
            `${SKIP}<p class="body">A</p><ul class="earn"><li><span class="amt">+5 ✦</span><div><b>Venir</b><span class="d">Con el QR.</span></div></li></ul>`,
          ) +
          screen(
            5,
            '',
            `${SKIP}<p class="body">A</p><div class="gift"><div><span class="amt">+2 ✦</span>tu compañero</div><div><span class="amt">+1 ✦</span>vos</div></div>`,
          ),
      )
      const [a, b, c, d, e] = parseSketchScreens(html)
      expect(a).toMatchObject({
        figure: {
          kind: 'escalones',
          bars: [
            { height: 28, label: null },
            { height: 46, label: 'tu versión' },
          ],
          ends: ['más simple', 'más difícil'],
        },
        figureAt: 1,
        paragraphs: ['A', 'B'],
      })
      expect(b).toMatchObject({
        figure: { kind: 'reglas', items: [{ icon: 'timer', text: 'contra el reloj' }] },
        figureAt: 1,
      })
      expect(c).toMatchObject({
        figure: { kind: 'lista', items: [{ title: 'I Go, You Go', text: 'Uno trabaja.' }] },
        figureAt: 0,
      })
      expect(d).toMatchObject({
        figure: {
          kind: 'aura',
          items: [{ amount: '+5 ✦', title: 'Venir', text: 'Con el QR.' }],
        },
        figureAt: 1,
      })
      expect(e).toMatchObject({
        figure: {
          kind: 'regalo',
          items: [
            { amount: '+2 ✦', text: 'tu compañero' },
            { amount: '+1 ✦', text: 'vos' },
          ],
        },
        figureAt: 1,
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
      expect(parseSketchScreens(html)[0]).toMatchObject({ phrases: [['a', 'b'], ['c']], greeting: [] })
    })

    it('apertura: la bienvenida va aparte de las frases', () => {
      const html = page(
        screen(
          1,
          'cine',
          `${SKIP}<div class="lines"><div class="ph big"><p>c</p><div class="rule"></div><div class="greet"><p>g1</p><p>g2</p></div></div></div>`,
        ),
      )
      expect(parseSketchScreens(html)[0]).toMatchObject({ phrases: [['c']], greeting: ['g1', 'g2'] })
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

    it('una clase de figura inventada no pasa: su texto queda sin mapear', () => {
      const html = page(screen(5, '', `${SKIP}<div class="figura-nueva"><b>sobra</b></div>`))
      expect(() => parseSketchScreens(html)).toThrow('pantalla 5: texto sin mapear «sobra»')
    })

    it('.stairs-ends con un solo span, o sin .stairs-ends, o un escalón .on sin data-l', () => {
      const stairs = (inner: string, ends: string): string =>
        page(screen(5, '', `${SKIP}<div class="stairs">${inner}</div>${ends}`))
      const bars = '<i style="height:28%"></i><i style="height:46%"></i>'
      expect(() =>
        parseSketchScreens(stairs(bars, '<div class="stairs-ends"><span>más simple</span></div>')),
      ).toThrow(/pantalla 5: \.stairs-ends con 1 span/)
      expect(() => parseSketchScreens(stairs(bars, ''))).toThrow(/sin \.stairs-ends/)
      expect(() =>
        parseSketchScreens(
          stairs(
            '<i class="on" style="height:28%"></i>',
            '<div class="stairs-ends"><span>a</span><span>b</span></div>',
          ),
        ),
      ).toThrow(/\.on sin data-l/)
      expect(() =>
        parseSketchScreens(
          stairs(
            '<i data-l="x" style="height:28%"></i>',
            '<div class="stairs-ends"><span>a</span><span>b</span></div>',
          ),
        ),
      ).toThrow(/data-l y sin \.on/)
    })

    it('un .rule-i sin ícono, un .earn li sin monto y un .gift con algo que no es div', () => {
      expect(() =>
        parseSketchScreens(
          page(
            screen(1, '', `${SKIP}<div class="rules"><div class="rule-i">solo texto</div></div>`),
          ),
        ),
      ).toThrow(/\.rule-i sin \.mi/)
      expect(() =>
        parseSketchScreens(
          page(
            screen(
              1,
              '',
              `${SKIP}<ul class="earn"><li><div><b>T</b><span class="d">D</span></div></li></ul>`,
            ),
          ),
        ),
      ).toThrow(/falta \.amt/)
      expect(() =>
        parseSketchScreens(
          page(screen(1, '', `${SKIP}<div class="gift"><p><span class="amt">+1</span></p></div>`)),
        ),
      ).toThrow(/\.gift con un <p>/)
    })

    it('las figuras vacías lanzan', () => {
      const empties: [string, RegExp][] = [
        ['<ul class="flist"></ul>', /\.flist sin li/],
        ['<ul class="earn"></ul>', /\.earn sin li/],
        ['<div class="gift"></div>', /\.gift sin div/],
        ['<div class="rules"></div>', /\.rules sin \.rule-i/],
      ]
      for (const [inner, error] of empties) {
        expect(() => parseSketchScreens(page(screen(1, '', `${SKIP}${inner}`)))).toThrow(error)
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

// ───────────────────── Parte 2: el contenido contra los HTML ─────────────────────

const SKETCHES = [
  '063-splash-primer-login',
  '064-ping-pong-2-clase',
  '065-ping-pong-3-semana',
  '066-ping-pong-4-ejercicios',
  '067-ping-pong-5-formatos',
  '068-ping-pong-6-musculos',
  '069-ping-pong-7-aura',
]

/** Secuencia de kind por capítulo: se fija acá a mano, no se deriva del parser. */
const EXPECTED_KINDS: Record<string, string[]> = {
  '063-splash-primer-login': [
    'apertura',
    'lamina',
    'lamina',
    'pregunta',
    'pregunta',
    'objetivo',
    'cierre',
  ],
  '064-ping-pong-2-clase': ['bienvenida', 'lamina', 'lamina', 'pregunta', 'pregunta', 'cierre'],
  '065-ping-pong-3-semana': [
    'bienvenida',
    'lamina',
    'lamina',
    'pregunta',
    'pregunta',
    'dolor',
    'cierre',
  ],
  '066-ping-pong-4-ejercicios': [
    'bienvenida',
    'lamina',
    'lamina',
    'lamina',
    'pregunta',
    'pregunta',
    'cierre',
  ],
  '067-ping-pong-5-formatos': [
    'bienvenida',
    'lamina',
    'lamina',
    'lamina',
    'pregunta',
    'pregunta',
    'cierre',
  ],
  '068-ping-pong-6-musculos': ['bienvenida', 'lamina', 'lamina', 'pregunta', 'pregunta', 'cierre'],
  '069-ping-pong-7-aura': [
    'bienvenida',
    'lamina',
    'lamina',
    'lamina',
    'pregunta',
    'pregunta',
    'cierre',
  ],
}

const htmlCache = new Map<string, string>()
const sketchHtml = (sketch: string): string => {
  let html = htmlCache.get(sketch)
  if (html === undefined) {
    html = readFileSync(sketchHtmlPath(sketch), 'utf8')
    htmlCache.set(sketch, html)
  }
  return html
}
const sketchAsset = (sketch: string, file: string): string =>
  join(appRoot, '..', '.planning', 'sketches', sketch, 'assets', file)

const COIN_AMOUNT_AT_RUNTIME = '(se resuelve al ejecutar)'

/**
 * EXCEPCIÓN EXPLÍCITA Y ACOTADA — decisión de Franco del 16-12 (fase 228, plan 30): los montos y la presencia de la
 * moneda del cierre NO siguen el sketch. Los HTML aprobados dicen «+5» en el cierre del I, «+20» en el del VII y no
 * tienen moneda del II al VI; la app lleva la moneda en los SIETE cierres con el monto que acreditó el servidor
 * (+1, +6 en el que completa los siete, sin moneda si no se acreditó nada).
 *
 * Cubre SOLO el campo `coin` de las pantallas `cierre`. El resto de cada pantalla (textos, romanos, botones, todo)
 * se sigue comparando entero, y las pantallas que no son un cierre ni se tocan. Lo que sí se exige de la moneda:
 * que el contenido tenga la de siempre (`✦` y `AURA`) y que, donde el sketch dibuja una, el símbolo y el rótulo
 * sean los del sketch.
 */
const COIN_EXCEPTION = { symbol: '✦', label: 'AURA' } as const

function withoutCoin(screen: ParsedScreen): ParsedScreen {
  return screen.kind === 'cierre' ? { ...screen, coin: null } : screen
}

/** Las opciones de objetivo y dolor del contenido pasan a etiquetas, como las del HTML. */
function toParsed(screen: CaminoScreen): ParsedScreen {
  if (screen.kind === 'bienvenida' || screen.kind === 'cierre') {
    // La moneda del contenido no lleva monto: acá se le pone uno de relleno para poder tiparla como la del HTML.
    // Nunca se compara el monto (ver `COIN_EXCEPTION`).
    return {
      ...screen,
      coin: screen.coin === null ? null : { amount: COIN_AMOUNT_AT_RUNTIME, ...screen.coin },
    }
  }
  if (screen.kind === 'objetivo') {
    return { ...screen, options: screen.options.map((o) => o.label) }
  }
  if (screen.kind === 'dolor') {
    return { ...screen, options: screen.options.map((o) => o.label) }
  }
  return screen
}

/** Todos los textos de un valor, con su ruta (`screens.0.paragraphs.1`). */
function strings(value: unknown, path: string): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }]
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}.${i}`))
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`))
  }
  return []
}

function caminoGoalsOfApi(): string[] {
  const source = readFileSync(
    join(appRoot, '..', 'el-templo-api', 'src', 'modules', 'camino', 'rules.ts'),
    'utf8',
  )
  const list = /CAMINO_GOALS\s*=\s*\[([^\]]*)\]/.exec(source)
  if (!list)
    throw new Error('no se encontró CAMINO_GOALS en el-templo-api/src/modules/camino/rules.ts')
  return [...(list[1] ?? '').matchAll(/"([a-z_]+)"|'([a-z_]+)'/g)].map((m) => m[1] ?? m[2] ?? '')
}

describe('contenido de Tu camino contra los HTML aprobados', () => {
  it('los siete index.html de los sketches existen', () => {
    for (const sketch of SKETCHES) expect(existsSync(sketchHtmlPath(sketch)), sketch).toBe(true)
  })

  it('los capítulos son del 1 al 7, con su número romano y su título', () => {
    expect(CAMINO_CHAPTERS.map((c) => c.step)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(CAMINO_CHAPTERS.map((c) => c.roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
    expect(CAMINO_CHAPTERS.map((c) => c.title)).toEqual([
      'Tu app',
      'Cómo es una clase',
      'Tu semana',
      'Los ejercicios',
      'Los formatos',
      'Tus músculos',
      'El Aura y la comunidad',
    ])
    expect(CAMINO_CHAPTERS.map((c) => c.sketch)).toEqual(SKETCHES)
    expect(CAMINO_CHAPTERS.map((c) => c.screens.length)).toEqual([7, 6, 7, 7, 7, 6, 7])
    expect(CAMINO_CHAPTERS.flatMap((c) => c.screens)).toHaveLength(47)
  })

  it('caminoChapter busca por número y devuelve null si no hay', () => {
    expect(caminoChapter(2)?.roman).toBe('II')
    expect(caminoChapter(4)?.roman).toBe('IV')
    expect(caminoChapter(7)?.roman).toBe('VII')
    expect(caminoChapter(0)).toBeNull()
    expect(caminoChapter(8)).toBeNull()
    expect(caminoChapter(2.5)).toBeNull()
    expect(caminoChapter(1.5)).toBeNull()
    expect(caminoChapter(Number.NaN)).toBeNull()
  })

  it('los montos de Aura del capítulo VII salen de AURA_AMOUNTS_UI', () => {
    const laminas = (caminoChapter(7)?.screens ?? []).flatMap((s) =>
      s.kind === 'lamina' ? [s] : [],
    )
    const aura = laminas.map((s) => s.figure).find((f) => f?.kind === 'aura')
    const regalo = laminas.map((s) => s.figure).find((f) => f?.kind === 'regalo')
    if (aura?.kind !== 'aura') throw new Error('el capítulo VII no tiene la figura de Aura')
    if (regalo?.kind !== 'regalo') throw new Error('el capítulo VII no tiene la figura de regalo')
    expect(aura.items.map((i) => i.amount)).toEqual([
      `+${AURA_AMOUNTS_UI.attendance} ✦`,
      `+${AURA_AMOUNTS_UI.training} ✦`,
    ])
    expect(regalo.items.map((i) => i.amount)).toEqual([
      `+${AURA_AMOUNTS_UI.giftMember} ✦`,
      `+${AURA_AMOUNTS_UI.giftGiver} ✦`,
    ])
    const pregunta = caminoChapter(7)?.screens.find((s) => s.n === 6)
    if (pregunta?.kind !== 'pregunta') throw new Error('la pantalla 6 del VII no es una pregunta')
    expect(pregunta.ok).toBe(
      `Tu compañero suma +${AURA_AMOUNTS_UI.giftMember} ✦ y vos, +${AURA_AMOUNTS_UI.giftGiver} ✦.`,
    )
  })

  it('el cierre del VII tiene los siete romanos hechos, ninguno recién hecho, y moneda', () => {
    const cierre = caminoChapter(7)?.screens.at(-1)
    if (cierre?.kind !== 'cierre') throw new Error('la última pantalla del VII no es un cierre')
    expect(cierre.romanStates).toEqual(Array(7).fill('done'))
    expect(cierre.coin).toEqual({ symbol: '✦', label: 'AURA' })
    expect(cierre.secondary).toBe('Ir al Ágora')
  })

  it('src/assets/camino tiene exactamente las capturas que usan los capítulos', () => {
    const used = new Set(
      CAMINO_CHAPTERS.flatMap((c) =>
        c.screens.flatMap((s) =>
          s.kind === 'lamina' ? s.steps.flatMap((st) => (st.image ? [st.image.src] : [])) : [],
        ),
      ),
    )
    expect([...used].sort()).toEqual([
      'agora-corta.webp',
      'barra.webp',
      'entrenar-corta.webp',
      'entrenar-cuerpo.webp',
      'mi-templo-corta.webp',
      'oraculo-musculos.webp',
      'registro-del-dia.webp',
      'reservas-corta.webp',
    ])
    expect(readdirSync(join(appRoot, 'src', 'assets', 'camino')).sort()).toEqual([...used].sort())
  })

  it('los fondos son los de public/, iguales byte a byte a los del sketch', () => {
    const pantalla = join(appRoot, 'public', CAMINO_BACKGROUNDS.pantalla)
    const apertura = join(appRoot, 'public', CAMINO_BACKGROUNDS.apertura)
    const sketch063 = '063-splash-primer-login'
    expect(
      readFileSync(pantalla).equals(readFileSync(sketchAsset(sketch063, 'bar-train2.webp'))),
    ).toBe(true)
    expect(
      readFileSync(apertura).equals(readFileSync(sketchAsset(sketch063, 'bars-open.webp'))),
    ).toBe(true)
    for (const c of CAMINO_CHAPTERS) {
      expect(sketchHtml(c.sketch)).toContain('url(assets/bar-train2.webp)')
    }
    expect(sketchHtml(sketch063)).toContain('url(assets/bars-open.webp)')
  })

  describe.each(CAMINO_CHAPTERS.map((c): [string, CaminoChapter] => [c.sketch, c]))(
    '%s',
    (sketch, chapter) => {
      const parsed = (): ParsedScreen[] => parseSketchScreens(sketchHtml(sketch))

      it('tiene tantas pantallas como el HTML y como su TOTAL', () => {
        const total = parseSketchTotal(sketchHtml(sketch))
        expect(parsed()).toHaveLength(total)
        expect(chapter.screens).toHaveLength(total)
        expect(chapter.screens.map((s) => s.n)).toEqual(parsed().map((s) => s.n))
      })

      it('la secuencia de pantallas es la aprobada', () => {
        expect(chapter.screens.map((s) => s.kind)).toEqual(EXPECTED_KINDS[sketch])
        expect(parsed().map((s) => s.kind)).toEqual(EXPECTED_KINDS[sketch])
      })

      for (const screen of chapter.screens) {
        it(`${sketch} pantalla ${screen.n}`, () => {
          const fromHtml = parsed().find((p) => p.n === screen.n)
          expect(fromHtml, `el HTML no tiene la pantalla ${screen.n}`).toBeDefined()
          if (screen.kind === 'cierre') {
            // Excepción del 16-12: la moneda de los siete cierres se compara aparte; todo lo demás, entero.
            expect(screen.coin, `pantalla ${screen.n}: el cierre lleva moneda`).toEqual(
              COIN_EXCEPTION,
            )
            if (fromHtml?.kind === 'cierre' && fromHtml.coin !== null) {
              expect(fromHtml.coin.symbol).toBe(COIN_EXCEPTION.symbol)
              expect(fromHtml.coin.label).toBe(COIN_EXCEPTION.label)
            }
            expect(withoutCoin(toParsed(screen))).toStrictEqual(
              fromHtml === undefined ? fromHtml : withoutCoin(fromHtml),
            )
            return
          }
          expect(toParsed(screen)).toStrictEqual(fromHtml)
        })
      }

      it('«¡Correcto!» y «Casi.» son los del <script> del HTML', () => {
        expect(parseSketchFeedback(sketchHtml(sketch))).toStrictEqual(CAMINO_FEEDBACK)
      })

      it('el «Saltear» de cada pantalla que lo tiene es CAMINO_SKIP_LABEL, y las demás no lo tienen', () => {
        const labels = parseSketchSkipLabels(sketchHtml(sketch))
        expect(labels).toHaveLength(chapter.screens.length)
        labels.forEach((label, i) => {
          const screen = chapter.screens[i]
          expect(label === null, `pantalla ${screen?.n}`).toBe(screen?.skip === false)
          if (label !== null) expect(label, `pantalla ${screen?.n}`).toBe(CAMINO_SKIP_LABEL)
        })
      })

      it('los kickers de las láminas son los del capítulo', () => {
        const laminas = chapter.screens.filter((s) => s.kind === 'lamina')
        expect(laminas.length).toBeGreaterThan(0)
        for (const s of laminas) {
          expect(s.kicker, `pantalla ${s.n}`).toBe(
            chapter.step === 1 ? 'Tu app' : `Tu camino · ${chapter.roman}`,
          )
        }
        if (chapter.step > 1) {
          const welcome = chapter.screens[0]
          expect(welcome?.kind).toBe('bienvenida')
          expect(welcome?.title).toBe(chapter.title)
        } else {
          expect(chapter.title).toBe('Tu app')
        }
      })

      it('cada imagen está en src/assets/camino y es la del sketch, byte a byte', () => {
        const images = chapter.screens.flatMap((s) =>
          s.kind === 'lamina' ? s.steps.flatMap((st) => (st.image ? [st.image] : [])) : [],
        )
        for (const image of images) {
          const ours = join(appRoot, 'src', 'assets', 'camino', image.src)
          expect(existsSync(ours), image.src).toBe(true)
          expect(
            readFileSync(ours).equals(readFileSync(sketchAsset(sketch, image.src))),
            image.src,
          ).toBe(true)
        }
      })

      it('ningún texto lleva HTML, enlaces ni la palabra de la que Franco huye', () => {
        for (const { path, text } of strings(chapter, 'chapter')) {
          expect(text, path).not.toMatch(/[<>]/)
          expect(text.toLowerCase(), path).not.toContain('http')
          expect(text.toLowerCase(), path).not.toContain('ran' + 'king')
        }
      })

      it('las marcas ** y [icon: solo están en párrafos y pasos, y se pueden separar', () => {
        for (const { path, text } of strings(chapter, 'chapter')) {
          const withMarks = /\.paragraphs\.\d+$/.test(path) || /\.steps\.\d+\.text$/.test(path)
          if (!withMarks) {
            expect(text, path).not.toContain('**')
            expect(text, path).not.toContain('[icon:')
          } else {
            expect(() => caminoRichParts(text), path).not.toThrow()
          }
        }
      })
    },
  )

  it('el objetivo tiene las claves de la API, en orden', () => {
    const goal = CAMINO_CHAPTERS[0]?.screens.find((s) => s.kind === 'objetivo')
    if (goal?.kind !== 'objetivo') throw new Error('el capítulo I no tiene pantalla de objetivo')
    expect(goal.options.map((o) => o.key)).toEqual([
      'calistenia',
      'fuerza',
      'resistencia',
      'bajar_peso',
    ])
    expect(goal.options.map((o) => o.key)).toEqual(caminoGoalsOfApi())
  })

  it('el dolor tiene las claves y las etiquetas del cuestionario viejo, en orden', () => {
    const pain = CAMINO_CHAPTERS[2]?.screens.find((s) => s.kind === 'dolor')
    if (pain?.kind !== 'dolor') throw new Error('el capítulo III no tiene pantalla de dolor')
    const quiz = QUIZ_QUESTIONS_V2.find((q) => q.key === 'painPoint')
    expect(quiz).toBeDefined()
    expect(pain.options).toEqual(
      (quiz?.options ?? []).map((o) => ({ key: o.value, label: o.label })),
    )
  })
})
