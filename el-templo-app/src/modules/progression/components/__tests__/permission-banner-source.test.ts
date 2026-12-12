/**
 * Fase 227 (plan 10, D-03): el aviso de permisos no promete un resumen semanal que ya no llega.
 * Lee el `.vue` como texto.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SOURCE = readFileSync(resolve(__dirname, '../PermissionBanner.vue'), 'utf8')

describe('PermissionBanner (227, D-03)', () => {
  it('no menciona el resumen semanal', () => {
    expect(SOURCE.toLowerCase()).not.toContain('resumen semanal')
  })

  it('invita a activar las notificaciones por los recordatorios', () => {
    expect(SOURCE).toContain('Activá las notificaciones para no perderte tus recordatorios')
  })
})
