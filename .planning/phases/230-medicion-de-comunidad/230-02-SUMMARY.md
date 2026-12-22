---
phase: 230-medicion-de-comunidad
plan: 02
subsystem: api
tags: [fastify, medicion, comunidad, agora, olimpo, aura]

requires:
  - phase: 230-medicion-de-comunidad (plan 01)
    provides: "`recordCommunityUse`, `COMMUNITY_USE`, tabla `community_usage_days` y ayudas de test"
provides:
  - "Cinco eventos registrados en rutas que la app ya llama: `agora_open`, `olimpo_detail`, `olimpo_breakdown`, `encuentro_open`, `gift_sheet_open`"
  - "`recordEncuentroOpen`: descarta el refresco que la app pide sola tras anotarse o darse de baja (10 s)"
  - "`isOlimpoCoverRequest`: descarta el pedido de Olimpo de la portada de Ágora"
affects: [230-03, 230-04, 231]

tech-stack:
  added: []
  patterns:
    - "La ruta guarda la respuesta del servicio en una constante, registra y devuelve el mismo objeto"
    - "Una lectura propia previa al registro va dentro del try y ante la duda no cuenta"

key-files:
  created:
    - el-templo-api/src/modules/encuentros/encuentro-open.ts
    - el-templo-api/src/modules/aura/olimpo-cover.ts
    - el-templo-api/test/community-usage/agora-use.test.ts
    - el-templo-api/test/community-usage/olimpo-use.test.ts
    - el-templo-api/test/community-usage/gift-sheet-use.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/src/modules/aura/olimpo-routes.ts
    - el-templo-api/src/modules/aura/gift-member-routes.ts

key-decisions:
  - "La regla de la portada de Ágora vive solo en aura/olimpo-cover.ts y se evalúa sobre request.query"
  - "La ventana de 10 segundos vive solo en encuentros/encuentro-open.ts: signed_at contra el reloj de MySQL, left_at contra el de la app"
  - "GET /:id de encuentros responde 404 al staff (no 200 como decía el mapa de patrones): se dejó así y el filtro de rol de encuentro_open se prueba con la llamada directa"

patterns-established:
  - "Test de falla de una lectura propia: espiar app.db.select y lanzar solo para la clave de campos de esa lectura, contando los disparos"

requirements-completed:
  [REQ-01, REQ-02, REQ-03, REQ-04, REQ-08, REQ-09, REQ-10, REQ-11]

duration: 34min
completed: 2026-12-21
---

# Fase 230 Plan 02: Cinco eventos nuevos de comunidad Summary

**Entrar a Ágora, usar Olimpo por dentro, abrir un encuentro y abrir la hoja de regalar ya quedan anotados en `community_usage_days`, sin tocar la app y sin cambiar ninguna respuesta**

## Performance

- **Duración:** unos 34 min
- **Terminado:** 2026-12-21 22:15 (-03)
- **Tareas:** 3 de 3
- **Archivos:** 8 (5 nuevos, 3 modificados)

## Qué se construyó

| Ruta                                 | Evento                       | Cuándo no cuenta                                                           |
| ------------------------------------ | ---------------------------- | -------------------------------------------------------------------------- |
| `GET /members/encuentros/upcoming`   | `agora_open`                 | staff                                                                      |
| `GET /members/encuentros/:id`        | `encuentro_open` (con el id) | alta o baja propia de ese encuentro en los últimos 10 s; 404; staff        |
| `GET /members/aura/olimpo`           | `olimpo_detail`              | pedido de la portada (`tabla=mes&periodo=esta` sin `sede`); errores; staff |
| `GET /members/aura/olimpo/desglose`  | `olimpo_breakdown`           | errores; staff                                                             |
| `GET /members/aura/gifts/candidates` | `gift_sheet_open`            | errores; staff                                                             |

`POST /members/encuentros/seen`, `agora_seen_at`, `GET /gifts/pending` y `POST /gifts` no se tocaron.

Imprecisiones conocidas de `encuentro_open`, escritas en el módulo: tocar «Quiero ir» en un encuentro lleno cuenta como apertura, y una apertura real dentro de los 10 segundos de anotarse desde una tarjeta no se cuenta.

## Commits por tarea

1. **Tarea 1: `agora_open` y `encuentro_open`** - `6a621d1f3` (feat)
2. **Tarea 2: `olimpo_detail` y `olimpo_breakdown`** - `471c7f0b6` (feat)
3. **Tarea 3: `gift_sheet_open`** - `40916e128` (feat)

**TDD:** en las tres tareas el test se corrió antes de enganchar (RED), pero se commiteó junto con la implementación (un commit por tarea, como pidió la ejecución), así que no hay commits `test(...)` separados.

- Tarea 1: el RED falló por import (`encuentro-open` no existía). Para suplirlo, con la ventana desactivada a mano fallaron los dos casos de REQ-03 (alta y baja) y pasaron los otros 15. El archivo se restauró.
- Tarea 2: 10 rojos (todos los que exigen fila) y 4 verdes (los negativos).
- Tarea 3: 4 rojos y 2 verdes (los negativos).

