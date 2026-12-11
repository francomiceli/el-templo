/**
 * Re-exports del reparto de texto (fase 225.1, plan 07).
 *
 * El generador de la 223 se borró en la 225.1: este archivo queda solo porque los tests del año
 * importan `Measure` de acá. Cuando esos tests puedan tocarse se los apunta a `text-wrap.ts` y
 * este archivo se borra. No agregar nada nuevo.
 */
export { wrapSegments } from './text-wrap'
export type { Measure, WrapStyle, LaidSegment, LaidLine } from './text-wrap'
