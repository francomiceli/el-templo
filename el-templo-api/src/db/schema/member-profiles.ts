import {
  mysqlTable,
  int,
  varchar,
  timestamp,
  boolean,
  mysqlEnum,
  index,
} from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";
import { users } from "./users";
import { tenantIdColumn } from "./tenant-column";

export const goalTypeEnum = mysqlEnum("goal_type", [
  "muscle_up",
  "fitness",
  "weight_loss",
  "flexibility",
  "wellness",
]);

export const experienceLevelEnum = mysqlEnum("experience_level", [
  "beginner",
  "intermediate",
  "advanced",
]);

export const trainingFocusEnum = mysqlEnum("training_focus", [
  "upper_body",
  "lower_body",
  "core",
  "full_body",
]);

export const motivationStyleEnum = mysqlEnum("motivation_style", [
  "discipline",
  "community",
  "results",
  "challenges",
]);

export const memberSegmentEnum = mysqlEnum("member_segment", [
  "optima",
  "regular",
  "alerta",
  "ausente",
]);

export const memberProfiles = mysqlTable(
  "member_profiles",
  {
    id: int("id").primaryKey().autoincrement(),
    // Fase 167 (COL-01): tenancy. Valor server-side, nunca de payload. Ver src/db/schema/tenant-column.ts
    tenantId: tenantIdColumn(),
    userId: int("user_id")
      .references(() => users.id)
      .notNull()
      .unique(),
    goalType: goalTypeEnum,
    experienceLevel: experienceLevelEnum,
    trainingFocus: trainingFocusEnum,
    motivationStyle: motivationStyleEnum,
    ageRange: varchar("age_range", { length: 10 }),
    trainingBackground: varchar("training_background", { length: 20 }),
    painPoint: varchar("pain_point", { length: 20 }),
    trainingFrequency: varchar("training_frequency", { length: 10 }),
    avatarType: varchar("avatar_type", { length: 2 }),
    onboardingCompletedAt: timestamp("onboarding_completed_at"),
    segment: memberSegmentEnum,
    segmentUpdatedAt: timestamp("segment_updated_at"),
    currentStreak: int("current_streak").default(0),
    longestStreak: int("longest_streak").default(0),
    streakUpdatedAt: timestamp("streak_updated_at"),
    ghostReattemptCount: int("ghost_reattempt_count").default(0),
    lastGhostReattemptAt: timestamp("last_ghost_reattempt_at"),
    // SPEC "Empezá acá" B (persistencia y métrica), migración 0240:
    // `introStoriesSeenAt` se estampa la PRIMERA vez que el socio abrió las
    // historias (aunque las haya cerrado antes de terminar);
    // `introStoriesCompletedAt` solo si llegó al último slide;
    // `introStoriesLastSlide` es el índice donde quedó (métrica, no gatea
    // nada). Los tres NULL hasta la primera apertura.
    introStoriesSeenAt: timestamp("intro_stories_seen_at"),
    introStoriesCompletedAt: timestamp("intro_stories_completed_at"),
    introStoriesLastSlide: int("intro_stories_last_slide"),
    // Fase 214 (comunidad de anotados), migración 0347: `communityVisible` es la
    // preferencia explícita del alumno para aparecer en "quiénes van" (las listas
    // de las clases y de los encuentros). NULL = rige la regla por defecto: adulto
    // y sede argentina. La regla vive en scheduling/community-visibility.ts
    // (`resolveCommunityVisibility`). `communityNoticeSeenAt` guarda la primera
    // vez que vio el aviso de visibilidad y no se pisa.
    communityVisible: boolean("community_visible"),
    communityNoticeSeenAt: timestamp("community_notice_seen_at"),
    // Fase 218, migración 0363: las otras dos partes de la visibilidad.
    // `communityGeneral` es el interruptor general del alumno: NULL = prendido,
    // 0 = no aparece en ninguna lista. `communityOlimpo` es aparecer en el Olimpo:
    // NULL = rige la regla por defecto (adulto y sede argentina), un menor nunca
    // aparece. Sin `.notNull()` ni default: NULL no congela ningún valor.
    communityGeneral: boolean("community_general"),
    communityOlimpo: boolean("community_olimpo"),
    // Fase 219.1, migración 0367 (D-04, D-23, DP-2, DP-22): consentimiento de la
    // comunidad. `communityConsent` es la última respuesta al pop-up (de cualquier
    // versión del texto), con su versión y su fecha. `communityPriorShown` es la
    // foto de la migración: el alumno ya había elegido mostrarse antes de la fase
    // (D-23), nadie la escribe después. `communityFichaHiddenAt` es la marca de
    // "Quitar" la foto de ficha (DP-22).
    communityConsent: mysqlEnum("community_consent", ["acepto", "no_acepto"]),
    communityConsentVersion: varchar("community_consent_version", {
      length: 32,
    }),
    communityConsentAt: timestamp("community_consent_at"),
    communityPriorShown: boolean("community_prior_shown")
      .notNull()
      .default(false),
    communityFichaHiddenAt: timestamp("community_ficha_hidden_at"),
    // Fase 215 (#33), migración 0353: marca de la celebración de Aura. Es el id del
    // último movimiento del ledger que ya no hace falta celebrar. NULL = nunca se
    // consultó (la primera consulta fija la marca sin celebrar el historial). Vive
    // en el servidor para que la celebración salga una sola vez aunque el alumno
    // use dos teléfonos. Nunca retrocede.
    auraCelebratedUntilId: int("aura_celebrated_until_id"),
    // Fase 221 D-24, migración 0370: la última vez que el alumno entró a Ágora
    // con la lista de encuentros cargada. Se pisa en cada entrada. NULL = nunca
    // entró (cuentan como nuevos todos los próximos).
    agoraSeenAt: timestamp("agora_seen_at"),
    // Fase 222.1, migración 0377 (DP-3): avance de "El comienzo".
    // Secciones leídas, de 0 a 7.
    comienzoReadCount: int("comienzo_read_count").notNull().default(0),
    // Clases que llevaba el alumno al leer la última sección. La siguiente se
    // abre cuando suma una más. NULL = todavía no leyó ninguna.
    comienzoClassesAtLastRead: int("comienzo_classes_at_last_read"),
    // Cuándo leyó la séptima sección (el +20 de Aura sale en ese momento).
    comienzoCompletedAt: timestamp("comienzo_completed_at"),
    // Cuándo vio el cierre de El comienzo: la tarjeta deja de dibujarse.
    comienzoClosedAt: timestamp("comienzo_closed_at"),
    // Fase 228, migración 0392 (T-01, T-04, T-10, P-05): Tu camino nuevo.
    // Cuándo entró el alumno por el camino nuevo (NULL = sigue en el viejo).
    camino2EnteredAt: timestamp("camino2_entered_at"),
    // Cuándo se le ofreció el splash de bienvenida (NULL = todavía no).
    camino2SplashOfferedAt: timestamp("camino2_splash_offered_at"),
    // Objetivo elegido en el ping pong I: calistenia, fuerza, resistencia o
    // bajar_peso (validado en la API, sin ENUM de MySQL).
    caminoGoal: varchar("camino_goal", { length: 20 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("idx_member_profiles_user_id").on(table.userId)],
);

export const memberProfilesRelations = relations(memberProfiles, ({ one }) => ({
  user: one(users, {
    fields: [memberProfiles.userId],
    references: [users.id],
  }),
}));
