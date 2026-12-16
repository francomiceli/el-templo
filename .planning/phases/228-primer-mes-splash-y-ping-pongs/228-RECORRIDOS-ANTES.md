# 228 — Recorridos de las 13 puertas: la foto del ANTES

Corrida del 16-12 sobre la app de hoy (`quasar dev`, 390x844, API simulada por puerta). Commit de la app: `44b0f9505` (sin cambios en `src/` de las tres apps desde ese commit; el reproductor nuevo existe pero NO está enganchado a la entrada). Scripts: `ef279efd9`. Motor B (Chrome de Windows sin ventana). Resultado completo: `.docs/capturas-228/puertas-hoy/resultado.json` (con los pedidos que hizo la app) y una captura por variante (`<id>.png`), ambos ignorados por git.

**Resultado: 24 de 24 variantes coinciden con lo esperado de `228-PUERTAS.md`** (corrida completa 2, la última). Parte automatizable de las 13 puertas: coinciden 13 de 13. «No automatizable» va aparte (abajo).

## Cómo se llegó a 24 de 24 (sin maquillar)

- **Corrida 1** (con el guion ya reescrito a `execFile` asíncrono): 17 pasan y 7 fallan. Las 7 eran errores del guion, ninguna es un hallazgo de la app:
  - `10-500`, `10-sin-respuesta`, `10-lento`, `10-429` y `09c-vencida-red` (deslogueaban): el guion guardaba un token `token-mentira` que no es un JWT. El arranque de la app (`boot/auth.ts`, `decodeAuthUser`) arma la sesión optimista con los claims `userId`, `email` y `role` del token; sin claims no hay sesión y va a `/login`. Con un JWT de mentira (sin firma real) las 5 entran a Mi Templo, que es lo que fija el test R. De paso se comprobó que `/me` 500, 429, sin respuesta y lento (tope de 8 s) no desloguean, con el navegador de verdad.
  - `07-invitacion`: el guion ponía la invitación pendiente en la respuesta de la API. La app la guarda ella misma al abrir `/login?invitacion=CODE` (`LoginPage.vue`, fase 194 D-06). Ahora el guion entra por ese link.
  - `13a`: el guion esperaba que, sin sesión, `/reservas` se recordara y se retomara tras el login. En la web NO pasa: el destino pendiente (`setPendingRoute`) solo lo guardan el toque de una notificación y `appUrlOpen`, ambos nativos. En la web, sin sesión va a `/login` y tras entrar con marca va a `/mi-templo`. Lo que se mide ahora es eso (`13a-ruta-interna-sin-sesion-web`); el rescate del destino queda como «no automatizable».
- **Subconjunto** (solo las 9 variantes corregidas): 9 de 9.
- **Corrida 2** (completa, 24 variantes, unos 6 min): 24 de 24.
- Se usaron 2 corridas completas de las 4 permitidas.

## Tabla

«Llegó a» es la ruta final de la app. «Esperado» sale de `228-PUERTAS.md` y de los tests que fijan cada puerta.

