/**
 * Re-exports de la medida y el dibujo de texto (fase 225.1, plan 07).
 *
 * El generador de la 223 se borró en la 225.1: este archivo queda solo porque el test del
 * compositor del año importa `fontSizeOf` de acá. Cuando ese test pueda tocarse se lo apunta a
 * `canvas-text.ts` y este archivo se borra. No agregar nada nuevo.
 */
export { fontSizeOf, makeMeasure, drawSpaced } from './canvas-text'
