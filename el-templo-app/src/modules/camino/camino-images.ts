/// <reference types="vite/client" />
/**
 * Tu camino (fase 228) — URL de las capturas de `src/assets/camino/`.
 *
 * Las láminas guardan solo el nombre del archivo (`CaminoImage.src`); acá se resuelve a la URL que arma
 * Vite. Un nombre que no existe devuelve `null` (la vista no dibuja la captura, no lanza).
 */
const URLS = import.meta.glob<string>('../../assets/camino/*', {
  eager: true,
  query: '?url',
  import: 'default',
})

export function caminoImageUrl(src: string): string | null {
  return URLS[`../../assets/camino/${src}`] ?? null
}
