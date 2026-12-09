/**
 * Indica si el rechazo de un compartir es el alumno cerrando el menú sin elegir nada.
 *
 * Cerrar el menú de compartir no es un error: no hay que reintentar, descargar ni avisar.
 * Cada plataforma lo informa con un mensaje distinto:
 *  - iOS y Android: el plugin rechaza con "Share canceled".
 *  - Navegador con `navigator.share`: `AbortError`.
 */
export function isShareCanceled(err: unknown): boolean {
  const msg = (err instanceof Error ? `${err.name} ${err.message}` : String(err)).toLowerCase()
  return msg.includes('cancel') || msg.includes('abort')
}
