/**
 * Topes de `@fastify/rate-limit` por ruta (una sola tabla). El plugin se
 * registra con `global: false` en `app.ts`: solo las rutas que declaran
 * `config: { rateLimit: RATE_LIMITS.x }` lo pagan. La clave es la IP del
 * cliente (`request.ip`, resuelta con `trustProxy: 1`, ver `app.ts`).
 */
export const RATE_LIMITS = {
  /** Gimnasio con Wi-Fi compartido: varios socios por minuto desde la misma IP. */
  login: { max: 20, timeWindow: "1 minute" },
  register: { max: 20, timeWindow: "15 minutes" },
  /** Magic link de campañas. */
  exchange: { max: 20, timeWindow: "1 minute" },
  /** Formularios públicos de marketing que mandan un mail por pedido. */
  publicForm: { max: 10, timeWindow: "1 hour" },
  /** Código de 6 dígitos por mail (2026-09-15). */
  forgotPassword: { max: 5, timeWindow: "15 minutes" },
  resetPassword: { max: 10, timeWindow: "15 minutes" },
  /** 1-3 requests por build de la web: el tope solo frena abuso (T-195-07). */
  siteData: { max: 60, timeWindow: "1 minute" },
  /** Fase 214 D-45: reportar la foto de otro socio. Frena el abuso del contador (por IP). */
  photoReport: { max: 20, timeWindow: "1 minute" },
  /**
   * Fase 214 (ME-03): pedir la URL de subida y confirmar la foto propia. Cada
   * pedido firma una URL nueva contra el bucket privado, así que el tope frena
   * que una cuenta llene el bucket. Por IP en `config` y por usuario en el
   * `preHandler` (Wi-Fi compartido en la sede).
   */
  photoUpload: { max: 20, timeWindow: "1 minute" },
  photoUploadPerUser: { max: 6, timeWindow: "1 minute" },
  /** Fase 214: lista de anotados de un horario. Por IP (Wi-Fi compartido en la sede). */
  attendees: { max: 120, timeWindow: "1 minute" },
  /**
   * Fase 214: lo mismo POR USUARIO. Frena que un solo alumno recorra los horarios
   * de todo el gimnasio para saber donde esta alguien (T-214-17-03).
   */
  attendeesPerUser: { max: 40, timeWindow: "1 minute" },
  /**
   * Fase 221: la tabla del Olimpo. Lista con nombres y fotos de varias personas,
   * igual que "quiénes van": mismos topes que `attendees`, por IP (Wi-Fi
   * compartido en la sede) y por usuario.
   */
  olimpo: { max: 120, timeWindow: "1 minute" },
  olimpoPerUser: { max: 40, timeWindow: "1 minute" },
  /**
   * Fase 219.1: respuesta al pop-up de la comunidad, por IP. Alto como
   * `attendees`: una clase entera abre la app desde el Wi-Fi de la sede al
   * mismo tiempo.
   */
  communityConsent: { max: 120, timeWindow: "1 minute" },
  /** Fase 219.1: por alumno; cada pedido suma una fila al historial, así nadie lo infla. */
  communityConsentPerUser: { max: 10, timeWindow: "1 minute" },
  /**
   * 2026-11-20: caras de los anotados de TODO el dia en la Reservas (una
   * llamada por dia/sede que mira el alumno, no por horario). Mismos topes que
   * `attendees`, pero en su propio balde para no gastar el de la lista abierta.
   */
  dayAttendees: { max: 120, timeWindow: "1 minute" },
  dayAttendeesPerUser: { max: 40, timeWindow: "1 minute" },
  /**
   * Fase 215: dar el regalo de Aura. Por IP en `config` (Wi-Fi compartido en la
   * sede) y por usuario en el `preHandler`. En el uso normal no se nota.
   */
  giftGive: { max: 30, timeWindow: "1 minute" },
  giftGivePerUser: { max: 10, timeWindow: "1 minute" },
  /**
   * Fase 215: abrir las caras de una clase. El tope por usuario frena que un
   * alumno recorra clases para saber quien fue a cuales.
   */
  giftCandidates: { max: 120, timeWindow: "1 minute" },
  giftCandidatesPerUser: { max: 30, timeWindow: "1 minute" },
  /**
   * Fase 215 (#33): celebración de Aura. La app consulta al entrar a Mi Templo y
   * al volver a primer plano: el uso normal es de unas pocas por minuto.
   */
  auraCelebration: { max: 120, timeWindow: "1 minute" },
  auraCelebrationPerUser: { max: 20, timeWindow: "1 minute" },
  /**
   * Fase 219 DP-42: anotarse y darse de baja de un encuentro (mismo tope para los
   * dos). Por IP en `config` (Wi-Fi compartido en la sede) y por usuario en el
   * `preHandler`: frena el vaivén de Aura "Asisto" y baja.
   */
  encuentroAttend: { max: 30, timeWindow: "1 minute" },
  encuentroAttendPerUser: { max: 20, timeWindow: "1 minute" },
  /**
   * Fase 222.1: leer una sección de El comienzo y cerrarlo (las dos POST, mismo
   * tope). Por IP en `config` (el Wi-Fi de la sede es compartido) y por usuario
   * en el `preHandler`. En el uso normal el alumno lee una sección por clase.
   */
  comienzoWrite: { max: 30, timeWindow: "1 minute" },
  comienzoWritePerUser: { max: 20, timeWindow: "1 minute" },
  /**
   * Fase 228: Tu camino nuevo. `caminoWrite*` cubre completar, saltear y marcar el splash (por IP en
   * `config` y por usuario en el `preHandler`: el Wi-Fi de la sede es compartido). `caminoEvents*`
   * cubre el registro por pantalla en lotes de hasta 20: la app manda unos pocos por minuto.
   */
  caminoWrite: { max: 30, timeWindow: "1 minute" },
  caminoWritePerUser: { max: 20, timeWindow: "1 minute" },
  caminoEvents: { max: 60, timeWindow: "1 minute" },
  caminoEventsPerUser: { max: 30, timeWindow: "1 minute" },
  /**
   * Fase 223: contexto y eventos de la función de compartir. Por IP en `config`
   * (el Wi-Fi de la sede es compartido) y por usuario en el `preHandler` de los
   * eventos, para frenar el martilleo.
   */
  shareContext: { max: 60, timeWindow: "1 minute" },
  shareEvents: { max: 60, timeWindow: "1 minute" },
  shareEventsPerUser: { max: 30, timeWindow: "1 minute" },
  /**
   * Fase 225: el resumen del año se calcula al vuelo (siete consultas), así que tiene su propio
   * tope por IP. La app lo pide una vez al abrir la entrada.
   */
  shareYear: { max: 60, timeWindow: "1 minute" },
  /** Fase 227: la tarjeta de Ágora, una lectura por apertura. */
  sharePeriod: { max: 60, timeWindow: "1 minute" },
  /**
   * Fase 226: las hazañas del alumno se leen de siete tablas por pedido. La app las pide al abrir
   * Mi Templo y «Mis hazañas».
   */
  shareAchievements: { max: 60, timeWindow: "1 minute" },
  /**
   * Fase 224: página pública de invitación, por IP. Un visitante real hace 1
   * GET y 1 POST más alguna recarga; el tope frena probar códigos en masa
   * (T-224-14).
   */
  publicInvitation: { max: 30, timeWindow: "10 minutes" },
  publicInvitationOpen: { max: 30, timeWindow: "10 minutes" },
} as const;
