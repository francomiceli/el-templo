/**
 * Accionables del profe (fase 222): espejo de los tipos de la API.
 * Fuente: el-templo-api/src/modules/accionables/types.ts.
 *
 * Los grupos los arma la API (DP-1); el admin solo los dibuja y suma el bloque de los alumnos
 * sin grupo ("Sin novedades", título editable por gimnasio).
 */

/** D-02: orden fijo de los grupos. */
export type AccionableGroupKey = 'prueba' | 'celebrar' | 'nuevo' | 'vuelve' | 'molestia';

/** Se dibuja "<strong>lead</strong>, body" (DP-12). */
export interface AccionableBullet {
  lead: string;
  body: string;
}

/** Texto de un grupo: una línea de contexto y siempre 3 viñetas (D-11). */
export interface AccionableText {
  context: string;
  bullets: AccionableBullet[];
}

export interface AccionableGroupMember {
  memberId: number;
  /** D-19: el dato de ESTE grupo (null = sin dato). */
  detail: string | null;
}

export interface AccionableGroupView {
  key: AccionableGroupKey;
  title: string;
  context: string;
  bullets: AccionableBullet[];
  /** Nunca vacío: los grupos vacíos no se mandan. */
  members: AccionableGroupMember[];
}

/** Grupos en el orden de D-02. */
export interface AccionablesView {
  groups: AccionableGroupView[];
  /** Título del bloque de los alumnos sin grupo. Opcional: sin él va `DEFAULT_REST_TITLE`. */
  restTitle?: string;
}

/** El título del bloque sin grupo en la pantalla de gerencia. */
export interface AccionableRestTitleItem {
  /** Vigente. */
  text: string;
  /** El original ("Sin novedades"). */
  defaultText: string;
  /** true = el gimnasio lo editó. */
  isCustom: boolean;
}

/**
 * Largo máximo del título del bloque sin grupo. Fuente:
 * el-templo-api/src/modules/accionables/texts.ts (REST_TITLE_MAX_LENGTH): mantener el mismo valor.
 */
export const REST_TITLE_MAX_LENGTH = 40;

export interface AccionableTextItem {
  key: AccionableGroupKey;
  title: string;
  /** Vigente, con el nombre del gimnasio ya puesto. */
  text: AccionableText;
  /** El de D-11, con el nombre del gimnasio ya puesto. */
  defaultText: AccionableText;
  /** true = el gimnasio lo editó (hay fila en tenant_settings). */
  isCustom: boolean;
}

/**
 * Largos máximos de los textos editables. Fuente:
 * el-templo-api/src/modules/accionables/texts.ts (ACCIONABLE_TEXT_LIMITS): mantener los mismos valores.
 */
export const ACCIONABLE_TEXT_LIMITS = {
  context: 160,
  lead: 40,
  body: 280,
  bullets: 3,
} as const;
