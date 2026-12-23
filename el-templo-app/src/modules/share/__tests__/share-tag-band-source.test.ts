import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Sketch 062, variante A · La cinta (Franco, 2026-12-15): la franja «Etiquetá o mencioná a @cuenta»
// fija arriba de «Compartir», con «Copiar» opcional y un aviso de éxito propio. Sin @vue/test-utils
// (no se instala): se lee la fuente como texto, igual que `share-page-source.test.ts`.

const SOURCE = readFileSync(
  fileURLToPath(new URL('../components/ShareTagBand.vue', import.meta.url)),
  'utf8',
)

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)
const STYLE = SOURCE.slice(SOURCE.indexOf('<style'))

describe('ShareTagBand.vue (fuente)', () => {
  it('los textos salen de SHARE_COPY y la cuenta va con arroba', () => {
    expect(TEMPLATE).toContain('SHARE_COPY.tagLead')
    expect(TEMPLATE).toContain('SHARE_COPY.tagSub')
    expect(TEMPLATE).toContain('@{{ handle }}')
    expect(TEMPLATE).toMatch(/copied \? SHARE_COPY\.tagCopied : SHARE_COPY\.tagCopy/)
    expect(TEMPLATE).not.toMatch(/Etiquetá|Copiar|Copiado/)
  })

  it('«Copiar» copia la cuenta con arroba con el respaldo para Android', () => {
    expect(SCRIPT).toContain("from 'src/utils/clipboard'")
    expect(SCRIPT).toContain('copyWithFallback(tagClipboardText(handle))')
  })

  it('el aviso es propio (no un Notify, que quedaría debajo de la pantalla de compartir)', () => {
    expect(TEMPLATE + SCRIPT).not.toMatch(/Notify|useQuasar|\$q\./)
    expect(TEMPLATE).toContain('data-testid="share-tag-flash"')
    expect(SCRIPT).toContain('tagCopiedNotice(handle)')
    expect(SCRIPT).toContain('SHARE_COPY.tagCopyFailed')
  })

  it('el aviso se anuncia: status al copiar, alert si falló', () => {
    expect(TEMPLATE).toContain(":role=\"flash.tone === 'error' ? 'alert' : 'status'\"")
  })

  it('el aviso se va solo y el timer se limpia al salir, sin onUnmounted', () => {
    expect(SCRIPT).toMatch(/setTimeout\([\s\S]*FLASH_MS\)/)
    expect(SCRIPT).toMatch(
      /onBeforeUnmount\(\(\) => \{[\s\S]*clearTimeout\(flashTimer\)[\s\S]*\}\)/,
    )
    expect(SCRIPT).not.toContain('onUnmounted')
  })

  it('lo que llega tarde (pantalla cerrada u otra cuenta) no muestra un aviso viejo', () => {
    expect(SCRIPT).toContain('if (disposed || handle !== props.handle) return')
  })

  it('al cambiar de cuenta, «Copiar» vuelve a su estado inicial', () => {
    expect(SCRIPT).toMatch(/watch\(\s*\(\) => props\.handle/)
  })

  it('el botón es accesible y se apaga mientras se comparte', () => {
    expect(TEMPLATE).toContain('type="button"')
    expect(TEMPLATE).toContain(':aria-label=')
    expect(TEMPLATE).toContain(':disabled="disabled"')
    // Los 36 px son de la forma ancha (la de Mi 2026); la angosta mide 48 (ver abajo).
    expect(STYLE).toContain('min-height: 36px')
  })

  it('la franja es crema con texto terracota, sin degradé (D-04, paleta cálida, sin azules)', () => {
    expect(STYLE).toContain('$cream: #fbf3e6')
    expect(STYLE).toContain('$terracotta: #7e4529')
    const root = STYLE.slice(STYLE.indexOf('.tag-band {'), STYLE.indexOf('&__at'))
    expect(root).toContain('background: $cream')
    expect(root).toContain('color: $terracotta')
    expect(STYLE).not.toMatch(/linear-gradient|#8c4c2d|#6e3a22/)
    expect(STYLE).not.toMatch(/blue/i)
  })

  it('los textos secundarios no se aclaran: mismo color en todos (contraste)', () => {
    for (const part of ['&__lead', '&__handle', '&__sub']) {
      const block = STYLE.slice(STYLE.indexOf(part), STYLE.indexOf('}', STYLE.indexOf(part)))
      expect(block, part).toContain('color: $terracotta')
      expect(block, part).not.toMatch(/rgba|opacity/)
    }
  })

  it('el foco se ve sobre crema', () => {
    expect(STYLE).toContain('outline: 2px solid $terracotta')
    expect(STYLE).not.toContain('outline: 2px solid $cream')
  })

  it('respeta «reducir movimiento»', () => {
    expect(STYLE).toContain('prefers-reduced-motion: reduce')
  })
})

describe('ShareTagBand.vue: la forma angosta de Compartir (D-04)', () => {
  const COMPACT = STYLE.slice(STYLE.indexOf('&--compact'))

  it('es una propiedad optativa: sin ella la estructura es la de siempre', () => {
    expect(SCRIPT).toMatch(/compact\?: boolean/)
    expect(TEMPLATE).toContain(':class="{ \'tag-band--compact\': compact }"')
  })

  it('sin círculo de arroba', () => {
    expect(TEMPLATE).toContain('<span v-if="!compact" class="tag-band__at"')
  })

  it('copiar es solo el ícono, con la tilde al copiar y la cuenta en la etiqueta', () => {
    expect(TEMPLATE).toContain("<q-icon :name=\"copied ? 'check' : 'content_copy'\"")
    expect(TEMPLATE).toContain(":size=\"compact ? '24px' : '15px'\"")
    expect(TEMPLATE).toContain('<template v-if="!compact">')
    expect(TEMPLATE).toContain(':aria-label="`${SHARE_COPY.tagCopyLabel} @${handle}`"')
  })

  it('el botón angosto mide 48 por 48', () => {
    const copy = COMPACT.slice(COMPACT.indexOf('.tag-band__copy'))
    expect(copy).toContain('width: 48px')
    expect(copy).toContain('height: 48px')
  })

  it('los tres renglones van sin aire extra: mide lo del boceto y la pieza no pierde alto', () => {
    expect(COMPACT).toMatch(/\.tag-band__handle,\s*\.tag-band__sub \{\s*margin-top: 0;\s*\}/)
  })
})
