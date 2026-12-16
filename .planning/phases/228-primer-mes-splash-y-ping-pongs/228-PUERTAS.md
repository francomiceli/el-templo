# Phase 228 — Puertas de entrada: cómo funcionan HOY y qué test lo fija

**Fijado el 2026-12-15, ANTES de cambiar código.** Commits `d4e93050a`, `90da4b48d`, `f30f01078`, `b4cd07f43`, `e40625515` en `feat/primer-mes`: solo archivos de test, cero cambios en `src/`.

**Regla de la fase (R-07):** estos tests pasan antes y tienen que pasar después. Lo único que se les puede agregar son casos del camino nuevo. Si un plan necesita cambiar una afirmación existente de estos archivos, se frena y se anota por qué.

## Archivos

| Clave | Archivo | Tests | Corrida del 15-12 |
|---|---|---|---|
| A | `el-templo-api/test/entrada/puertas-de-entrada.test.ts` | 24 | 24 de 24 |
| C | `el-templo-api/test/entrada/contrato-app-vieja.test.ts` | 25 | 25 de 25 |
| P | `el-templo-app/test/puertas-de-entrada.test.ts` | 44 | 44 de 44 |
| R | `el-templo-app/test/puertas-de-entrada-arranque.test.ts` | 23 | 23 de 23 |
| D | `el-templo-app/test/puertas-de-entrada-deep-link.test.ts` | 15 | 15 de 15 |

Cómo correrlos (de a uno, en primer plano, nunca dos vitest a la vez):

```bash
cd el-templo-api && ./node_modules/.bin/vitest run test/entrada/puertas-de-entrada.test.ts
cd el-templo-api && ./node_modules/.bin/vitest run test/entrada/contrato-app-vieja.test.ts
cd el-templo-app && ./node_modules/.bin/vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts
```

**Estado base de la suite de la app (15-12):** 275 de 276 archivos y 6.089 de 6.091 tests pasan. Las 2 fallas son previas y ajenas: `test/level-display.test.ts` espera 5 niveles y hoy hay 6 (`kairos`). Hay que arreglar ese test antes de que el CI empiece a correr la suite de la app (T-19), o el CI nace rojo.

## Las puertas

«Marca» = `member_profiles.onboarding_completed_at`. La API la devuelve como `onboardingCompleted` en login, `/auth/me` y el canje del magic link.