## Verificación

Todo desde `el-templo-api/`, con los binarios de `./node_modules/.bin/`. Los tests, de a un archivo por vez.

| Comando                                                                           | Resultado                                                                                |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `tsc --noEmit`                                                                    | exit 0                                                                                   |
| `tsx src/db/scripts/lint-tenant.ts --base=$(git merge-base origin/master HEAD)`   | exit 0, `DISCREPANCIAS: 0`, allowlist sin cambios                                        |
| `NODE_OPTIONS=--max-old-space-size=4096 tsc -p tsconfig.test-check.json --noEmit` | sin `heap out of memory`; 287 errores (los de la base), ninguno en archivos de este plan |
| `vitest run test/community-usage/agora-use.test.ts`                               | 17 de 17                                                                                 |
| `vitest run test/community-usage/olimpo-use.test.ts`                              | 14 de 14                                                                                 |
| `vitest run test/community-usage/gift-sheet-use.test.ts`                          | 6 de 6                                                                                   |

Tests existentes de las rutas tocadas, **sin modificarlos** (REQ-10), 263 de 263:

| Archivo                                    | Resultado |
| ------------------------------------------ | --------- |
| `test/encuentros/agora-upcoming.test.ts`   | 18 de 18  |
| `test/encuentros/member-read.test.ts`      | 27 de 27  |
| `test/encuentros/signup.test.ts`           | 22 de 22  |
| `test/encuentros/consent-country.test.ts`  | 5 de 5    |
| `test/encuentros/agora-seen.test.ts`       | 25 de 25  |
| `test/encuentros/agora-past.test.ts`       | 15 de 15  |
| `test/encuentros/admin-edit.test.ts`       | 67 de 67  |
| `test/aura/olimpo-route.test.ts`           | 56 de 56  |
| `test/aura/gifts-member.test.ts`           | 22 de 22  |
| `test/scheduling/consent-exposure.test.ts` | 6 de 6    |

- `git diff` contra `origin/master` en `test/encuentros`, `test/aura`, `test/scheduling`, `el-templo-app`, `el-templo-admin` y `el-templo-web`: vacío.
- **Pendiente de CI:** la suite completa (incluida la batería de tenancy).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug del plan] El staff no recibe 200 en `GET /:id`**

- **Found during:** Tarea 1
- **Issue:** `230-PATTERNS.md` dice que el staff llega al éxito en el detalle del encuentro. En el código, `loadViewer` devuelve `null` para el staff y la ruta responde 404 (`el-templo-api/src/modules/encuentros/member-read-service.ts:461-462`).
- **Fix:** ningún cambio de producto. El test del coach afirma 404 en el detalle y además llama a `recordEncuentroOpen` con su id, para probar que el registro lo filtra igual.
- **Files modified:** `el-templo-api/test/community-usage/agora-use.test.ts`
- **Commit:** `6a621d1f3`

### Cambios de instrucciones respecto del plan

- El `verify` del plan usa `npx --no-install`, `pnpm lint:tenant` y un `tsc` de tests que da verde falso: se usaron los binarios locales, heap ampliado y salida a archivo.
- El plan dice no commitear el SUMMARY; el pedido de ejecución indicó lo contrario y se siguió el pedido.
- Tests de más respecto de `behavior`: la variante en que la lectura de inscripciones rechaza, el coach en el desglose y en la hoja de regalar, y `tabla` inválida en las dos rutas de Olimpo.

**Total:** 1 corrección de expectativa. Sin cambios de alcance.

## Lecciones para los planes siguientes

1. **El staff recibe 404 en las rutas de encuentro del alumno** que pasan por `loadViewer` (detalle, y según `230-PATTERNS` también anotarse y darse de baja): no esperar 200.
2. **Cambiar el rol de una persona invalida su token** (401 `ROLE_CHANGED`): volver a loguear después del cambio.
3. **`seedActiveMember` no devuelve el email.** Si hay que volver a loguear (reloj falso), pasar `email` y usar `pass123456`.
4. **Las corridas largas pasan a segundo plano a los 180 s** (`admin-edit`, `olimpo-route`): un archivo por llamada evita acumular tiempo.
5. **El pedido automático de la tarjeta** (`useAgoraEncuentroActions.ts:27`) sale después de anotarse, también con `lleno`; la baja desde la tarjeta no existe en ese composable, pero la ventana la cubre igual.

## Issues Encountered

Ninguno que quede abierto. Sin pasos manuales, variables de entorno ni flags. No se hizo push.

## Known Stubs

Ninguno.

## Next Phase Readiness

- Listo para 230-03 (los siete eventos copiados). REQ-08, REQ-09 y REQ-10 quedan cubiertos para estas cinco rutas; el plan 03 los tiene que cubrir en las suyas.
- Si la app cambia lo que pide la portada (`COVER_REQUEST`), hay que cambiar `olimpo-cover.ts`.

## Self-Check: PASSED

Los 5 archivos nuevos existen y los 3 commits de tarea están en la rama.
