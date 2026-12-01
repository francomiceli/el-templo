# Milestone: Comunidad 2 (fases 218-222, con 219.1 y 220.1)

Origen: reunión Franco y Matías del 2026-11-25 (se pausa el CRM para priorizar la experiencia del alumno y el Aura) y sesión de decisiones con Franco del 2026-11-26. Fuente de verdad de las decisiones: `DECISIONES.md` (D-01..D-15) en esta carpeta. Los nombres que ve el alumno están en D-15: Ágora (pestaña de comunidad), Olimpo (lista de la semana), encuentros (eventos) y Oráculo (sección de Guía y Planes). Requisitos con su fase: `REQUISITOS.md`.

`BRIEF.md` es el documento de trabajo del 26/11 (datos de producción, competencia, borrador de fases). **Es anterior a las últimas decisiones: donde difiera, manda `DECISIONES.md`.**

Corre fuera de v6.1, igual que Egresos y rendiciones (207-212). No se tocó `STATE.md` ni `REQUIREMENTS.md`, que siguen siendo de v6.1.

## Objetivo

Que la comunidad tenga un lugar propio en la app (Ágora, con los encuentros y el Olimpo de la semana), que cada alumno decida dónde aparece, y que el profe sepa a quién atender distinto en cada clase.

## Método

- Una fase GSD por tanda. Rama única `feat/comunidad-2` en el worktree `/home/franco/projects/et-comunidad-2` (base `origin/master` `90f0e0460`, 2026-11-26). Fases secuenciales: cada una arranca sobre la anterior.
- Cada fase pasa por discuss antes de planificar. Las fases 219, 220 y 221 llevan sketch (`/gsd-sketch`) y UI-SPEC. La 222 lleva una discusión en profundidad apoyada en `research/accionables-profes-buenas-practicas.md`.
- Planifica el modelo caro; ejecutan `gsd-executor` en `model: sonnet`, SECUENCIALES (comparten worktree). El orquestador verifica tras cada plan (worktree limpio + `tsc --noEmit` API + vue-tsc sin sumar errores).
- Tests de integración se escriben siempre; localmente solo se corren los archivos tocados, en foreground. La suite completa la corre CI.
- Sin push sin OK de Franco. Staging-first. Sin bump de versión de la app dentro de las fases.
- Migraciones: `origin/master` llega a la **0362** (2026-11-26). Este milestone escribe desde la **0363** (usada por la fase 218; la siguiente es la **0364**). RE-VERIFICAR contra `origin/master`, `origin/staging` y los worktrees con trabajo sin subir (`et-bot-sp`, `et-192-tren`) antes de escribir cada migración y antes de cada push.
- Tablas gym-owned nuevas: respetar los conteos de tenancy y los gates de ruta y job nueva (ISO-01, CON-04, CON-06). Ver `.claude/skills/el-templo-db-migrations` y `el-templo-change-control`.
- La app sale a tiendas una sola vez con las fases 218 a 221 juntas: la pestaña Ágora no se publica vacía.

## Fases

| Fase | Tanda | Estado | Decisiones |
|---|---|---|---|
| 218 | Cimientos: visibilidad por partes, aviso sobre el Aura que regalan los profes, cierre del descuento por Aura viejo | Ejecutada el 2026-11-26: 15/15 planes, migración 0363, sin push. Pendiente CI, UAT (`218-UAT.md`) y revisar `218-DECISIONES-PLANIFICADOR.md` | D-03, D-04, D-05, D-15 |
| 219 | Encuentros: encuentro propio con "Asisto" y quiénes van, opción reservable que lleva a Reservas, Aura por anotarse, próximo encuentro en Mi Templo | Discutida el 2026-11-26 (`219-CONTEXT.md`). Requiere sketch | D-09, D-15 |
| 220 | Barra de abajo: Oráculo (Guía y Planes en una sola sección), Ágora en el lugar de Guía | Sin discutir. Requiere sketch | D-06, D-15 |
| 220.1 | Aura que invita: el regalo de un alumno vale 2 y quien regala suma 1; la tarjeta del encuentro en Mi Templo muestra de fondo el Aura de "Asisto"; la zona de la foto muestra el "+5" a quien todavía no la cargó | Sin discutir. Requiere sketch. Va antes de la 221 | D-17 |
| 221 | Ágora: Olimpo de la semana y todos los encuentros | Sin discutir. Requiere sketch | D-07, D-08, D-09, D-15 |
| 222 | Accionables para el profe | **Fuera de este milestone** (Franco, 2026-12-01): se hace después de publicar 218 a 221 en las tiendas. Sin discutir. Investigación lista en `research/` | D-12 |

La fase 216 (idea "Pestaña Comunidad" del 2026-11-17) queda absorbida por la 221.

## Fuera de este milestone

- Hitos de clases y racha por semanas (D-10): pasan a futuro.
- Niveles y premios (D-11).
- Diferenciar la asistencia con QR de la marcada a mano (D-02): valen igual.
- "Tu primer mes en el Templo": milestone siguiente (D-01).
- Tickets y precio por horario, y Wrapped 2026 (D-13, D-14).
- Arreglos sueltos que pueden salir por su cuenta: Aura como condición en las audiencias de campañas, y Aura en la ficha del alumno.

## Datos de partida (producción, 2026-11-26)

Consultas de solo lectura con el usuario `datos_ro`. El SQL está en `research/consultas/`; las cifras, en la sección 3 de `BRIEF.md`.

- 921 alumnos activos (811 en Argentina, 110 en España).
- Solo 6 alumnos eligieron ocultarse de las listas. En España 97 de 110 siguen ocultos por defecto y 10 eligieron mostrarse. Hay 33 menores de 18.
- En su primera semana, los regalos de profes fueron 153 (un solo profe dio 116) y los de alumnos 77.
- El alumno del medio ganó 30 puntos de Aura en noviembre; con una clase de 5 puntos por día, el techo de una semana ronda los 30.
