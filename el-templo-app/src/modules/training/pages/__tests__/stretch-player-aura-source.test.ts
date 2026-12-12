import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Fase 227-09 (D-18): el reproductor del estiramiento pide 5 minutos y no promete AURA con el
 * tope del mes alcanzado. Test de fuente: el texto del archivo no puede volver a decir 3 minutos
 * y tiene que pasar por las funciones puras de `stretchSession.ts`.
 */
const source = readFileSync(resolve(__dirname, '../StretchPlayer.vue'), 'utf8')

describe('StretchPlayer.vue (227-09)', () => {
  it('no dice 3 minutos en ningún lado (ni comentarios ni textos)', () => {
    expect(source).not.toContain('3 minutos')
    expect(source).not.toContain('Con 3')
  })

  it('arma el aviso con stretchAuraHint y lo muestra con {{ hint.text }}', () => {
    expect(source).toContain('stretchAuraHint(')
    expect(source).toContain('{{ hint.text }}')
  })

  it('el estilo neutro del tope no usa el dorado del estilo ok', () => {
    expect(source).toContain("'stretch-player__hint--ok': hint.tone === 'ok'")
    expect(source).toContain("'stretch-player__hint--neutral': hint.tone === 'neutral'")
  })

  it('termina con needsEarlyFinishConfirm y el título sale de EARLY_FINISH_TITLE', () => {
    expect(source).toContain('needsEarlyFinishConfirm(')
    expect(source).toContain('EARLY_FINISH_TITLE')
  })

  it('el tope lo informa el servidor: la app no escribe el 10', () => {
    expect(source).toContain('auraMonthlyCapReached')
    expect(source).toContain('auraMonthlyCap')
    expect(source).not.toMatch(/\b10 estiramientos\b/)
  })
})
