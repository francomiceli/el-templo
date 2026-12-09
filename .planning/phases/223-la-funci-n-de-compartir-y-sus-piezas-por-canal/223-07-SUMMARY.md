---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 07
subsystem: api
tags: [share, splash, prompt-queue, communications]
requires: ["223-03", "223-03b", "223-06"]
provides:
  - "Variante share_piece en GET /api/communications/me/prompt?pieces=1"
  - "Registro de proveedores del aviso a pantalla completa (vacío en la 223)"
  - "Contrato PieceContent / SplashPiece"
affects: [223-08, 223-14, 225, 226, 227]
tech-stack:
  added: []
  patterns:
    - "registro de módulo con función que des-registra (igual que registerPieceKind)"
key-files:
  created:
    - el-templo-api/src/modules/share/splash-providers.ts
    - el-templo-api/test/unit/share-splash-providers.test.ts
    - el-templo-api/test/share/splash-prompt.test.ts
  modified:
    - el-templo-api/src/modules/share/types.ts
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/src/modules/communications/schemas.ts
    - el-templo-api/src/modules/communications/routes.ts
key-decisions:
  - "Prioridad (supuesto de planificación, sin confirmar por Franco): vencimiento del plan, pieza lista, avisos del staff, valoración, mejora. Vive en un solo bloque de PromptService.resolvePrompt: para moverla se mueve ese bloque"
  - "Solo los alumnos (rol member) reciben la variante, aunque pidan pieces=1: los eventos de compartir son del alumno, y a un coach el aviso se le repetiría para siempre"
requirements-completed: [D-09, D-10, D-20, SC-5]
completed: 2026-12-09
---

# Phase 223 Plan 07: La pieza lista en la cola de pop-ups Summary

La cola de pop-ups del servidor sabe devolver "hay una pieza lista para compartir" como un pop-up más, uno solo por apertura, una vez por pieza, solo a apps que lo piden y nunca a menores. En producción no muestra nada: el registro de proveedores está vacío.

## Cómo le llega el aviso a la app (contrato para los planes 08 y 14)

### Pedido

`GET /api/communications/me/prompt?pieces=1`. Sin `pieces=1` la respuesta es la de siempre y nunca trae `share_piece` (las apps en tiendas hacen `reportEvent(prompt.aviso.id, ...)` con cualquier prompt: una variante sin `aviso` las rompería). Cualquier otro valor de `pieces` (`2`, `true`) da 400. Un usuario que no es alumno (coach, admin) con `pieces=1` no recibe la variante.

### Respuesta

Campo `prompt` con `kind: "share_piece"`. Esta variante NO trae `aviso`, `daysRemaining` ni `pending`; trae `piece`:

```json
{
  "prompt": {
    "kind": "share_piece",
    "piece": {
      "kind": "week",
      "ref": 20261130,
      "title": "...",
      "subtitle": "...",
      "content": {
        "kicker": "...",
        "hero": { "value": "12", "unit": "sesiones" },
        "routes": [{ "label": "...", "zones": ["...", "..."] }],
        "messageLead": "..."
      }
    }
  }
}
```

Forma final (`el-templo-api/src/modules/share/types.ts`, la espeja la app en `el-templo-app/src/modules/share/types.ts`):

- `PieceRoute { label: string; zones: string[] }`
- `PieceContent { kicker: string; hero: { value: string; unit: string }; routes: PieceRoute[]; messageLead: string }`: `routes` trae como máximo 4 (el schema lo limita con `maxItems: 4`), ya ordenadas por intensidad (D-36). `messageLead` es la frase que acompaña al link.
- `SplashPiece { kind: PieceKind; ref: number; title: string; subtitle: string; content: PieceContent }` con `PieceKind` in `invite | week | month | year | achievement`.

Importante para la app: el tipo de `kind` del prompt pasa a ser `plan_expiry | share_piece | aviso | rating | improvement`. La app tiene que tratar `share_piece` por separado: no hay `aviso.id` y no se llama a `POST /communications/me/avisos/:id/event`.

### Cómo se marca como visto

