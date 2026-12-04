---
phase: 222-accionables-para-el-profe
plan: 01
subsystem: api
tags: [accionables, reglas-puras, textos, tdd, unit-tests]
requires: []
provides:
  - "Contrato de tipos de la fase (types.ts)"
  - "Textos por defecto D-11, títulos, límites y validación única (texts.ts)"
  - "Reglas puras de los cinco grupos y classifyAccionables (rules.ts)"
affects: [222-02, 222-03, 222-04, 222-05]
tech-stack:
  added: []
  patterns: ["funciones puras sin base ni reloj", "validación única para leer y escribir (normalizeAccionableText)"]
key-files:
  created:
    - el-templo-api/src/modules/accionables/types.ts
    - el-templo-api/src/modules/accionables/texts.ts
    - el-templo-api/src/modules/accionables/rules.ts
    - el-templo-api/test/unit/accionables-texts.test.ts
    - el-templo-api/test/unit/accionables-rules.test.ts
  modified: []
key-decisions:
  - "Los defaults de D-11 llevan {gimnasio} en los tres lugares de DP-10 y nada más; resolveGymName usa split/join"
  - "molestiaDetail: la regla (a) filtra por classDate y además se guarda con classDate === referenceDate (doble resguardo de DP-3)"
  - "ageOn devuelve null si la edad da negativa (fecha de nacimiento futura)"
metrics:
  duration: "~25 min"
  completed: 2026-12-03
requirements-completed: [ACC-02, ACC-03, ACC-04]
---

# Phase 222 Plan 01: Contrato, textos y reglas puras de los accionables Summary

Las reglas y los textos de los cinco grupos de accionables (prueba, celebrar, nuevo, vuelve, molestia) existen como funciones puras en `el-templo-api/src/modules/accionables/`, con 91 tests unit y 9 mutaciones vistas en rojo.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 (RED) | `1439d9c0b` | test(222-01): tipos del contrato y test de los textos por defecto |
| 1 (GREEN) | `92095a783` | feat(222-01): textos por defecto de los accionables (D-11), límites y validación |
| 2 | `c1b53be64` | feat(222-01): reglas puras de los cinco grupos de accionables con sus tests |

La tarea 2 va en un solo commit (test + implementación): el RED se vio antes de escribir `rules.ts` (el módulo no existía, "Cannot find module"), pero no se commiteó un estado con tests rotos.

## Verificación

- `accionables-texts.test.ts`: 26 verdes. `accionables-rules.test.ts`: 65 verdes (los dos juntos: 91, < 1 s).
- `FRASES-OK` (10 frases de D-11 literales en `texts.ts`); `no le exijas el bloque completo...` = 1; `para seguir aprendiendo.` = 1; `El comienzo` = 2 (el default y el docblock de cabecera); `El Templo` fuera de comentarios = 0.
- Prettier: todos los archivos nuevos formateados.
- `lint:tenant`: `DISCREPANCIAS: 0`.
- API typecheck: 5 errores de base, ninguno en `accionables` (`@fastify/rate-limit`, `sharp` y derivados no resuelven porque los `node_modules` del worktree son enlaces al checkout principal; preexistente, ajeno al plan).
- Tipos de los tests (`tsconfig.test-check.json`): el comando terminó (647 líneas de salida de base), ninguna línea de `accionables-*.test.ts`.
- Archivos fuera de `src/modules/accionables/` y `test/unit/`: ninguno cambió. No hay integración que correr en este plan.

## Mutaciones (todas restauradas desde copia en el scratchpad, sin `git checkout`)

