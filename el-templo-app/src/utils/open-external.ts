/**
 * Fase 219.1 (DP-28): abre un enlace externo (la política de privacidad) en el navegador con
 * `window.open`, igual que el "Cómo llegar" de Reservas. Sin `@capacitor/browser`: no se instala nada.
 */
import { createLogger } from 'src/utils/logger'

const log = createLogger('open-external')

export function openExternal(url: string): void {
  log.info('Abre enlace externo', { url })
  window.open(url, '_blank', 'noopener')
}