Con el evento ya existente del plan 06: `POST /api/members/share/events` con `{ kind, ref, event: "presented" }` (los `kind` y `ref` de `piece`). La app lo manda en el momento en que el aviso se muestra, tanto si después el alumno comparte como si lo cierra con "Ahora no". Pone `first_presented_at` (una sola vez) y desde ahí la pieza deja de ofrecerse. Otra pieza distinta (otro tipo u otro `ref`) sí puede ofrecerse más adelante. El servidor NO marca la pieza al devolverla: si ese pedido terminó mostrando otra cosa o la app se cerró antes de dibujarla, la pieza espera a la próxima apertura y no se pierde.

## Reglas y dónde viven

| Regla | Dónde | Test |
| --- | --- | --- |
| Un solo aviso por apertura | la cola corta en el primer escalón que aplica | (6), (7) |
| Una vez por pieza | `resolveSplashPiece` descarta las de `share_pieces.first_presented_at` no nulo | (4), (5), (13) |
| Gana el período más largo, a igual período el `ref` más alto | `pickSplashCandidate` | unitario (10 casos), (5) |
| Después del vencimiento del plan, antes del staff | bloque único en `resolvePrompt` | (6), (7) |
| Menores nunca | `resolveShareViewer` corta antes de correr proveedores | (8), cuenta 0 llamadas |
| App vieja nunca | solo con `pieces=1` | (3) |
| Proveedor que lanza no tumba la cola | try/catch por proveedor con `log.warn` | (9), (9b) |
| Hoy no muestra nada | registro vacío: sin proveedores no hay consulta extra | (1), grep |

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`.
- Prettier limpio en todos los archivos tocados.
- Test unitario `share-splash-providers.test.ts` (10 casos): corrido y en verde.
- Tipos de los tests nuevos con tsconfig acotado (scratchpad `tsconfig.223-07.json`): solo los errores previos y ajenos de siempre (`src/app.ts`, `sharp`, `per-user-rate-limit`, `test/helpers.ts`, `test/subscriptions/_helpers.ts`).
- Test de integración `test/share/splash-prompt.test.ts` escrito, NO corrido (MySQL, lo corre CI): 14 casos.
- Registro vacío: `grep -rn "registerSplashProvider(" el-templo-api/src` solo encuentra la definición.
- Sin migraciones y sin rutas nuevas (el manifiesto de rutas no cambia: `GET /me/prompt` ya existía). La próxima migración libre sigue siendo 0385. `ENTRADAS_BASELINE` sigue en 652.

## Deviations from Plan

- **Solo rol alumno** (Rule 2): el plan decía solo `pieces=1`; la ruta también exige `role === "member"`, porque el evento `presented` responde 403 a quien no es alumno y la pieza se repetiría para siempre a un coach. Caso (12) lo prueba.
- **Casos de más** en el test de integración: 14 en lugar de 10 (9b proveedor roto + proveedor sano, 11 una pieza no presentada espera, 12 coach, 13 otra pieza del mismo tipo).
- Los tests existentes de la cola (`test/communications/prompt-endpoint.test.ts`) no se tocaron: no afirman la cantidad de tipos de aviso ni el orden con piezas, y sin `pieces=1` el comportamiento es idéntico.
- `pnpm typecheck:tests` no se corrió (regla de la fase: se queda sin memoria); se usó tsconfig acotado.
- Trailer de commit `Claude Sonnet 5.5` (el modelo real) en lugar de "Fable 5.2".

## Issues / riesgos

- Si dos piezas coinciden, la que no sale espera a otra apertura, pero solo si sigue siendo candidata de su proveedor. Cómo decide cada fase cuándo una pieza deja de ser candidata (por ejemplo, una semana vieja) es de los planes 225 a 227.
- El 223-14 (la app) tiene que mandar `presented` al mostrar el aviso; si no lo hace, el aviso saldría en cada apertura.
- `piece.kind` se serializa como string libre en el schema de respuesta (no enum), para no fijar el catálogo en dos lugares.

## Known Stubs

Ninguno de datos: el registro de proveedores está vacío a propósito, es el comportamiento pedido por la fase (el mecanismo está construido y probado con tipos de prueba).

## Threat Flags

Ninguno nuevo: la variante y el parámetro están cubiertos por T-223-28 a T-223-32.