| # | Puerta | Qué hace hoy | Test que lo fija |
|---|---|---|---|
| 1 | Registro propio | `POST /auth/register` responde 200, crea `freemium` sin fila de perfil. La respuesta NO trae `onboardingCompleted`: la app lo lee como «no» y manda al cuestionario. | A › Registro propio. P › El guard › «registro propio…» |
| 2 | Login con contraseña | Sin fila → false. Con fila pero sin marca → false (tener fila no es haber hecho el cuestionario). Con marca → true. Credenciales malas → 401. | A › Login (a), (b), (b2), (c), credenciales inválidas |
| 2b | Destino tras el login (app) | Orden fijo: invitación pendiente → activar; sin marca → cuestionario; si no → `/`. No consume el destino pendiente (se consume al montar Mi Templo). | P › Destino tras el login |
| 3 | Alta por recepción | `POST /admin/members` sin plan nace `prueba`; entra con la contraseña temporal; false; sin fila. | A › Alta por el admin |
| 3b | Alta mínima (PoS del profe) y lead de prueba | Nacen SIN email: no pueden entrar con email y contraseña. Entran solo por magic link o cuando recepción les carga el mail. | A › Alta por el admin › `createMinimalMember`. A › Sesión de prueba (a) |
| 4 | Magic link | Canje por POST. Sin marca → false; con marca → true. Destinos: `reservas-prueba`, `volver`, `reservas`. Token roto → 401. Se puede usar más de una vez. | A › Magic link (5). `test/campaigns-magic-link.test.ts` |
| 4b | Magic link en la app | El canje activa un permiso para saltar el cuestionario, atado al usuario y solo en memoria. Canje fallido sin sesión → guarda el destino y va a `/login`. | P › El guard › «magic link…». D (15). `test/useMagicLink.test.ts`, `test/deep-links.test.ts` |
| 5 | Sesión de prueba, autoservicio | Registro + `reserve-trial` → pasa a `prueba`, sin fila, `/me` 200 y false. | A › Sesión de prueba (b) |
| 6 | Wellhub | El webhook crea al visitante; no entra hasta que el staff le habilita el acceso; después entra, false, sin fila. | A › Wellhub. `test/wellhub/member-card-app-access.test.ts` |
| 7 | Invitación de un amigo | Activar da 201; queda `prueba`, sin fila ni marca; después hace el cuestionario. | A › Invitación (3). `test/invitations/` |
| 8 | Reinstalar | Sin sesión guardada → sin sesión → login. | `src/boot/__tests__/auth.test.ts`. `test/router-guard.test.ts` |
| 9 | Sesión vencida | Access vencido → 401 «Token invalido o ausente». Refresh válido → par nuevo. Refresh inválido → 401. En la app: refresh rechazado → `/login`; error de red → no desloguea. Sin refresh guardado: va directo a `/me` con el token vencido. | A › Sesión vencida (3). R › Interceptor (5). `axios-refresh-lock.test.ts` |
| 10 | Arranque con mala red | `/me` 401 o 403 → desloguea. `/me` 5xx, sin respuesta, tope de tiempo o 429 → NO desloguea: entra sin perfil. Con perfil nulo el guard NO manda al cuestionario. | R › Arranque en frío (11). P › El guard › perfil null |
| 11 | App vieja (1.9.10 a 1.10.2) | Manda `/onboarding/complete` con 5 respuestas (201, +5 la primera vez, 0 la segunda), `/onboarding/analytics`, las 3 rutas de El comienzo, `intro-stories`, y lee un conjunto fijo de claves de `/auth/me` y de `/me/prompt`. | C (25) |
| 11b | El cuestionario (app) | No tiene salida: ni saltear ni cerrar sesión. Si el envío falla, devuelve nulo y el alumno queda en la última pregunta. El cuestionario va antes que el Desafío de la Barra. | P › El cuestionario (11). P › El guard |
| 12 | Android reinicia la app | Se recupera solo Compartir (pieza y origen de la foto, 10 minutos; sin sesión se descarta). | `src/modules/share/__tests__/share-resume.test.ts`, `src/boot/__tests__/share-resume.test.ts` |
| 13 | Notificación o link con la app cerrada | Sin sesión guarda el destino y va a login; con sesión pasa por el guard. | D. `test/deep-links.test.ts` |
| — | Lo que salta solo | Sin marca, la Guía nunca se abre sola. | P › intro-auto-open. `intro-auto-open.test.ts` (34) |
| — | Crons que miran la marca | El push de energía de la mañana y el recálculo de segmentos dejan afuera a quien no tiene marca. | A › Crons (2) |

## Lo que salió al fijar (condiciona el plan)

1. **Tener fila en `member_profiles` no dice nada.** La crean intro-stories, la celebración de Aura, El comienzo, la comunidad, la foto y el Ágora. Toda lógica nueva mira las marcas, nunca la existencia de la fila.
2. **El registro no devuelve `onboardingCompleted`.** La app nueva no puede depender de la respuesta del registro para decidir: tiene que pedir `/auth/me?camino=2`.
3. **Hay alumnos sin email** (alta mínima del profe, lead de prueba). Su primera entrada es siempre por magic link: es una puerta de primer login tan real como el registro.
4. **El destino pendiente se consume al montar Mi Templo.** El splash va antes de Mi Templo, así que no lo toca; pero un splash que no llegue a Mi Templo dejaría el destino sin consumir. Otro motivo para que todo error termine en Mi Templo (R-01).
5. **Sin refresh guardado y con el access vencido**, la app va directo a `/me`: el 401 la manda a login. Es el comportamiento de hoy, no se cambia.
6. **`/onboarding/complete` descarta en silencio los campos de más** (no da 400). Un cuerpo nuevo mandado a esa ruta «funcionaría» sin guardar nada: por eso el camino nuevo usa rutas propias (T-01).

## Después de la fase: qué debe seguir igual y qué cambia

| Caso | App vieja | App nueva, apagado | App nueva, encendido |
|---|---|---|---|
| Alumno con la marca vieja | Igual que hoy | Igual que hoy | Igual que hoy (no ve splash). El método nuevo (T-24) |
| Alumno sin marca, primera apertura | Cuestionario obligatorio (hoy) | Cuestionario obligatorio (hoy) | Splash que se puede saltear → Mi Templo |
| Alumno que ya entró por el camino nuevo | Cuestionario (la app vieja no conoce la marca nueva) | Directo a Mi Templo, sin splash ni ping pongs que salten | Directo a Mi Templo; ping pongs según las clases |
| Cualquier error al decidir | Como hoy | Mi Templo | Mi Templo, y el ping pong queda en la tarjeta |
