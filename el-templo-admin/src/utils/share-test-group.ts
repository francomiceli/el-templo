/**
 * Bloque «Compartir: grupo de prueba» de Comunicaciones › Ajustes
 * (fase 227, plan 18, D-14 a D-17). Reglas y textos puros: sin Vue ni red.
 *
 * Los textos salen TAL CUAL de la UI-SPEC (Copywriting Contract › Admin ›
 * Comunicaciones › Ajustes). El componente no escribe ninguno en el template.
 */

import type { ShareAccessMember } from 'src/composables/useShareSettingsApi';

export const SHARE_TEST_GROUP_COPY = {
  title: 'Compartir: grupo de prueba',
  banner:
    'Mientras compartir esté en prueba, solo los alumnos de esta lista ven el botón «Compartir», los avisos al abrir la app, «Mi semana» y «Mi mes» en Ágora y el resumen del año. El resto ve sus hazañas, sin compartir. La invitación a un amigo funciona para todos. Sumá también la cuenta con la que Apple y Google revisan la app.',
  toggleLabel: 'Abrir compartir a todos los alumnos',
  legendOff: 'Apagado: solo el grupo de prueba ve compartir.',
  legendOn:
    'Prendido: todos los alumnos mayores de 18 ven compartir. La lista de prueba hoy no cambia nada.',
  confirmOpen: {
    title: '¿Abrir compartir a todos?',
    message:
      'Todos los alumnos mayores de 18 van a ver «Compartir», «Mi semana» y «Mi mes» en Ágora y los avisos al abrir la app. Las hazañas ganadas antes de hoy no avisan: se ven en «Mis hazañas».',
    ok: 'Abrir a todos',
    cancel: 'Cancelar',
  },
  confirmClose: {
    title: '¿Volver al grupo de prueba?',
    message:
      'Los alumnos que no son de prueba dejan de ver compartir. El Aura que ya sumaron no se toca.',
    ok: 'Volver a prueba',
    cancel: 'Cancelar',
  },
  openedNotice: 'Compartir quedó abierto a todos',
  closedNotice: 'Compartir volvió al grupo de prueba',
  listLabel: 'Alumnos de prueba',
  listHint: 'Buscá por nombre o DNI (al menos 2 letras)',
  listNoResults: 'No se encontró ningún alumno',
  listEmpty: 'Todavía no hay alumnos de prueba.',
  saveGroup: 'Guardar grupo',
  groupSaved: 'Grupo de prueba guardado',
  saveError: 'No se pudo guardar el grupo de prueba',
  loadError: 'No se pudieron cargar los ajustes de compartir',
  retry: 'Reintentar',
  loading: 'Cargando…',
} as const;

/** Alumno del selector: el id que se guarda y la etiqueta que se ve. */
export interface TestGroupOption {
  id: number;
  label: string;
}

/** Tope de alumnos de prueba (el servidor rechaza más). */
export const SHARE_TEST_GROUP_MAX = 200;

/** Letras mínimas para buscar (el servidor igual limita). */
export const SHARE_TEST_GROUP_MIN_SEARCH = 2;

/** «Apellido, Nombre · DNI 12345678», sin partes vacías. */
export function memberLabel(m: ShareAccessMember): string {
  const last = (m.lastName ?? '').trim();
  const first = (m.firstName ?? '').trim();
  const name = [last, first].filter((part) => part !== '').join(', ');
  const dni = (m.dni ?? '').trim();
  const dniPart = dni !== '' ? `DNI ${dni}` : '';
  const label = [name, dniPart].filter((part) => part !== '').join(' · ');
  return label !== '' ? label : `Alumno ${m.id}`;
}

/** Mismo conjunto de ids, sin importar el orden (ni los repetidos). */
export function sameIds(a: readonly number[], b: readonly number[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const id of setA) {
    if (!setB.has(id)) return false;
  }
  return true;
}

/** El grupo cabe en el tope del servidor. */
export function fitsTestGroupLimit(ids: readonly number[]): boolean {
  return new Set(ids).size <= SHARE_TEST_GROUP_MAX;
}
