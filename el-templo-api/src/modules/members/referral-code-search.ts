// Módulo: members — búsqueda por código de invitación (fase 224, D-13).
//
// Hoja pura: decide si lo que escribió el staff en el buscador tiene forma de
// código de invitación (`PREFIJO-XXXX`, ej. FRAN-7K2Q). Si la tiene, devuelve
// el código en mayúsculas para compararlo por IGUALDAD EXACTA contra
// `users.referral_code` (columna UNIQUE). Nunca se usa con LIKE: un código
// parcial no tiene que traer a nadie por código.

const REFERRAL_CODE_SHAPE = /^[A-Za-z0-9-]{3,24}$/;

export function referralCodeSearchTerm(search: string): string | null {
  const term = search.trim();
  if (!term.includes("-")) return null;
  if (!REFERRAL_CODE_SHAPE.test(term)) return null;
  return term.toUpperCase();
}
