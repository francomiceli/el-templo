/**
 * Formato de un ejercicio en 3D (piloto).
 *
 * Un ejercicio es SOLO datos: posturas clave, objetos, contactos, músculos, ritmo y cámara.
 * El motor (carpeta `motor/`) no conoce ningún ejercicio en particular. La prueba del piloto es
 * que un ejercicio nuevo de la misma familia se agregue escribiendo un archivo como estos, sin
 * tocar el motor.
 *
 * Unidades: metros y grados. Y hacia arriba. Con `mirando: 0` el cuerpo mira a +Z.
 * «Adelante», «arriba» y «afuera» en las posturas son siempre respecto del tronco de la persona,
 * no del salón: así una postura vale igual esté el cuerpo parado o acostado.
 */

import type { V3 } from './motor/mate';

/** Un valor igual para los dos lados, o uno distinto por lado. */
export type PorLado<T> = T | { izq: T; der: T };

export type Agarre = 'prono' | 'neutro' | 'supino';

/** Dónde va cada mano, medido desde el hombro (con la escápula en reposo) en el marco del tronco. */
export interface ManoEn {
  /** Hacia el frente del pecho (+) o hacia la espalda (−). */
  adelante: number;
  /** Hacia la cabeza (+) o hacia los pies (−). */
  arriba: number;
  /** Hacia afuera del cuerpo (+) o hacia la línea media (−). */
  afuera: number;
  /** Hacia dónde apunta el codo, en el mismo marco: [adelante, arriba, afuera]. */
  codo: V3;
}

export interface Postura {
  /**
   * Inclinación del cuerpo entero hacia atrás, en grados: 0 = de pie, 90 = acostado boca arriba,
   * −90 = boca abajo, 180 = cabeza abajo. La resuelve el motor con «colgar» (para que las
   * correas queden tensas) y con «apoyar» (para que las manos lleguen justo a la altura de su
   * apoyo fijo: una flexión de brazos se escribe con los pies como pivote y las manos en el piso).
   */
  inclinacion: number | 'colgar' | 'apoyar';
  /** Rango donde buscar la inclinación cuando la resuelve el motor (se toma la más acostada). Por defecto 0 a 90. */
  inclinacionEntre?: [number, number];

  /**
   * Columna. `flexion` se reparte pareja de la cintura al pecho. `enrollar` es flexión solo de la
   * parte alta: la zona lumbar queda como está y se curva el dorso (el abdominal corto).
   */
  columna?: { flexion?: number; inclinacionLateral?: number; rotacion?: number; enrollar?: number };
  cuello?: { flexion?: number; inclinacionLateral?: number; rotacion?: number };

  /** Escápulas: protracción (+ adelante, − atrás/juntas) y elevación (+ arriba, − abajo). */
  escapulas?: PorLado<{ protraccion?: number; elevacion?: number }>;

  /** Brazos por objetivo: el motor resuelve hombro y codo para que la mano llegue. */
  manosEn?: PorLado<ManoEn>;
  /** Brazos por ángulos (cuando no hay `manosEn`). */
  hombros?: PorLado<{ flexion?: number; abduccion?: number; rotacion?: number }>;
  codos?: PorLado<{ flexion?: number }>;

  /** Agarre: 0 = neutro (palmas enfrentadas), 90 = prono (palmas hacia los pies), −90 = supino. */
  pronacion?: PorLado<number>;
  /** Flexión de muñeca (+ hacia la palma). 0 = en línea con el antebrazo. */
  munecas?: PorLado<number>;
  /** Cierre de la mano: 0 abierta, 1 puño cerrado. */
  manos?: PorLado<number>;

  caderas?: PorLado<{ flexion?: number; abduccion?: number; rotacion?: number }>;
  rodillas?: PorLado<number>;
  /** Tobillo: + lleva la punta del pie hacia la tibia, − la estira. */
  tobillos?: PorLado<number>;
  /** Dedos del pie: + hacia arriba. */
  dedosPie?: PorLado<number>;
  /** Solo con apoyo «plantado»: cabeceo del pie respecto del piso (0 = planta horizontal, + punta arriba). */
  pieCabeceo?: number;
}

export type TipoDeFase = 'inicio' | 'concentrica' | 'isometrica' | 'excentrica';

/** Un tramo del movimiento: ir desde la postura anterior hasta `hasta` en `segundos`. */
export interface Fase {
  nombre: string;
  tipo: TipoDeFase;
  hasta: string;
  segundos: number;
}

/** Cómo se muestra el ejercicio según la contracción con la que aparece en la planificación. */
export type Ritmo = 'CON' | 'EXC' | 'ISO';

export type Objeto =
  // `sosten` = parte del aparato que el cuerpo no toca (un poste): el visor puede dejarla ver a
  // través cuando queda delante del cuerpo.
  | { tipo: 'cilindro'; id: string; desde: V3; hasta: V3; radio: number; sosten?: boolean }
  | { tipo: 'caja'; id: string; centro: V3; tamano: V3 }
  | {
      tipo: 'anillas';
      id: string;
      /** Dónde cuelga cada correa: [izquierda, derecha] del cuerpo. */
      anclajes: [V3, V3];
      /** Largo desde el anclaje hasta el centro del agarre (correa + anilla). No cambia nunca. */
      largo: number;
      radioAnilla: number;
      grosor: number;
    };

/** Punto de la pierna que se apoya: del pie, o la rodilla (ejercicios de rodillas). */
export type PuntoDePie = 'talon' | 'metatarso' | 'punta' | 'rodilla';

