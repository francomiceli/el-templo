---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 10
subsystem: app
tags: [share, achievements, copy, store, tdd]
requires: ["226-09"]
provides:
  - "achievement-copy.ts: nombres, tipos, descripciones, estado/falta/progreso de cada moneda, compartir, podios, aviso y contenido de la pieza"
  - "achievement-api.ts: fetchAchievements()"
  - "useAchievementsStore: data, loading, lastLoadOk, load(), reset(), cleanup()"
affects: [226-11, 226-12, 226-13, 226-15, 226-16]
key-files:
  created:
    - el-templo-app/src/modules/share/achievement-copy.ts
    - el-templo-app/src/modules/share/achievement-api.ts
    - el-templo-app/src/stores/useAchievementsStore.ts
    - el-templo-app/src/modules/share/__tests__/achievement-copy.test.ts
    - el-templo-app/src/modules/share/__tests__/achievement-api.test.ts
    - el-templo-app/src/stores/__tests__/achievements-store.test.ts
  modified:
    - el-templo-app/src/layouts/MainLayout.vue
key-decisions:
  - "El podio muestra el ÚLTIMO ganado y no la posición en vivo (a confirmar en el UAT)"
  - "El monto del Aura de compartir viene de auraPerShare; sin monto no se promete nada"
metrics:
  tasks: 2
  commits: 4
---

# Phase 226 Plan 10: Palabras, cliente y store de las hazañas Summary

Las cuatro pantallas de hazañas ya tienen un solo archivo con sus palabras (puro), el cliente de `GET /members/share/achievements` y un store Pinia que se vacía al cerrar sesión. Sin componentes.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `91c8d40e4` | test(226-10): palabras de las hazañas (rojo) |
| `ce904742c` | feat(226-10): palabras de las hazañas |
| `bb4c46e74` | test(226-10): cliente y store de las hazañas (rojo) |
| `cbd9dec5a` | feat(226-10): cliente y store de las hazañas |

Más el commit de este resumen.

## Qué se hizo

- `achievement-copy.ts` (puro): `ACHIEVEMENT_NAMES` (La Histórica, La Tenaz, La Aventurera, La Olímpica), `ACHIEVEMENT_KIND_LABELS`, `ACHIEVEMENT_DESCRIPTIONS`, `MIS_HAZANAS_TITLE`, `MIS_HAZANAS_INTRO`, `SESSIONS_SINCE_NOTE`, `visibleMedals`, `tenureText`, `tenureFace`, `coinFace`, `coinMetalValue`, `medalStatus`, `medalMissing`, `medalProgress`, `medalNote`, `shareCaption`, `sharedNote`, `podiumTitle`, `podiumPeriodText`, `podiumPlace`, `podiumFootText`, `noticeCopy`, `achievementPieceContent`, `achievementPendingPiece`. Los números salen del servidor (`missing`, `nextStep`, `step`, `count`); acá solo se vuelven frases. Las claves salen siempre de `MEDAL_ORDER`.
- `achievement-api.ts`: `fetchAchievements()` sin atrapar errores (patrón de `year-api.ts`).
- `useAchievementsStore` (`defineStore('achievements', setup)`): pedido en vuelo compartido, `generation` contra respuestas tardías, `{ eligible: false }` deja `data` en null y devuelve `'ineligible'`, una falla conserva el dato anterior, `reset()` y `cleanup()`. No loguea.
- `MainLayout.vue`: solo import, constante y la línea `achievementsStore.reset()` con su comentario en la rama del cierre de sesión (+4 líneas).

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| RED de ambos pares de tests | fallan por módulo inexistente antes de implementar |
| `achievement-copy.test.ts` | 46 tests, 143 `expect(` |
| `achievement-api.test.ts` | 4 tests, 5 `expect(` |
| `achievements-store.test.ts` | 18 tests, 54 `expect(` |
| `vitest run src/modules/share` completo | 37 archivos, 1122 tests en verde (partida 35 / 1072, +50) |
| `main-layout-source.test.ts` y `agora-portada-source.test.ts` | 91 tests en verde, sin tocarlos |
| gates de `achievement-copy.ts` (palabras prohibidas, `document\|window\|console`, «La Histórica») | 0 / 0 / presente |
| `check.sh app` | `app total 8 nuevos 0` |
| ESLint (los 7 archivos) | limpio |
| Prettier | aplicado a mis archivos antes de commitear |

## Mutaciones (después de commitear, deshechas con `git checkout` del archivo propio)

| Mutación | Qué cayó |
| -------- | -------- |
| `shareCaption` con «+2» fijo | «el monto sale del servidor, nunca un 2 escrito» |
| `medalNote` devuelve la aclaración de mayo para todas | la nota solo en sesiones, y el aviso de especiales y de antigüedad |
| `achievementPieceContent` sin chequear el `shareRef` | «un ref que no es del alumno no se arma» y la pieza pendiente |
| Store sin descartar respuestas tardías (`generation`) | los dos casos stale de T-226-24 |
| Store sin compartir el pedido en vuelo | «dos load() seguidos comparten…» y «el pedido viejo no baja loading» |
| Store que no borra `data` al pasar a no elegible | «pasar a no elegible borra lo que había cargado» |

## Supuestos

- `noticeCopy` devuelve `NoticeCopy | null` (el plan decía un objeto): null si el `ref` no es de esa moneda o, en el podio, no es uno de `recent`. Sin eso no hay período ni puesto que decir. El plan 15 ya filtra con `achievementNoticeOf` (null si el ref no es del alumno), así que solo tiene que descartar el null.
- `shareCaption` y `sharedNote` tratan un monto `<= 0` como «sin monto» además de null.
- `medalProgress` redondea hacia abajo (1 mes de 3 = 33, como el sketch) y devuelve 100 con el último escalón; null solo en el podio.
- Antigüedad: el estado usa los meses reales (`months`), la contramarca y la moneda usan el escalón (`step`); el progreso va de `step` (o 0) a `nextStep` medido en meses reales.
- `podiumFootText` devuelve cadena vacía para un `ref` que no es un podio válido (se apoya en `podiumPeriodOfRef`, que valida el lunes y la fecha real).
- `achievementPieceContent` devuelve null con `canShare` en false (los menores no comparten) y para el podio exige que el `ref` esté en `recent`.
- «Último: 1.º del mes de noviembre» no lleva año (como pide el plan); el año aparece en `podiumPeriodText` y en el pie de la pieza.

## Desvíos

- Un primer borrador de `podiumFootText` armaba la fecha a mano y aceptaba un lunes inexistente (4261131 daba «31 NOV AL 7 DIC»); el test de `ref` inválido lo atrapó y se rehízo sobre `podiumPeriodOfRef` de `achievement-types.ts`. No quedó nada del borrador.
- Partida del plan: 35 archivos / 1072 tests en `src/modules/share`. Cierre: 37 / 1122.

## Bugs o sorpresas

Ninguno fuera del punto anterior.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-24 (store entre sesiones): mitigado con `reset()` en el cierre de sesión más `generation`, con tres tests de respuesta tardía. T-226-25 (promesa de Aura falsa): mitigado, el +N sale de `auraPerShare` y con null el cuerpo del aviso no menciona Aura (test).

## Self-Check: PASSED

Archivos y commits verificados (`91c8d40e4`, `ce904742c`, `bb4c46e74`, `cbd9dec5a`).
