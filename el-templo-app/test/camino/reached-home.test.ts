import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  isReachedHomeSent,
  markReachedHomeSent,
  resetReachedHome,
  shouldSendReachedHome,
} from 'src/modules/camino/reached-home'
import type { CaminoEntryMode } from 'src/modules/camino/entry'

// Fase 228 (228-21, T-20, R-07): el evento `reached_home`. Lo que fija: solo el camino nuevo, solo con el
// perfil fresco, una vez por apertura, se vuelve a permitir al cerrar sesión, y la página lo manda sin
// esperar y sin poder frenar el montaje.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}
function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

beforeEach(() => {
  resetReachedHome()
})

describe('shouldSendReachedHome', () => {
  it('nuevo, perfil fresco y todavía no mandado: sí', () => {
    expect(shouldSendReachedHome({ mode: 'nuevo', profileFresh: true, alreadySent: false })).toBe(
      true,
    )
  })

  it.each<CaminoEntryMode>(['viejo', 'desconocido'])('modo %s: no', (mode) => {
    expect(shouldSendReachedHome({ mode, profileFresh: true, alreadySent: false })).toBe(false)
  })

  it('perfil sin refrescar (o sin perfil): no', () => {
    expect(shouldSendReachedHome({ mode: 'nuevo', profileFresh: false, alreadySent: false })).toBe(
      false,
    )
  })

  it('ya mandado en esta apertura: no', () => {
    expect(shouldSendReachedHome({ mode: 'nuevo', profileFresh: true, alreadySent: true })).toBe(
      false,
    )
  })

  it('la tabla completa: solo una de las 12 combinaciones manda', () => {
    const modes: CaminoEntryMode[] = ['nuevo', 'viejo', 'desconocido']
    let yes = 0
    for (const mode of modes)
      for (const profileFresh of [true, false])
        for (const alreadySent of [true, false])
          if (shouldSendReachedHome({ mode, profileFresh, alreadySent })) yes++
    expect(yes).toBe(1)
  })
})

describe('candado por apertura', () => {
  it('arranca sin mandar, se marca y se vuelve a soltar con reset (cierre de sesión)', () => {
    expect(isReachedHomeSent()).toBe(false)
    markReachedHomeSent()
    expect(isReachedHomeSent()).toBe(true)
    resetReachedHome()
    expect(isReachedHomeSent()).toBe(false)
  })

  it('marcado el candado, la decisión pura ya no deja mandar otra vez', () => {
    const input = (): { mode: CaminoEntryMode; profileFresh: boolean; alreadySent: boolean } => ({
      mode: 'nuevo',
      profileFresh: true,
      alreadySent: isReachedHomeSent(),
    })
    expect(shouldSendReachedHome(input())).toBe(true)
    markReachedHomeSent()
    expect(shouldSendReachedHome(input())).toBe(false)
  })
})

describe('MiTemplo.vue (fuente)', () => {
  const PAGE = read('../../src/modules/progression/pages/MiTemplo.vue')
  const SCRIPT = stripCodeComments(PAGE.slice(PAGE.indexOf('<script'), PAGE.indexOf('\n<style')))
  const start = SCRIPT.indexOf("event: 'reached_home'")
  // El bloque del watch: desde su `watch(` hasta el cierre de las opciones.
  const watchStart = SCRIPT.lastIndexOf('watch(', start)
  const watchEnd = SCRIPT.indexOf('{ immediate: true },', start)
  const BLOCK = SCRIPT.slice(watchStart, watchEnd)

  it('manda el evento reached_home exactamente una vez en el archivo', () => {
    expect(SCRIPT.split("event: 'reached_home'").length - 1).toBe(1)
    expect(start).toBeGreaterThan(-1)
    expect(watchEnd).toBeGreaterThan(start)
  })

  it('decide con shouldSendReachedHome y marca el candado antes de mandar', () => {
    expect(BLOCK).toContain('shouldSendReachedHome(')
    expect(BLOCK).toContain('alreadySent: isReachedHomeSent()')
    const mark = BLOCK.indexOf('markReachedHomeSent()')
    expect(mark).toBeGreaterThan(-1)
    expect(mark).toBeLessThan(BLOCK.indexOf('trackCaminoEvent('))
  })

  it('perfil fresco es hay perfil y profileStale en false; el modo sale de resolveCaminoEntryMode', () => {
    expect(BLOCK).toContain('userStore.profile !== null && !userStore.profileStale')
    expect(BLOCK).toContain('resolveCaminoEntryMode(userStore.profile)')
  })

  it('nunca espera: ni await en el bloque ni async en el callback', () => {
    expect(BLOCK).not.toMatch(/\bawait\b/)
    expect(BLOCK).not.toMatch(/\basync\b/)
    expect(SCRIPT).not.toContain('await trackCaminoEvent')
  })

  it('va dentro de try/catch con catch (err: unknown) y no frena el montaje', () => {
    expect(BLOCK).toMatch(/try \{[\s\S]*trackCaminoEvent[\s\S]*\} catch \(err: unknown\)/)
    expect(BLOCK).toContain('log.warn(')
    expect(BLOCK).not.toMatch(/\bthrow\b/)
  })

  it('el watch corre al montar (immediate) y vive en onMounted, de la página', () => {
    const mounted = SCRIPT.indexOf('onMounted(() => {')
    expect(mounted).toBeGreaterThan(-1)
    expect(watchStart).toBeGreaterThan(mounted)
    expect(SCRIPT.slice(watchEnd, watchEnd + 40)).toContain('immediate: true')
  })

  it('no mide layout ni escribe estado dentro del watch', () => {
    expect(BLOCK).not.toMatch(/getBoundingClientRect|offsetHeight|offsetWidth|\.value\s*=/)
  })
})

describe('cierre de sesión (fuente)', () => {
  it('MainLayout suelta el candado junto con la cola de eventos', () => {
    const layout = stripCodeComments(read('../../src/layouts/MainLayout.vue'))
    const reset = layout.indexOf('resetCaminoEvents()')
    expect(reset).toBeGreaterThan(-1)
    expect(layout.indexOf('resetReachedHome()')).toBeGreaterThan(reset)
    expect(layout.indexOf('resetReachedHome()') - reset).toBeLessThan(80)
  })
})