| # | Mutación | Resultado |
|---|---|---|
| 1 | texto por defecto: "aplauso" → "saludo" | ROJO: 1 test (textos de D-11 grupo por grupo) |
| 2 | `context: 160` → `161` | ROJO: 2 tests (límites del contrato y rechazo de 161) |
| 3 | vuelve: `>= 14` → `> 14` | ROJO: 2 tests ("14 días entra" y "vuelve después de" de la vista futura) |
| 4 | nuevo: `<= 30` → `<= 31` | ROJO: "el día 31 sale" |
| 5 | molestia: sacar el chequeo de `checkInRows === null` | ROJO: 2 tests (D-04 en molestia y D-04 en classifyAccionables) |
| 6 | molestia (b): no mirar la "ninguna" posterior | ROJO: "DP-4: moderada y después 'ninguna' → sale" |
| 7 | classify: orden de claves invertido | ROJO: 2 tests (orden de D-02 y los cinco juntos) |
| 8 | molestia: regla (a) aplicada aunque `classDate !== referenceDate` | ROJO: "vista futura: la energía baja de hoy no cuenta" (ver desvío 2) |
| 9 | `firstStartDateOf`: `firstPaidDate ?? firstWellhubDate` | ROJO: caso mixto "Wellhub hace un año + primera paga hoy" |

## Deviations from Plan

### Auto-fixed / ajustes

**1. [Rule 1 - Bug en la mutación, no en el código] Mutación 5 mal planteada la primera vez**
- Mi primera versión reemplazaba el `return null` por `checkInRows = []`, y eso da el mismo resultado observable (sin filas no entra). No mordía, y con razón: no era la mutación del plan. Se rehízo sacando el chequeo (con `null` la función explota) y ahí sí cayeron los dos tests de D-04. Sin cambios en el código de producción.

**2. [Mutación 8 sola con `if (true)` no muerde] Doble resguardo en la regla (a)**
- La regla (a) filtra las filas por `date === classDate` y además está guardada con `classDate === referenceDate`. Sacar solo el guard no cambia nada (en la vista futura no hay filas del día de la clase). La mutación se hizo cambiando también el filtro a `referenceDate` (que es lo que rompería de verdad DP-3) y ahí cae el caso de la clase futura. El doble resguardo es deliberado y queda así.

**3. [Rule 2 - criterio de grep] Comentario de una línea con el nombre literal**
- El criterio `grep -v '^\s*//\|^\s*\*' texts.ts | grep -c 'El Templo'` = 0 contaba el comentario `/** ... "El Templo" */`. Se reformuló el comentario para no nombrar el valor literal. Está en el commit `92095a783`.

### Decisiones de diseño menores (opción conservadora)

- `ageOn` devuelve `null` si la edad da negativa (nacimiento posterior a la fecha). Con edad 1 el detalle dice "1 año" y no "1 años".
- `pruebaDetail` usa `Object.hasOwn` para buscar los textos del cuestionario, para que un valor tipo "constructor" no salga del prototipo.
- `molestiaDetail` con varias filas del mismo tipo el mismo día toma la primera moderada del día (a) y, en (b), la última por fecha (empate: la que viene después en el arreglo). Los datos reales tienen una respuesta por tipo y día; no se agregó lógica para un caso que no existe.
- En la vista de un día pasado "(hoy)" se lee "ese día": se acepta, como dice el contrato.

## Dudas para Franco

Ninguna nueva. Las reglas siguen DP-3 a DP-7 y D-05 a D-10 tal cual están escritos.

## Known Stubs

Ninguno. No hay UI ni datos cableados en este plan.

## Threat Flags

Ninguno. T-222-01 (validación de textos) y T-222-02 (rol sin registro) quedaron mitigados y cubiertos por tests con mutación.

## Lección para el siguiente plan

- Los `node_modules` enlazados dejan 5 errores de base en el typecheck de la API (`@fastify/rate-limit`, `sharp`, etc.). Para los planes que toquen `src/app.ts`, comparar contra esos 5 y no contra "0 errores".

## Self-Check: PASSED

- Archivos: `types.ts`, `texts.ts`, `rules.ts`, `accionables-texts.test.ts` y `accionables-rules.test.ts` existen.
- Commits `1439d9c0b`, `92095a783` y `c1b53be64` presentes en `feat/222-accionables`.