| Puerta | Variante | Llegó a | Esperado | Coincide |
|---|---|---|---|---|
| 1 Registro propio | `01-registro` (la respuesta no trae `onboardingCompleted`) | `/onboarding` | `/onboarding` (la app lo lee como «no») | sí |
| 2 Login | `02a` sin marca | `/onboarding` | `/onboarding` | sí |
| 2 Login | `02b` con marca | `/mi-templo` | `/mi-templo` | sí |
| 2 Login | `02c` credenciales malas (401) | `/login` | `/login` | sí |
| 3 Alta por recepción | `03` (prueba, sin marca; entra con la clave temporal) | `/onboarding` | `/onboarding` | sí |
| 4 Magic link | `04a` canje OK, sin marca, destino `reservas` | `/reservas` | `/reservas` (salta el cuestionario) | sí |
| 4 Magic link | `04b` igual, y recarga la página | `/onboarding` | `/onboarding` (el permiso vive solo en memoria) | sí |
| 4 Magic link | `04c` token roto (401), sin sesión | `/login` | `/login` | sí |
| 5 Sesión de prueba | `05` con sesión, sin marca | `/onboarding` | `/onboarding` | sí |
| 6 Wellhub | `06` habilitado, sin marca | `/onboarding` | `/onboarding` | sí |
| 7 Invitación | `07` código pendiente + login | `/activar-invitacion` | `/activar-invitacion` (antes que el cuestionario) | sí |
| 8 Reinstalar | `08` sin sesión guardada | `/login` | `/login` | sí |
| 9 Sesión vencida | `09a` access vencido, refresh válido | `/mi-templo` | `/mi-templo` | sí |
| 9 Sesión vencida | `09b` refresh rechazado (401) | `/login` | `/login` | sí |
| 9 Sesión vencida | `09c` refresh sin respuesta | `/mi-templo` | no desloguea (`no: /login`) | sí |
| 10 Mala red | `10-500` | `/mi-templo` | entra sin perfil, no al cuestionario | sí |
| 10 Mala red | `10-sin-respuesta` | `/mi-templo` | ídem | sí |
| 10 Mala red | `10-lento` (/me tarda 9,5 s, tope de 8 s) | `/mi-templo` | ídem | sí |
| 10 Mala red | `10-429` | `/mi-templo` | ídem | sí |
| 10 Mala red | `10-401` | `/login` | desloguea | sí |
| 10 Mala red | `10-403` | `/login` | desloguea | sí |
| 11 App vieja / cuestionario | `11` ruta interna con sesión sin marca | `/onboarding`, sin «Saltear» ni «Cerrar sesión» | `/onboarding` sin salida | sí |
| 12 Android reinicia | `12` recarga a mitad del cuestionario | `/onboarding` | `/onboarding` | sí (solo la recarga) |
| 13 Notificación o link | `13a` (web) sin sesión → login con marca | `/mi-templo` | web: sin destino pendiente | sí (ver nota) |
| 13 Notificación o link | `13b` con sesión, sin marca | `/onboarding` | pasa por el guard → `/onboarding` | sí |

Notas:

- 2 recorre la app con tres respuestas de login distintas; 3, 5 y 6 dan a la app la misma cara que `02a` (sesión de un `member` sin marca): lo que las distingue (cómo nace la cuenta, la clave temporal, el permiso de Wellhub) está en el API y lo fijan los tests A, no este recorrido.
- 7: la pantalla de «Activar invitación» muestra «no simulado» porque la API simulada no responde `/members/referrals/invitations/eligibility`. La ruta es la correcta; es una limitación de la simulación, no de la app.
- 13a: se escribió primero con la expectativa del destino pendiente y falló; el motivo está arriba (errores del guion, la web no guarda destino).

## No automatizables

| Puerta | Qué falta | Motivo |
|---|---|---|
| 12 Android reinicia la app | Que Android mate el proceso y la app recupere la pieza y el origen de Compartir (10 min) | Es un reinicio nativo (Capacitor + SO). En el navegador solo se recorre la recarga a mitad del cuestionario. Lo fijan `share-resume.test.ts` y `boot/__tests__/share-resume.test.ts` |
| 13 Notificación o link con la app cerrada | El toque de la notificación (`setPendingRoute`) y `appUrlOpen` con y sin sesión | Son eventos nativos (`push-notifications.ts`, `deep-links.ts`). Lo fijan D (15) y `deep-links.test.ts` |
| 11 App vieja (1.9.10 a 1.10.2) de las tiendas | Que la app vieja instalada hable con la API nueva | No hay app vieja en el navegador. Lo fija el test C (25) contra la API |
| 3b Alta mínima / lead de prueba, sin email | Primer ingreso solo por magic link | Es un estado de cuenta del API (test A); en la app es la puerta 4 |
| 4 Magic link «se puede usar más de una vez» y los otros destinos | `volver`, `reserve-prueba` | Es API (test A); la app solo recibe el destino |

## Qué NO prueba este recorrido

Los textos, la pantalla del cuestionario por dentro y el contenido de Mi Templo no se miran (solo la ruta, y para la 11 la ausencia de «Saltear» y «Cerrar sesión»). La API es simulada: lo que depende de una base real queda en los tests A y C. Sirve para ver, después del cambio, que cada puerta termina en la misma pantalla.

## Cómo repetirlo (228-18)

```bash
cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-hoy && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log
```

Dura unos 6 minutos (el harness lo manda solo a segundo plano a los 180 s: leer `corrida.log`). Termina con `OK-apagado`. Para un subconjunto: `--only=07,10-,13a` (prefijos de id, separados por coma). Para comparar contra esta foto, mirar `resultado.json` (campo `ruta` de cada variante).
