---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 29
subsystem: cierre de la fase (verificación, UAT, tabla de tests)
tags: [cierre, uat, verificacion, recorridos]
requires: [228-01..228-28, 228-30]
provides: [228-UAT.md, tabla decisión → requisito → test, resultados reales de R-07]
affects: []
key-files:
  created:
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/228-UAT.md
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/228-29-SUMMARY.md
  modified: []
decisions:
  - "Las capturas del reproductor no se re-corrieron: el código de `el-templo-app/src` es idéntico al de 228-30 (`git diff 3ec679ab7 HEAD -- el-templo-app/src` vacío)"
  - "Los criterios del ROADMAP se calificaron con la regla: «cumplido» solo si no hay nada sin probar; los demás, «con salvedad» con la salvedad escrita"
metrics:
  completed: 2026-12-16
  tasks: 3
---

# Fase 228 Plan 29: cierre de la fase, UAT y tabla de tests — Resumen

Se corrió todo lo de R-07 sobre el HEAD `30d9d13c1`, se escribió `228-UAT.md` para Franco y la tabla decisión → requisito → test con 99 filas cuyos nombres se verificaron de forma mecánica contra el código de hoy. No se cambió ninguna línea de código, no hay push ni bump. Nada falló de forma persistente.

## A. Verificación final (resultados reales)

### Caracterización (no se quitó ni cambió ninguna afirmación)

`git diff <commit que lo creó> HEAD --numstat` de cada archivo: **vacío, 0 líneas quitadas y 0 agregadas** (los cinco quedaron tal cual los creó la fase 0). `router-guard.test.ts` tampoco cambió desde `771b0c20f` (el inicio de la rama).

| Archivo | Creado en | Resultado |
|---|---|---|
| `el-templo-api/test/entrada/puertas-de-entrada.test.ts` (A) | `d4e93050a` | 24 de 24 |
| `el-templo-api/test/entrada/contrato-app-vieja.test.ts` (C) | `90da4b48d` | 25 de 25 |
| `el-templo-app/test/puertas-de-entrada.test.ts` (P) | `f30f01078` | 44 de 44 |
| `el-templo-app/test/puertas-de-entrada-arranque.test.ts` (R) | `b4cd07f43` | 23 de 23 |
| `el-templo-app/test/puertas-de-entrada-deep-link.test.ts` (D) | `e40625515` | 15 de 15 |
| `el-templo-app/test/router-guard.test.ts` | (anterior a la fase) | 22 de 22 |

### API (de a un archivo, primer plano)

`tsc --noEmit -p .`: salida 0. `pnpm lint:tenant`: salida 0, `DISCREPANCIAS: 0`.

| Archivo | Resultado |
|---|---|
| `test/entrada/puertas-de-entrada.test.ts` | 24 de 24 |
| `test/entrada/contrato-app-vieja.test.ts` | 25 de 25 |
| `test/entrada/camino-capacidad.test.ts` | 26 de 26 |
| `test/migrations/0392-primer-mes-camino.test.ts` | 10 de 10 |
| `test/migrations/0393-metodo-rutas-formatos.test.ts` | 9 pasados, 1 salteado (la ruta BL no existe en la base de test; está dicho en el nombre del caso) |
| `test/db/tenant-tables.test.ts` | 18 de 18 |
| `test/migrations/0192-0195-tenant-columns.test.ts` | 6 de 6 |
| `test/migrations/0196-tenant-unique-contracts.test.ts` | 12 de 12 |
| `test/migrations/0190-0191-tenants.test.ts` | 12 de 12 |
| `test/tenancy/iso-01-manifiesto.test.ts` (manifiesto en 669) | 13 de 13 |
| `test/unit/camino-rules.test.ts` | 95 de 95 |
| `test/unit/camino-capability.test.ts` | 38 de 38 |
| `test/unit/aura-amounts-sync.test.ts` | 4 de 4 |
| `test/unit/aura-movement-labels.test.ts` | 28 de 28 |
| `test/camino/camino-service.test.ts` | 29 de 29 |
| `test/camino/camino-aura.test.ts` | 18 de 18 |
| `test/camino/camino-routes.test.ts` | 19 de 19 |
| `test/camino/camino-prompt.test.ts` | 20 de 20 |
| `test/camino/camino-crons.test.ts` | 3 de 3 |
| `test/camino/primer-mes-diaria.test.ts` | 16 de 16 |
| `test/camino/camino-catalog.test.ts` | 7 de 7 |
| `test/members/ficha-camino-goal.test.ts` | 7 de 7 |
| `test/reports/inactive-pain-point.test.ts` | 8 de 8 |
| `test/comienzo/comienzo-routes.test.ts` | 13 de 13 |
| `test/comienzo/comienzo-service.test.ts` | 30 de 30 |
| `test/onboarding/onboarding.test.ts` | 24 de 24 |

Total de la API: 26 archivos, **sin una falla**. Cada archivo tardó entre 32 y 142 segundos. El primer grupo de 10 lo pasó el harness a segundo plano a los 180 s (se esperó su aviso, sin bucles).

### App, admin y eslint

- **Suite entera de la app:** 306 archivos, **7.237 de 7.237**.
- **Typecheck de la app** (`typecheck-app.sh`): «9 errores, 0 nuevos contra la base».
- **Admin** (con el binario de la API): `primer-mes-labels.test.ts` 21 de 21; `primer-mes-admin-source.test.ts` 15 de 15. Sin typecheck (no hay binario válido).
- **eslint** (`-c ./eslint.config.js`) sobre todos los archivos de la app y del admin cambiados desde `771b0c20f`: app 0 errores y 1 advertencia (`Capacitor` sin usar en `src/boot/axios.ts`, que ya estaba así en la base, no la introdujo la fase); admin 0 y 0. La API no tiene eslint propio: su gate de lint es `lint:tenant` (arriba).
- **CI (REQ-21):** `.github/workflows/ci.yml` línea 181 `- name: Unit tests`, línea 182 `run: pnpm test` (job de la app). No corrió todavía en GitHub.