/**
 * De qué se sostiene el cuerpo. Con apoyo de pies, el cuerpo se ubica desde los pies. Sin él,
 * desde las manos fijas (colgado de una barra, apoyado en paralelas). Sin ninguno de los dos,
 * hace falta «sobre-piso» (acostado, sentado, en cuadrupedia).
 */
export type Contacto =
  /** Apoyo que no se mueve pero deja girar al cuerpo sobre él (el talón en el remo inclinado). */
  | { parte: 'pies'; tipo: 'pivote'; punto: PuntoDePie; en: V3 }
  /** Apoyo que no se mueve ni gira (pie plano sobre una barra o el piso). */
  // `separacion` = distancia entre los dos pies, en metros. Con ella el motor abre o cierra las
  // caderas lo que haga falta para que cada pie quede clavado en su lugar todo el movimiento
  // (sin ella, una sentadilla con los pies juntos los va abriendo al bajar).
  | { parte: 'pies'; tipo: 'plantado'; punto: PuntoDePie; en: V3; separacion?: number }
  /** La mano agarra una anilla que se mueve con ella; lo que no cambia es el largo de la correa. */
  | { parte: 'manos'; tipo: 'colgado'; objeto: string }
  /**
   * Las manos no se mueven de su lugar: una barra, las paralelas, el piso. Va el centro del
   * agarre de cada mano: [izquierda, derecha] del cuerpo.
   */
  | {
      parte: 'manos';
      tipo: 'fijo';
      en: [V3, V3];
      /**
       * Si la mano va apoyada con una orientación fija (plana en el piso, por ejemplo): hacia
       * dónde mira la palma y hacia dónde apuntan los dedos de la mano IZQUIERDA, en el salón.
       * La derecha es el espejo. Si falta, la mano se orienta con `pronacion` y `munecas`.
       */
      // `agarra` = la mano cierra alrededor de un caño (una barra): lo que queda en `en` es el
      // centro del caño, envuelto por los dedos, y no la palma.
      mano?: { palma: V3; dedos: V3; agarra?: boolean };
    }
  /**
   * El cuerpo descansa sobre el piso con lo que tenga más abajo (espalda, cola, rodillas…).
   * `en` = dónde queda la cadera vista desde arriba, y la altura del piso. Junto con un apoyo
   * de pies e inclinación «apoyar» significa otra cosa: los pies mandan y el cuerpo se acuesta
   * hasta que la espalda toca el piso (puente de glúteos).
   */
  | { parte: 'cuerpo'; tipo: 'sobre-piso'; en: V3 };

/** Los cinco roles de anatomía (`el-templo-api/src/modules/anatomy/content/types.ts`). */
export type RolMuscular = 'motor' | 'sinergista' | 'estabilizador' | 'antagonista' | 'estira';

export interface MusculoDelEjercicio {
  /** Id de `musculos.ts` de anatomía. */
  m: string;
  rol: RolMuscular;
  /** Si falta, los dos lados. */
  lado?: 'izq' | 'der';
}

export interface Camara {
  /** Giro alrededor del cuerpo, en grados: 0 = de frente, 90 = desde su izquierda, 180 = de atrás. */
  azimut: number;
  /** Altura de la mirada, en grados: 0 = a la altura, + desde arriba, − desde abajo. */
  elevacion: number;
  distancia: number;
  objetivo: V3;
}

/** Comprobaciones de técnica que aplican a este ejercicio (las de física aplican siempre). */
export interface Tecnica {
  /** Hombro, cadera, rodilla y tobillo en línea. `hasta` dice hasta qué articulación llega la línea. */
  cuerpoRecto?: { hasta: 'tobillo' | 'rodilla'; toleranciaGrados: number };
  /** Las escápulas se mueven entre abajo y arriba, y los hombros no se suben a las orejas. */
  escapulasActivas?: boolean;
  /** Posturas donde el codo queda estirado y donde la mano llega cerca del tronco. */
  recorrido?: { estirado: string; cerca: string; codoMinimo: number; manoAlTroncoMax: number };
  /** Izquierda y derecha iguales. */
  simetrico?: boolean;
  /** Con anillas: en esta postura el brazo estirado queda en línea con la correa. */
  brazoEnLineaConCorrea?: { postura: string; toleranciaGrados: number };
}

export interface Ejercicio3d {
  /** Nombre normalizado del catálogo (mayúsculas, sin espacios dobles). */
  clave: string;
  /**
   * Versión del dibujo, para la revisión de los profes. Arranca en 1 (se puede omitir) y se sube
   * cada vez que se corrige el ejercicio: así vuelve a la cola de quienes ya lo habían revisado.
   */
  revision?: number;
  titulo: string;
  /**
   * Contracción con la que figura en el catálogo. Define el ritmo con que se muestra: CON el
   * movimiento normal, EXC la bajada lenta, ISO sostener. No se elige en pantalla.
   */
  contraccion: Ritmo;
  /** Ruta de anatomía de la que salen los músculos por defecto. */
  ruta: string;
  /** Hacia dónde mira el cuerpo en la escena, en grados alrededor de la vertical. */
  mirando: number;
  objetos: Objeto[];
  contactos: Contacto[];
  posturas: Record<string, Postura>;
  /** Postura de la que arranca el bucle. La última fase tiene que volver a ella. */
  inicio: string;
  fases: Fase[];
  /** Postura en la que se frena la versión sostenida (ISO). */
  sostenida: string;
  musculos: MusculoDelEjercicio[];
  /** Vista con la que se abre: la que mejor deja entender el movimiento. */
  camara: Camara;
  /**
   * Vista a la que gira la cámara al tocar «Ver músculos»: desde donde mejor se ven los que
   * hacen la fuerza. Si falta, la cámara se queda donde está.
   */
  camaraMusculos?: Camara;
  tecnica: Tecnica;
}
