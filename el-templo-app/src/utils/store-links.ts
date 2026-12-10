/**
 * Links de las tiendas (Fase 224, D-04: cuenta primero, app después).
 *
 * Son los mismos de `el-templo-web/data/app-landing.ts` (`storeLinks`). Están duplicados a propósito
 * (la app y la web son paquetes separados) y un test vigila que no se desalineen.
 */
export const APP_STORE_URL = 'https://apps.apple.com/app/el-templo-calistenia/id6761773726'
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.eltemplo.app'

/** Los botones de tiendas se muestran solo en el navegador: dentro de la app nativa ya está instalada. */
export function showStoreButtons(isNative: boolean): boolean {
  return !isNative
}