### Recorridos de las puertas (Chrome de Windows sin ventana, API simulada, HEAD `30d9d13c1`)

Logs en `.docs/capturas-228/puertas-despues/corrida-*-229.log` (fuera del repo).

| Escenario | Resultado | Contra el «antes» / «después» |
|---|---|---|
| `apagada` (alumno actual) | primera pasada 25 de 26: falló `02a-login-sin-marca` («no apareció input[type=email]»), repetida `--only=02` 3 de 3 | **25 de 25 coinciden con `228-RECORRIDOS-ANTES.md`** |
| `api-vieja` | 26 de 26 | 16 coinciden y **9 cambian por diseño** (228-16: el alumno sin marca vieja entra a Mi Templo), 0 sin explicación |
| `encendida` (puertas) | 25 de 25 con las 25 puertas; el comando se cortó por el `timeout 590` al terminar las variantes nuevas (exit 143, sin línea de total, 0 fallas impresas) | 16 coinciden, 9 cambian por diseño, 0 sin explicación |
| `encendida` variantes N (splash y camino nuevo) | 15 de 15 (repetidas aparte tras el corte) | igual que `228-RECORRIDOS-DESPUES.md` |
| `encendida --fallas` F (F2, F5 a F10) | 14 de 14, todas terminan en Mi Templo | igual |
| `encendida` S (salto solo) | 12 de 12 | igual |

La falla de `02a` fue del guion: corrió al mismo tiempo que la cola de tests de la API (CPU compartida) y no volvió a pasar con la máquina libre. Sin `chrome.exe` del perfil, servidores ni páginas auxiliares dejados (revisado con `ps` y PowerShell). **Hallazgos reales de la app: ninguno.**

### Capturas (REQ-16)

**No se volvieron a correr hoy.** Justificación verificable: `git diff 3ec679ab7 HEAD -- el-templo-app/src` está vacío (lo único que entró después es la versión 1.10.3 y el merge de master sin cambios en `src/`). Valen las de 228-30: 44 iguales y 7 cierres distintos por el cambio pedido por Franco el 16-12.

## B y C. UAT y tabla

- `228-UAT.md`: secciones 0 a 8 más la tabla final, en el orden pedido. Cabecera con 8 líneas de lo esencial.
- Tabla: **99 filas** (cada una con archivo y nombre del caso). Chequeo mecánico de una sola pasada sobre el propio UAT: 99 verificadas, **0 faltan**. REQ-01 a REQ-22 aparecen todos en el documento. 19 requisitos (01 a 15, 17, 18, 19 y 22) tienen casos de test con nombre verificado; REQ-16 (capturas), REQ-20 (recorridos) y REQ-21 (CI) quedan respaldados por scripts o por el CI, no por un caso con nombre (dicho en la tabla).
- Una fila usa una plantilla (`${sketch} pantalla ${screen.n}`): genera los 47 casos «063 pantalla 1» a «069 pantalla 7»; el chequeo verifica la plantilla literal.
- Decisiones sin test propio, con su motivo, al final de la tabla: P-16, T-26 y las que se prueban a través de otras.

## Decisiones tomadas

- Capturas no re-corridas (motivo arriba).
- Criterios del ROADMAP: 2 cumplidos (el 2 y el 4), 7 «con salvedad» (1, 3, 5, 6, 7, 8, 9) y ninguno «no cumplido». Las salvedades están en el UAT sección 8.
- En el UAT se avisó de dos cosas que los planes no decían: que staging y producción comparten servidor pero tienen cada uno su base (corregido por el orquestador: las migraciones y las claves van por separado en cada una, staging con el push a staging y producción con el push a master) y que el pipeline publica la versión web junto con la API, así que la web ve lo nuevo de inmediato.
- La consulta diaria no muestra teléfono (el plan lo mencionaba): el `.sql` lista id, versión, plataforma, alta y último error, sin datos personales a propósito. El UAT lo dice como es.

## Desvíos

- Plan: hasta 4 corridas completas de recorridos; la de `encendida` se cortó por el tope de 590 s (se repitió solo N). Sin impacto en el resultado.
- Los commits llevan la atribución del entorno (Claude Sonnet 5.5), como los planes anteriores.
- Ningún arreglo de código ni de test.

## Lo que queda para Franco

1. Leer `228-UAT.md`: probar en staging con cuentas nuevas (sección 1), responder los textos en borrador (2) y las decisiones vetables (3).
2. Decidir si se programa la consulta diaria (5) y si se corrigen AMRAP y Stretching.
3. El push y el deploy los pide él (staging primero). La versión de la app no se subió.
4. Después del push mirar el CI: el paso `Unit tests` de la app se estrena ahí.
5. Borrar el worktree `et-primer-mes` cuando se cierre la entrega, con su OK.

## Self-Check: PASSED

- `228-UAT.md` existe y contiene `## Tabla decisión → requisito → test`; REQ-01 a REQ-22 presentes; 0 marcadores sin llenar.
- Los 99 nombres de caso de la tabla existen literalmente en su archivo.
- `git status --short` sin cambios en `el-templo-api/`, `el-templo-app/`, `el-templo-admin/` ni `.github/`.
