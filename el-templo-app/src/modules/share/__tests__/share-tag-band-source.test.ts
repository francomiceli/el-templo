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
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*clearTimeout\(flashTimer\)[\s\S]*\}\)/)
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
    expect(STYLE).toContain('min-height: 36px')
  })

  it('la franja es terracota (paleta cálida, sin azules)', () => {
    expect(STYLE).toContain('#8c4c2d')
    expect(STYLE).not.toMatch(/blue/i)
  })

  it('respeta «reducir movimiento»', () => {
    expect(STYLE).toContain('prefers-reduced-motion: reduce')
  })
})
