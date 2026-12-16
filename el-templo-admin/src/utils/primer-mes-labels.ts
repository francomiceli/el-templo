/**
 * Fase 228 (REQ-13): etiquetas de las respuestas del camino nuevo para el staff.
 * Textos = opciones de los HTML aprobados 063 (objetivo) y 065 (¿Qué no te funcionó?).
 * Claves = las que guarda la API (el-templo-api/src/modules/onboarding/routes.ts).
 */

export const CAMINO_GOAL_LABELS: Readonly<Record<string, string>> = {
  calistenia: 'Aprender calistenia',
  fuerza: 'Ganar fuerza',
  resistencia: 'Ganar resistencia',
  bajar_peso: 'Bajar de peso',
};

export const PAIN_POINT_LABELS: Readonly<Record<string, string>> = {
  tiempo: 'No tengo tiempo',
  constancia: 'Siempre empiezo y no sigo',
  no_se_por_donde: 'No sé por dónde empezar',
  ambiente: 'El gym no era para mí',
  resultados: 'Entrené pero no vi resultados',
  nada: 'Nada, estoy listo/a',
};

function lookup(map: Readonly<Record<string, string>>, value: string): string {
  return Object.prototype.hasOwnProperty.call(map, value) ? (map[value] as string) : value;
}

/** Etiqueta del objetivo, o null si no hay (la ficha no muestra el renglón). Clave desconocida: cruda. */
export function caminoGoalLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return lookup(CAMINO_GOAL_LABELS, value);
}

/** Etiqueta de «¿Qué no te funcionó?», o «—» si no contestó. Clave desconocida: cruda. */
export function painPointLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return lookup(PAIN_POINT_LABELS, value);
}
