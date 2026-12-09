# Phase 223: La función de compartir y sus piezas por canal - Research

**Researched:** 2026-12-09
**Domain:** compartir una imagen armada en la app (canvas) por el menú del teléfono con Capacitor, más la plomería de servidor (código de invitación legible, registro, Aura una vez por pieza, pop-up al abrir, cuenta de Instagram por sede)
**Confidence:** MEDIUM. El código del repo está leído y verificado. Lo que depende de teléfonos reales (qué recibe Instagram, qué recibe WhatsApp en iPhone) no se pudo verificar aquí y va marcado.

<user_constraints>
## User Constraints (from CONTEXT.md)

> Copiado de `223-CONTEXT.md`. La sección "Cambios posteriores al discuss" (D-29 a D-36) manda sobre las decisiones anteriores cuando se contradicen.

### Locked Decisions

#### Fecha de estreno

- **D-01:** No hay fecha de estreno ni fecha de corte de datos. Franco: "lo vamos a ir haciendo y cuando esté listo estará listo". No armar cronogramas ni preguntar por fechas. Reemplaza al criterio 6 original del ROADMAP.
- **D-02:** Consecuencia de D-01 (Claude): los datos de una pieza se cuentan hasta el momento en que se arma; ningún diseño depende de una fecha fija.

#### El gesto

- **D-03:** Tocar "compartir" en cualquier pieza abre una pantalla propia: la pieza en grande y debajo tres botones, "Historia de Instagram", "WhatsApp" y "Más". Cada botón manda lo que le sirve a ese canal. No se abre directo la hoja del teléfono. *(reemplazada por D-29)*
- **D-04:** La app registra qué canal eligió el alumno (el botón que tocó). "Más" abre la hoja del teléfono con la imagen. *(reemplazada por D-29)*
- **D-05:** El botón directo a historias de Instagram necesita una pieza nativa nueva en la app. Pedir OK a Franco antes de instalar cualquier dependencia. *(reemplazada por D-29)*
- **D-06:** Nombre de la función para el alumno: "Compartir", a secas, en el botón y en el título de la pantalla. La narrativa de El Templo la lleva el nombre de cada pieza.

#### Dónde vive

- **D-07:** El botón está dentro de cada pieza. No se agrega un lugar nuevo al menú por esta fase.
- **D-08:** "Invitar a alguien" en Mis invitados pasa a abrir la misma pantalla de compartir, con una pieza de invitación simple (imagen con el código). Toda forma de invitar usa el mismo gesto. Los menores quedan como hoy (ver D-20).
- **D-09:** Una pieza puede presentarse a pantalla completa al abrir la app (el "splash" que pidió Franco), para incentivar el uso. Cada pieza salta una sola vez. Nunca más de una por apertura de la app: si coinciden dos, salta la de período más largo y la otra queda en su lugar fijo.
- **D-10:** Esta fase construye el mecanismo de D-09. Qué piezas saltan y en qué momento lo decide la fase de cada pieza. Franco quiere que el alumno se encuentre con el resumen semanal al menos una vez por semana (fase 227).

#### Qué lleva la pieza

- **D-11:** La pieza lleva solo el nombre de pila del alumno. *(ajustada por D-34: el nombre no va en la imagen)*
- **D-12:** La foto es opcional y la elige el alumno al compartir, de la cámara o de la galería, como en el Desafío de la Barra. Los datos van encima de la foto, al estilo de Strava. Sin foto, la pieza sale con el diseño de El Templo. No se usa la foto de perfil.
- **D-13:** La foto no se sube al servidor: queda en el teléfono. No hay moderación ni almacenamiento de fotos por esta función.
- **D-14:** Mostrar el código de invitación en la imagen es opcional y viene activado. En la pantalla de compartir hay un interruptor para sacarlo. Lectura de Claude: el interruptor saca el código de la imagen; el link de WhatsApp sigue siendo el de invitación.
- **D-15:** La imagen lleva una sola línea de llamada, con este texto de Franco: "Usá el código FRANCO-MICELI en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba". Sin dirección web y sin QR. El "3" sale de la configuración de Invitaciones (`accessesPerInvitation`), no va fijo.
- **D-16:** La cuenta de Instagram es la de la sede del alumno y se carga en el admin. Hoy existen @eltemplomdp y @eltemplobcn, que ya reciben mensajes para convertir. Nada de cuentas fijas en el código ni cantidad fija de sedes.

#### Por canal

- **D-17:** Historia de Instagram: recibe la imagen. Al abrir Instagram, la app muestra un solo aviso corto que sugiere etiquetar la cuenta de la sede ("Etiquetá a @eltemplomdp"). No se copia ningún link ni se habla del sticker de enlace. La app no puede poner la etiqueta sola. *(reemplazada por D-29; el aviso sobrevive por D-35)*
- **D-18:** WhatsApp: recibe un mensaje corto que el alumno puede editar, con el link de invitación. Propuesta de texto (Claude, sin corregir por Franco): "Mirá mi semana en El Templo. Te invito a probar 3 sesiones gratis: [link]". La vista previa del link muestra la pieza del alumno, con sus números y su nombre de pila, sin foto. *(ajustada por D-32)*
- **D-19:** No se agregan links de descarga de la app (App Store / Google Play) al mensaje ni a la imagen: el link de invitación es el único. Los botones de descarga van en la página de llegada (fase 224). Franco lo preguntó ("¿se puede o es demasiado?") y esta es la respuesta de Claude, sin confirmar por él.

#### Privacidad

- **D-20:** Los menores de 18 no tienen piezas para compartir: no ven el botón en el resumen ni en los logros, y no les salta ninguna pieza al abrir la app. Siguen invitando con el link de texto de hoy. Se usa `isMinor` de `el-templo-api/src/modules/scheduling/community-visibility.ts`; sin fecha de nacimiento cuenta como adulto, igual que en la comunidad.
- **D-21:** Los adultos ocultos de la comunidad comparten como cualquiera. Publicar en su propia red es decisión suya cada vez; el consentimiento de la 219.1 cubre lo que se ve dentro de la app. (Parte de la opción elegida por Franco en "Menores".)

#### Aura por compartir

- **D-22:** Esta fase construye el mecanismo: una pieza puede sumar Aura al compartirla, una sola vez por pieza, con un monto propio de cada tipo de pieza. No hay un monto único para todas.
- **D-23:** Montos fijados por Franco: +2 por compartir la semana y +2 por compartir el mes. Cuánto suman el resumen del año y los logros, y si la invitación simple suma algo, se decide en el discuss de cada una (fases 225 y 226). Franco corrigió la lectura inicial de Claude, que aplicaba +2 a todas las piezas. Referencia de escala (`el-templo-api/src/modules/aura/amounts.ts`): una sesión da 5, un regalo recibido da 2.
- **D-24:** El Aura por compartir se muestra con un ícono tipo "pickup" de videojuego. Referencia: sketches 045 y 046 (aura-pickup) y fase 220.1.
- **D-25:** El Aura se acredita cuando el alumno toca el botón de un canal, porque Instagram y WhatsApp no avisan si se publicó. Se acepta que alguien toque y cancele. *(ajustada por D-31)*

#### Código de invitación

- **D-26:** El código pasa a ser NOMBRE-APELLIDO, con -2, -3 si se repite (ej. FRANCO-MICELI, FRANCO-MICELI-2). Reemplaza al formato actual `PREFIJO-XXXX` para todos los alumnos, incluidos los que ya tienen código.
- **D-27:** Las invitaciones ya activadas no se tocan: se atan al alumno por `invitations.inviter_id`, no por el texto del código (verificado en `el-templo-api/src/db/schema/invitations.ts:43`).
- **D-28:** El código viejo se guarda por detrás para que un link ya enviado y todavía sin abrir siga entrando. Franco preguntó si se podía reemplazar sin más; esto es lo único que se conserva y no lo ve nadie.

### Claude's Discretion

- Nombres compuestos: primer nombre y primer apellido, sin tildes ni ñ (MUÑOZ → MUNOZ), sin espacios. Ajustar el largo máximo que acepta el servidor (hoy 24 caracteres, `el-templo-app/src/utils/invitation-code.ts`).
- Los menores conservan el código actual, para que su nombre completo no viaje en un link público. Franco fue avisado y no objetó.
- Cómo se genera la imagen de la vista previa en el servidor, dado que la foto no sale del teléfono.
- Forma del link por pieza para que el registro sepa qué pieza era.
- Qué eventos exactos se registran (abrió, compartió, canal, pieza) y dónde.
- Orden de prioridad entre el splash de una pieza y los otros avisos a pantalla completa que ya existen (consentimiento de comunidad, celebraciones).
- Qué hace la pantalla en el navegador (`app.eltemplo.org`), donde no hay app nativa.

### Deferred Ideas (OUT OF SCOPE)

**Para la fase 224 (la llegada del invitado)**

- El invitado tiene que poder escribir el código a mano en la app (la línea de D-15 lo promete). Hoy el código entra solo por el link.
- Qué responde el staff a quien escribe a la cuenta de Instagram con un código y cómo carga esa invitación con el código.
- Botones de descarga de la app en la página de llegada, según el teléfono, sin perder el código.
- Un código NOMBRE-APELLIDO se puede adivinar: alguien puede usar el de un alumno que no conoce y gastarle el cupo del mes. Se resuelve junto con la decisión del cupo.

**Para la fase 227 (Mi semana y Mi mes)**

- Tarjeta arriba de todo en Ágora, con la opción semanal y la mensual.
- En qué momento se ofrece el splash, para que cada alumno lo vea al menos una vez por semana.
- Idea de Franco ("tal vez"): que el resumen compartido sea visible para otros alumnos dentro de Ágora. Cruza con el consentimiento de la comunidad.

**Reviewed Todos (not folded):** "Rollout de datos v5.1 — poblar milestone_exercise_id": coincidió por palabras sueltas, no tiene relación con la fase.

### Cambios posteriores al discuss (2026-12-09, tras los sketches 055 y 056) — mandan sobre lo anterior

- **D-29 (reemplaza D-03, D-04, D-05 y D-17):** no hay botones por canal ni entrada directa a Instagram. Al tocar "Compartir" se abre el menú clásico de compartir de Android o iOS con la imagen armada, y el alumno elige ahí Instagram, WhatsApp o lo que quiera. Franco: "me parece peligroso poner lo de entrada directa sin saber bien qué vamos a necesitar". No se registra la app en Meta ni se suma ninguna pieza nativa. Es el camino que ya usa el Desafío de la Barra (`@capacitor/share`).
- **D-30 (consecuencia de D-29, Claude):** la app no sabe qué app eligió el alumno. Se registra que abrió el menú de compartir y qué pieza era, no el canal. El criterio 4 del ROADMAP queda sin "por qué canal".
- **D-31 (ajusta D-25):** el Aura se acredita al tocar "Compartir", una vez por pieza.
- **D-32 (ajusta D-18, Claude, sin confirmar por Franco):** por el menú del teléfono todas las apps reciben lo mismo: la imagen y un texto con el link de invitación. La vista previa del link en WhatsApp deja de ser el camino principal de la pieza; decidir al planificar si se construye igual para cuando el link viaja solo.
- **D-33:** la foto o el video se eligen dentro de la app de El Templo, antes de abrir el menú de compartir. Confirmado por Franco. La pantalla arranca con la pieza sin foto y un botón visible para sumarla (recomendación de Claude, sin confirmar).
- **D-34 (sketch 055, dirección B, ronda 3):** la pieza va sobre la foto, sin panel. "Mi semana de entrenamiento" lleva: título, sesiones como protagonista, "RUTAS QUE ENTRENÉ" con la lista, el mapa de músculos contra el margen derecho con lo más entrenado resaltado, y la línea de invitación. Sin nombre, sin período, sin minutos, sin "lo que más hice". Sin foto, el fondo es el templo de Sunión en terracota. Esto ajusta D-11: el nombre de pila no va en la imagen.
- **D-35 (sketch 056, variante A):** pantalla de compartir oscura a pantalla completa, con la pieza grande. Por D-29, los tres círculos de canal del boceto pasan a ser un solo botón "Compartir". El aviso de etiquetar a la cuenta de la sede se muestra antes de abrir el menú.
- **Video:** Franco lo quiere. Por el menú del teléfono se comparte un archivo, así que la app tendría que entregar el video ya con los datos encima. Investigar al planificar si es viable; si no, el video queda fuera de esta fase.
- **Datos de la pieza semanal (fase 227):** en producción casi nadie marca ejercicios (4 de 7.134 sesiones en 4 semanas). Rutas y mapa de músculos salen de lo que se dio en las sesiones a las que fue el alumno. Falta la confirmación de Franco. Ver `.planning/compartir-logros/RESEARCH-que-datos-lleva-la-pieza.md`.
- **D-36 (Franco, 2026-12-09, ajusta D-34):** el rótulo "RUTAS QUE ENTRENÉ" pasa a ser "CON MAYOR INTENSIDAD". Lista las 3 o 4 rutas más trabajadas en la semana o el mes del alumno, nunca más de 4. El mapa de músculos resalta lo que trabajan esas rutas listadas, no otra cosa. La fuente es lo que se dio en las sesiones a las que fue (confirmado: "todo el resto ok"). El cálculo es de la fase 227; en la 223 la pieza solo tiene que poder recibir hasta 4 rutas y sus zonas.
- **Confirmado por Franco ("todo el resto ok"):** la pantalla arranca sin foto con el botón para sumarla (D-33), los textos propuestos del sketch 056 y D-32.
</user_constraints>

<phase_requirements>
## Phase Requirements

No hay IDs de requisitos (el milestone vive fuera de v6.1). El planner mapea contra los criterios de éxito del ROADMAP. Dos criterios quedan desactualizados por decisiones posteriores y hay que reescribirlos en el ROADMAP.

| Criterio ROADMAP | Estado tras D-29..D-36 | Qué lo hace posible |
|---|---|---|
| SC-1 Un único generador de imagen sirve para el resumen, los logros y la vista previa del link | Vale para resumen, logros y semana/mes. "Vista previa del link" sale de la fase (ver §D-32) | Módulo `share` con compositor por capas (Patrón 2) y contrato `PieceSpec` (Patrón 3) |
| SC-2 En la historia, la imagen lleva el código legible | Vale | Línea de invitación del compositor + código NOMBRE-APELLIDO (Patrón 5) |
| SC-3 Al pegar el link en WhatsApp aparece la imagen como vista previa | **Desactualizado.** Por D-29/D-32 el camino principal es imagen + texto por el menú. Recomendación: mover a la 224 | §Open Questions 6 |
| SC-4 Queda registrado que abrió la pieza, que la compartió y por qué canal | Sin "canal" (D-30). Con "canal" solo como dato opcional que el plugin devuelve a veces | Tabla `share_pieces` + `POST /api/members/share/events` (Patrón 6) |
| SC-5 Un menor o un oculto no publica nombre ni foto sin lo que decida el discuss | Menores: sin piezas. Ocultos: comparten (D-21). Sin nombre en la imagen (D-34). Foto nunca sale del teléfono (D-13) | `eligible` calculado en servidor (Patrón 8) |
</phase_requirements>

## Summary

La fase se apoya casi toda en piezas que ya existen (compositor canvas del Desafío de la Barra, `@capacitor/share`, `referral_code`, `AuraService.awardInTransaction`, la cola de pop-ups de `PromptService`, el contrato de atribución `utm_*`). Lo nuevo de verdad es: (a) una forma de entregarle una imagen al menú del teléfono, (b) un compositor por capas para la dirección B, (c) una tabla de registro, (d) el renombre del código y su alias.

**Hallazgo que cambia el alcance (el más importante).** Compartir una imagen por el menú del teléfono con `@capacitor/share` 8.0.1 exige un archivo `file://`. En Android el plugin rechaza todo lo que no sea `http*` o `file:` con "Unsupported url" (`SharePlugin.java:90-91`), así que el Desafío de la Barra, que pasa un data URL en `url` (`Resultado.vue:219-224`), hoy cae siempre al "fallback de descarga" en Android. En iOS un data URL llega como un `NSURL` de esquema `data:`, no como imagen. No hay plugin de archivos instalado (`@capacitor/filesystem` no está en `el-templo-app/package.json`) y el Web Share API no existe en el WebView de Android. **Sin una dependencia nueva no hay forma verificada de entregar la imagen en Android.** La dependencia candidata es `@capacitor/filesystem` 8.1.6 (oficial de Ionic, compatible con Capacitor 8). Es decisión de Franco y además exige un build de tiendas.

El **video** queda fuera de la fase (ver §Q2): necesita el mismo plugin de archivos, más codificar video en tiempo real dentro del WebView con códecs que cambian entre iOS y Android.

Otros hallazgos con peso: `users.referral_code` es `VARCHAR(16)` y NOMBRE-APELLIDO no entra (hay que ensancharla a 24); el Aura de compartir se puede farmear si el servidor acepta cualquier referencia de pieza (cada pieza debe validarse en servidor); un código NOMBRE-APELLIDO puede ser "secuestrado" por un partner cuyo código sea el mismo nombre sin guion por el orden de resolución actual; y el plugin SÍ devuelve a veces qué app recibió el contenido (`activityType`), lo que matiza D-30.

**Primary recommendation:** construir un módulo `src/modules/share/` en la app (pantalla, compositor por capas, util de envío con detección de plugin) y un módulo `share` en la API (contexto, eventos, Aura una vez por pieza, Instagram por sede); pedir a Franco el OK de `@capacitor/filesystem@8.1.6` antes de planificar las tareas de envío de imagen; dejar video y vista previa del link fuera.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Armar la imagen de la pieza (capas, texto, silueta) | Browser / Client (canvas) | — | La foto no sale del teléfono (D-13); el canvas ya es el camino del Desafío de la Barra |
| Foto de cámara o galería | Browser / Client (Capacitor Camera) | — | D-13: queda local |
| Entregar la imagen al menú del teléfono | Browser / Client (Capacitor Share + Filesystem) | — | Es nativo del teléfono |
| Elegibilidad (menor de 18) | API / Backend | Client (esconde el botón) | `isMinor` ya vive en el servidor con la fecha local de la sede; el cliente no decide |
| Aura una vez por pieza | API / Backend | — | Libro de Aura y su UNIQUE; el cliente solo muestra lo que el servidor devuelve |
| Validar que una pieza es legítima (anti-farmeo) | API / Backend | — | Cada tipo de pieza registra su validación; 223 deja el registro y la pieza `invite` |
| Registro abrió/compartió | API / Backend (tabla `share_pieces`) | — | Medición para el informe posterior al estreno |
| Cuenta de Instagram por sede | Database (`branches`) + API | Admin (formulario) | Config de sede; el cliente solo la lee del contexto |
| Código NOMBRE-APELLIDO y alias | API / Backend + Database | — | Unicidad por tenant en la base |
| Qué pop-up salta al abrir | API / Backend (`PromptService`) | Client (`MainLayout`) | La cola ya se arbitra en servidor (fase 193); una sola decisión por apertura |
| Link por pieza (`utm_*`) | API / Backend | — | El link lo arma el servidor (T-194-66); la captura first-touch ya existe en el cliente |
| Vista previa del link (og:*) | — (fuera de la fase) | CDN/Static + API | Requiere HTML con metatags por link que hoy no existe; es de la 224 |

## Standard Stack

### Core (ya instalado, sin cambios)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@capacitor/share` | 8.0.1 (`el-templo-app/package.json:32`) | Menú del teléfono | Ya es el camino del Desafío de la Barra y de Mis invitados. Soporta `files` (file://) en iOS y Android [VERIFIED: `node_modules/@capacitor/share/dist/esm/definitions.d.ts`] |
| `@capacitor/camera` | 8.2.0 | Foto de cámara o galería | Lo usan `useProfilePhoto.ts` y `Timer.vue`; `getPhoto` figura como deprecated pero es lo validado en teléfonos reales del repo [VERIFIED: definitions.d.ts] |
| Canvas 2D + `Path2D` + `document.fonts` | del WebView | Compositor | Ya lo hace `useImageComposer.ts` |
| `sharp` | 0.35.5 (API) | — | No se usa en esta fase (solo haría falta para la vista previa del link, que queda fuera) |
| Fontsource Montserrat 300/600/700/800, Geologica 400/500/600, Cormorant, Cinzel | en `app.scss:9-24` | Tipografías de la pieza | Ya empaquetadas. **No hay Montserrat 900** (el sketch usa 900 en el número grande): usar 800 |

### Pendiente de decisión de Franco (no instalar sin su OK)

| Library | Version | Purpose | Cuándo |
|---------|---------|---------|--------|
| `@capacitor/filesystem` | **8.1.6** (publicada 2026-11-27; `peerDependencies: @capacitor/core >=8.0.0`; la `latest` 9.0.0 pide core >=9 y NO sirve) [VERIFIED: npm registry] | Escribir el JPEG en `Directory.Cache` y obtener el `file://` que `Share.share({ files })` necesita | Imprescindible para compartir imagen en Android. Sin ella: solo texto con link |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@capacitor/filesystem` | Plugin nativo propio dentro del repo (Swift + Java) | No es una dependencia npm, pero es código nativo a mantener y también exige build de tiendas. D-29 pidió "ninguna pieza nativa". Peor opción |
| `@capacitor/filesystem` | Web Share API (`navigator.share({ files })`) dentro del WebView | En el WebView de Android no existe (discusión de mantenedores de Capacitor, 2020; reporte de 2025). En iOS depende de la versión. No es confiable [CITED: github.com/ionic-team/capacitor/discussions/3213] |
| `@capacitor/filesystem` | Subir la imagen al servidor y compartir una URL | Rompe D-13 cuando hay foto, y en Android una URL http se comparte como texto, no como imagen |
| Sin dependencia | Compartir solo texto + link (sin imagen) | Funciona hoy; no cumple el objetivo (la imagen es la pieza) |

**Installation (SOLO si Franco aprueba; el planner lo gatea con un `checkpoint:human-verify`):**
```bash
# el-templo-app y el-templo-app/src-capacitor/package.json (los plugins están en los dos, con versión exacta)
pnpm add @capacitor/filesystem@8.1.6
npx cap sync
# se actualizan archivos generados y versionados: android/capacitor.settings.gradle,
# android/app/capacitor.build.gradle, ios/App/Podfile
```

**Version verification:** `npm view @capacitor/filesystem@8.1.6 peerDependencies` devolvió `{ '@capacitor/core': '>=8.0.0' }`; `dist-tags.latest-8 = 8.1.6`; sin `scripts.postinstall`; repo `ionic-team/capacitor-filesystem`; 2.656.197 descargas en la última semana (api.npmjs.org, 2026-12-02 a 2026-12-08). El core instalado en el lock es 8.3.4 (`capacitor.settings.gradle`).

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `@capacitor/filesystem` | npm | 6 años (creado 2020-12) | 2,6M/semana | github.com/ionic-team/capacitor-filesystem | **no corrido** (se pidió no instalar nada, y slopcheck es un `pip install`) | `[ASSUMED]` por protocolo, aunque es el plugin oficial de la misma organización que los otros 8 plugins `@capacitor/*` ya instalados y está documentado en capacitorjs.com. La decisión de instalar ya es de Franco; el planner igual lo gatea con `checkpoint:human-verify` |

**Packages removed due to slopcheck [SLOP] verdict:** ninguno (no se corrió).
**Packages flagged as suspicious [SUS]:** ninguno.
No se recomienda ningún otro paquete nuevo en la API ni en el admin.

## Architecture Patterns

### System Architecture Diagram

```
 Alumno adulto
   |
   |-- (A) Mis invitados > "Invitar a alguien"  --+
   |-- (B) Splash al abrir la app (pieza 227)  ---+--> useSharePieceStore.open(PieceSpec)
   |-- (C) Botón "Compartir" dentro de una pieza -+            |
   |                                                           v
   |                                              /compartir  (pantalla oscura, variante A)
   |                                                |  pieza en grande (canvas 1080x1920 -> <img>)
   |       GET /api/members/share/context          |  [+ Foto] ---> Camera.getPhoto (cámara|galería)
   |   <-- eligible, code, shareUrl base,  --------+       (la foto vive en memoria del teléfono)
   |       instagramHandle, accesses, auraOffer    |  [interruptor Mi código]
   |                                                |  aviso "Etiquetá a @cuenta" (antes del menú)
   |                                                v
   |                              toca "Compartir" -------------> POST /api/members/share/events {shared}
   |                                                |                     |  tx: share_pieces upsert
   |                                                |                     |  + Aura una vez (ledger UNIQUE)
   |                                                |  <---- auraAwarded, shareUrl con utm_*  -----+
   |                                                v
   |                       composePiece(spec, foto?) -> Blob JPEG
   |                                                |
   |                  nativo + Filesystem: writeFile(Cache) -> file://   |  nativo sin plugin: solo texto
   |                  Share.share({ text(con link), files:[file://] })   |  web: navigator.share({files}) o descarga
   |                                                v
   |                          Menú de Android/iOS --> Instagram / WhatsApp / otra app
   |                                                |  resultado: activityType (a veces) -> POST events {share_result}
   v
 Quien recibe: imagen + texto con /invitacion/CODIGO?utm_source=app&utm_medium=compartir&utm_campaign=<tipo>&utm_content=<pieza>
                       (lo que pasa después es de la fase 224)
```

### Recommended Project Structure

```
el-templo-app/src/
├── modules/share/
│   ├── types.ts                  # PieceSpec, PieceKind, PieceKey (contrato, Patrón 3)
│   ├── share-copy.ts             # textos fijos: línea de invitación (4 variantes), título, aviso de etiqueta
│   ├── piece-layout.ts           # PURO: medidas 1080x1920, corte de líneas, qué se dibuja (testeable en node)
│   ├── compose-piece.ts          # canvas: usa piece-layout + canvas-compose; devuelve Blob JPEG
│   ├── send-image.ts             # envío: nativo+Filesystem | nativo sin plugin | web (Patrón 1)
│   ├── build-invite-piece.ts     # arma el PieceSpec de la invitación simple desde el contexto
│   ├── useSharePieceStore.ts     # Pinia setup: pieza abierta, foto, interruptor del código
│   ├── useSharePhoto.ts          # cámara/galería/<input file>; la foto NUNCA se sube ni se loguea
│   └── pages/SharePage.vue       # /compartir
├── utils/canvas-compose.ts       # loadImage, drawCover, esperar fuentes, toBlob: extraído de useImageComposer (DRY)
└── utils/share-canceled.ts       # isShareCanceled: hoy copiada en MisInvitadosPage.vue:329
el-templo-api/src/modules/share/
├── piece-kinds.ts                # registro: kind -> { auraAmount, validateRef(), refToUtmContent() } (223 registra solo 'invite')
├── service.ts                    # contexto, evento, Aura una vez (transacción)
├── routes.ts                     # /api/members/share/*  y  /api/admin/share/*
├── schemas.ts                    # JSON-schema de Fastify
└── splash-providers.ts           # registro de proveedores del splash (vacío en 223)
el-templo-api/src/db/schema/share-pieces.ts
el-templo-api/src/db/migrations/0382_*.sql, 0383_*.sql   # ver numeración en Patrón 5 y Pitfall 10
```

### Pattern 1: Entregar la imagen y el texto al menú del teléfono (Q1)

**Cómo comparte hoy cada pantalla (verificado):**
- Desafío de la Barra (`Resultado.vue:207-233`): compone el canvas, convierte a data URL (`blobToDataUrl`, líneas 187-194) y llama `Share.share({ title, dialogTitle, url: dataUrl })`. Si falla, descarga con `<a download>` (`downloadBlob`, 196-205) y avisa "Descargamos la foto".
- Mis invitados (`MisInvitadosPage.vue:334-375`): `Share.share({ title, text, url })` donde `text` ya contiene el link (`shareMessage`, `invitation-view.ts:152`) y `url` es el mismo link.

**Lo que hace el plugin 8.0.1 (leído del código fuente instalado):**

| Caso | Android (`SharePlugin.java`) | iOS (`SharePlugin.swift`) |
|---|---|---|
| `url` = data URL | `isFileUrl` y `isHttpUrl` dan false → `reject("Unsupported url")` (líneas 90-91). **El Desafío de la Barra cae siempre al fallback de descarga en Android** | `URL(string:)` lo acepta y lo agrega como ítem: es un NSURL `data:`, no una imagen (líneas 26-28). Qué hace cada app con eso no está validado [ASSUMED] |
| `text` + `url` http | Concatena `text + " " + url` (línea 99). Con el patrón actual de Mis invitados (el link ya está dentro de `text`) **el link sale dos veces en Android** | Dos ítems: texto y URL |
| `files: ['file://…']` | `FileProvider` con autoridad `${applicationId}.fileprovider` (líneas 150-160); `file_paths.xml` ya declara `<cache-path>` (`src-capacitor/android/app/src/main/res/xml/file_paths.xml`), así que `Directory.Cache` sirve. `text` va como `EXTRA_TEXT` junto con `EXTRA_STREAM` | Ítems `[text, fileURL]` (líneas 22-37) |
| Resultado | Resuelve `activityType` = paquete elegido (línea 63, vía `EXTRA_CHOSEN_COMPONENT`); `reject("Share canceled")` si cancela | `activityType.rawValue` solo si completó; `reject("Share canceled")` si no (líneas 52-63) |
| Web | `navigator.share({title,text,url})`; **no pasa archivos** (`dist/esm/web.js`) | — |

**Receta recomendada (`send-image.ts`):**
1. Nativo y `Capacitor.isPluginAvailable('Filesystem')`: `Filesystem.writeFile({ path: 'share/pieza.jpg', data: <base64 sin prefijo>, directory: Directory.Cache, recursive: true })` (sin `encoding`: el plugin decodifica base64) y `Share.share({ text, files: [uri], dialogTitle })`. **No pasar `url`** (evita el link duplicado en Android). El nombre fijo pisa el archivo anterior, no se acumula.
2. Nativo sin el plugin (builds viejas, o si Franco no aprueba la dependencia): `Share.share({ text })` con el link dentro de `text` y nada más. La pantalla tiene que decirlo (no prometer imagen).
3. Web (`app.eltemplo.org`): `navigator.canShare?.({ files: [file] })` → `navigator.share({ files, text })`; si no, descarga del JPEG. `Share.canShare()` de Capacitor en web solo mira si existe `navigator.share`, no si acepta archivos.
4. Cancelación: mismo criterio de hoy (mensaje con "cancel"/"abort"), extraído a `utils/share-canceled.ts`.

**Qué recibe cada app (sin validar en teléfono real, hay que probarlo):**
- Instagram: toma la imagen e ignora `EXTRA_TEXT`/ítem de texto. La etiqueta de la sede la pone el alumno (D-35) [ASSUMED].
- WhatsApp Android: imagen con el texto como pie [ASSUMED].
- WhatsApp iPhone: es habitual que con imagen + texto en la misma hoja WhatsApp solo tome uno de los dos; **D-32 ("todas las apps reciben imagen y texto con link") puede no cumplirse** [ASSUMED]. Mitigación ya prevista por el diseño: la imagen lleva la línea con el código, y el código resuelve (alias incluido). No agregar un segundo camino ("copiar link") salvo que la prueba lo muestre necesario: Franco pidió un solo camino por canal.

**Tras compartir:** `Share.share` resuelve con `activityType` (a veces vacío) o rechaza si cancela. Es información opcional y gratis para registrar a qué app se mandó (matiza D-30; ver Patrón 6).

### Pattern 2: Compositor por capas para la dirección B (Q3)

`useImageComposer.ts` hoy es un único `composeWithFrame` pegado al Desafío (título "DESAFÍO AURA", tres logos). No se generaliza editándolo: se **extraen** sus helpers a `utils/canvas-compose.ts` (`loadImage`, cover centrado, espera de fuentes con `document.fonts.load`, gradientes, `toBlob`) y el Barra pasa a importarlos sin cambiar su resultado; el compositor nuevo vive en `modules/share/`. Constantes heredadas: lienzo 1080x1920, JPEG 0.85, franja segura inferior 240 px.

**Capas (orden de dibujo):**
1. Fondo: foto del alumno en cover; o, sin foto, `/agora-olimpo.webp` (es byte a byte el `sounion.webp` del sketch, mismo md5) con `sepia(.55) saturate(.7) contrast(1.05)` (en canvas: `ctx.filter` o un fill terracota encima) [VERIFIED: md5sum].
2. Velo: degradé vertical (con foto) o 165° terracota→oscuro (sin foto), valores del sketch (`.vB .veil`, `.vB.cmp .veil`, `.vB.nofoto .veil`).
3. Logo "lockup" arriba (`/desafio-aura/el-templo.png`, hoy lo usa el Barra) a 112x3 = 336 px de ancho, a 210 px del borde superior.
4. Bloque de datos a la izquierda (límite derecho a 312 px del borde, para dejar sitio a la silueta): título en versalitas, número protagonista, rótulo "CON MAYOR INTENSIDAD" y hasta 4 rutas.
5. Silueta de músculos contra el margen derecho (la del `b4`: 112 px de alto en el sketch = 336 px; `right` 60 px; `bottom` 456 px). Paleta "fantasma": base `rgba(255,255,255,.10)`, línea `rgba(255,255,255,.55)`, músculo `rgba(255,255,255,.14)`, encendido `#e9a27c`.
6. Línea de invitación (borde superior de 1 px al 38 % de blanco, a 270 px del borde inferior, texto 33 px).

**Conversión del sketch:** el sketch 055 dibuja a 360x640, el lienzo es 1080x1920, o sea **factor 3** en todo (posiciones, tamaños, grosores). Las tipografías del sketch (Montserrat 800/900, Geologica 400/500) salen todas de lo empaquetado salvo el 900. Cuidar la zona que tapa Instagram: unos 252 px arriba y abajo (84 px del sketch x3); el código actual reserva 240 abajo.

**Silueta en canvas.** `BodyFigure.vue` es un componente DOM (SVG). Para el canvas: `loadAnatomy()` + `figureFor(anatomy, gender)` (`components/anatomy/anatomia.ts:82,107`) entregan `outline` y grupos `{ slug, p: [[d, …]] }`; cada `d` se dibuja con `new Path2D(d)`. Falta la caja contenedora (`BodyFigure` la obtiene con `getBBox` sobre el SVG ya montado): crear un `<svg>` fuera de pantalla, medir con `getBBox()`, descartar, y escalar. Es lo mismo que hace `fitFigs()` del sketch. El género sale de `userStore.profile.gender`.

**Qué es testeable.** El vitest de la app corre en `environment: 'node'` (`vitest.config.ts`) y **CI no corre tests de la app** (solo lint y build, `.github/workflows/ci.yml` job `app-check`). Por eso `piece-layout.ts` debe ser puro (corte de líneas con una función de medida inyectada, qué rutas entran, cuándo se achica el número) y se prueba con `pnpm test` local; el dibujo en sí se valida en teléfono. Toda regla de negocio (elegibilidad, Aura, validación de piezas) va en la API, donde CI sí la prueba.

**Pieza de demostración.** Como en la 223 ninguna pieza productiva usa rutas ni silueta, conviene una ruta `/compartir?demo=semana` solo cuando `import.meta.env.DEV`, para validar la capa completa en teléfono antes de la 227 [criterio de Claude].

### Pattern 3: Contrato de datos de una pieza (Q3)

```typescript
// el-templo-app/src/modules/share/types.ts
export type PieceKind = 'invite' | 'week' | 'month' | 'year' | 'achievement'

/** Identidad de la pieza = clave de idempotencia y de registro. `ref` es un entero. */
export interface PieceKey {
  kind: PieceKind
  /** invite: 0. week: YYYYMMDD del lunes. month: YYYYMM. year: el año. achievement: id del logro. */
  ref: number
}

export interface PieceRoute {
  label: string                 // "Muscle up"
  zones: string[]               // slugs de anatomia.json (el mismo vocabulario del prop `lit` de BodyFigure)
}

export interface PieceSpec {
  key: PieceKey
  kicker: string                // "MI SEMANA DE ENTRENAMIENTO"
  hero: { value: number | string; unit: string }   // 4 / "sesiones"  |  3 / "sesiones gratis de prueba"
  /** Hasta 4 (D-36). El compositor recorta a 4 y no ordena: ya llegan ordenadas por intensidad. */
  routes?: PieceRoute[]
  /** Si falta, se deriva de la unión de `routes[].zones`. Solo estas zonas se resaltan (D-36). */
  litZones?: string[]
  /** La línea de invitación (D-15). */
  invite: {
    code: string | null         // null = sin código (interruptor apagado o sin código)
    handle: string | null       // "eltemplomdp" sin @; null = sede sin cuenta cargada
    accesses: number | null     // accessesPerInvitation; null = no se nombra la cantidad
    compact: boolean            // la invitación simple lleva el número grande, la línea va corta
  }
  /** Aura que el servidor ofrece por compartir esta pieza; null = nada (ya cobrada, módulo apagado, sin monto). */
  auraOffer: number | null
}
```

Sin nombre del alumno ni período (D-34). **El cálculo de los datos es de la 227**: la 223 solo define el contrato y lo recibe armado.

**Líneas de invitación (cuatro combinaciones, `share-copy.ts`):**
- Con código y con cuenta: `Usá el código {CODIGO} en la app o envialo a @{cuenta}` + (si no es compacta) ` para tener {N} sesiones gratis de prueba` (D-15).
- Con código y sin cuenta: `Usá el código {CODIGO} en la app` + ` para tener {N} sesiones gratis de prueba`.
- Sin código y con cuenta: `Escribile a @{cuenta}` + ` para tener {N} sesiones gratis de prueba` (texto propuesto por Claude en el sketch 055, sin confirmar por Franco).
- Sin código y sin cuenta: no se dibuja la línea de llamada; queda solo el número grande.
Si `accesses` es null (la config del país no lo trae) no se escribe el "3": nada va fijo (D-15).

**Piezas concretas de la 223:** solo `invite` (invitación simple de Mis invitados, D-08), con `kicker: 'TE INVITO A EL TEMPLO'`, `hero = { value: accesses, unit: 'sesiones gratis de prueba' }`, `compact: true`, sin rutas. El sketch 055 dibuja el nombre de pila en esa variante, pero D-34 lo quita de la imagen: seguir D-34. `week`, `month`, `year` y `achievement` quedan declaradas en el tipo y en el registro de servidor sin implementación (las llenan 225, 226 y 227).

### Pattern 4: Pantalla `/compartir` y traspaso de la pieza

Ruta nueva a pantalla completa y fuera del layout de tabs (como la del Desafío, `position: fixed; inset: 0; z-index` alto). La pieza se pasa por un store Pinia (`useSharePieceStore.open(spec)` y `router.push('/compartir')`), no por parámetros de ruta; si el store está vacío (recarga de página) la pantalla redirige a `/mi-templo`. Variante A del sketch 056: oscura, pieza grande, un único botón "Compartir", botón "+ Foto" visible desde el inicio (D-33), interruptor "Mi código" (D-14), ficha de Aura (pickup) cuando `auraOffer` no es null. Para el pickup, la referencia ya implementada es la ficha de `EncuentroCta.vue` (`enc-cta__tokpos`, `+N ✦`); el número viene del servidor, no se escribe a mano (regla de la 220.1; ver `constants/aura-amounts.ts`).

Foto (`useSharePhoto.ts`): mismo patrón que `useProfilePhoto.ts:120-190` (`Camera.getPhoto` con `CameraSource.Camera`/`Photos`, `resultType: Base64`, `correctOrientation: true`, `saveToGallery: false`, permiso de cámara explícito) y `<input type="file" accept="image/*">` en navegador. Pedir `width: 1440` (el perfil usa 1080, pero acá se estira a 1920 de alto). **La foto no entra en ningún `api.*`, ni en `createLogger().error` (que va a Sentry), ni se persiste.** El WebView de Android puede morir durante la captura; el Barra lo maneja con `markPhotoCaptureStart` (`useBarChallengeStore.ts:444`). Acá alcanza con que la pantalla tolere volver sin foto.

### Pattern 5: Código NOMBRE-APELLIDO, alias y numeración (Q4)

**Dónde se genera y resuelve hoy (verificado):**
- Genera: `ReferralService.generateReferralCode` (`referrals/service.ts:139-183`): perezoso, `PREFIJO-XXXX` (`derivePrefix`, línea 946), 10 reintentos ante el UNIQUE. Se llama de forma eager en el autorregistro (`auth/routes.ts:618-628`) y en el alta de admin (`members/service.ts:1247-1257`), y perezosa en `getReferralOverview` (`service.ts:461`), que sirve Mis invitados. Hay un script a demanda `src/scripts/backfill-referral-codes.ts`.
- Resuelve: `ReferralService.resolveReferralCode` (`service.ts:194-205`), con `tenantWhere` (el UNIQUE es `(tenant_id, referral_code)`, `uq_users_tenant_referral_code`, `schema/users.ts:329`). Lo llaman `resolveSignupCode` (rama socio, `referral-partners/code-resolver.ts:120-128`), `invitation-service.ts:127` (`previewActivation`), `:656` (`resolveInviterId`) y `auth/routes.ts:392`.
- La columna es **`varchar(16)`** (`schema/users.ts:271`; migración `0176_referrals_core.sql:36`), mientras el servidor y la app aceptan hasta 24 (`invitation-schemas.ts:16-21`, `invitation-code.ts:10`). NOMBRE-APELLIDO-N puede llegar a 24 y no entra en 16.

**Diseño recomendado (A, estado simple y sin marcador extra):**
1. Migración `0382`: `ALTER TABLE users MODIFY COLUMN referral_code VARCHAR(24) NULL`; `ADD COLUMN referral_code_legacy VARCHAR(16) NULL`; `ADD INDEX idx_users_referral_code_legacy (tenant_id, referral_code_legacy)` (no único: nació único como `referral_code`, no hace falta otro contrato en `verify-tenant-uniques`); y `UPDATE users SET referral_code_legacy = referral_code WHERE referral_code IS NOT NULL`. Sin procesar texto en SQL.
2. Regla de renombre en TypeScript (única implementación, en `referrals/`): un usuario "necesita renombre" si `referral_code_legacy IS NOT NULL AND referral_code = referral_code_legacy` y es elegible (adulto por `isMinor(dateOfBirth, todayInTz(tz de la sede))`, con nombre y apellido que dejen algo tras normalizar). `generateReferralCode` (que ya llaman Mis invitados, el registro y el nuevo contexto de compartir) hace el renombre con un UPDATE condicional `WHERE id = ? AND referral_code = referral_code_legacy` (no pisa una carrera). Alumnos nuevos reciben el código nuevo al crearse (`legacy` queda NULL). Menores y sin apellido conservan o reciben el formato viejo; un menor que cumple 18 se renombra la primera vez que se pide su código (ventaja sobre un UPDATE masivo, que lo dejaría atrás).
3. Resolución: `WHERE tenantWhere AND (referral_code = :c OR referral_code_legacy = :c) ORDER BY (referral_code = :c) DESC LIMIT 1`. Si un código nuevo coincidiera con el viejo de otro, gana el vigente. Al generar un código nuevo se comprueba contra las dos columnas.
4. Se conserva la invariante de que **todo código de socio lleva un guion** (los códigos de partner se normalizan a solo alfanumérico, `referral-partners/service.ts:1374-1379`), por eso los de un solo nombre sin apellido no se renombran: así los espacios de partner/promo/socio siguen siendo disjuntos (`createPartner`, líneas 120-160).

**Normalización (`slugName`):** `normalize('NFD')`, quitar marcas diacríticas, mayúsculas, solo `[A-Z0-9]`. Nombre = primera palabra del nombre de pila. Apellido = primera palabra del apellido, **uniendo las partículas** (DE, DEL, LA, LAS, LOS, DI, DA, DAS, DO, DOS, VAN, VON, SAN) con las palabras siguientes hasta una que no lo sea ("De Luca" → DELUCA, "De la Torre" → DELATORRE). Tope: nombre 10 y apellido 10 caracteres, más un sufijo de hasta `-99` = 24 máximo; pasados los 99 homónimos, caer al generador viejo. Duplicado: `-2`, `-3` (D-26). MUÑOZ → MUNOZ (la app solo admite `[A-Z0-9-]`, `signup-code.ts:12-18`).

**Compatibilidad verificada:** las builds viejas de la app validan el código con `^[A-Z0-9-]{1,24}$` (`invitation-code.ts:13`), y el código nuevo cumple. El link se arma en servidor (`buildInviteUrl`, `invitation-overview.ts:65-74`), así que cambia solo.

**Alternativa B (renombrar todos de golpe):** un UPDATE en SQL (con `REPLACE` de acentos, partículas y `ROW_NUMBER() OVER (PARTITION BY tenant_id, base)`) o el script a demanda reusando el TS. Cumple "para todos" al instante, pero duplica la regla en SQL y requiere correr en prod fuera del pipeline si es script. Decisión menor de Franco (Open Question 3).

**Antes de escribir la migración:** correr una consulta de solo lectura en producción (permitida sin preguntar, pero esta investigación no se conectó) que cuente cuántos alumnos activos tienen código, cuántos tienen `last_name` vacío, la distribución de homónimos y los largos resultantes.

### Pattern 6: Registro de eventos y Aura una vez por pieza (Q5, Q6)

**Cómo se acredita Aura hoy:** `AuraService.awardInTransaction(tx, ctx, { userId, sourceType, referenceType, referenceId, amount, description })` (`aura/service.ts:131-176`) inserta en `aura_transactions` y suma a `aura_balances`. La idempotencia sale del UNIQUE `unique_user_source_ref (user_id, source_type, reference_type, reference_id)` (`schema/aura-transactions.ts:46-51`) y se captura con `isDuplicateKeyError` (`shared/sql-errors.ts`), igual que El comienzo (`comienzo/service.ts:255-283`). Aura se apaga por gimnasio con `isModuleEnabled(ctx.tenantId, "templo-gamification", db)` (`comienzo/service.ts:134-136`).

**Diseño recomendado:**

Tabla nueva `share_pieces` (una fila por alumno y pieza, patrón de `community_list_opens`, migración `0354`):

| Columna | Tipo | Nota |
|---|---|---|
| `id` | int PK | |
| `tenant_id` | `tenantIdColumn()` | strict, módulo nuevo `share` |
| `user_id` | int FK `users` ON DELETE CASCADE | |
| `piece_kind` | varchar(20) | `invite`, `week`, `month`, `year`, `achievement` (varchar y no enum: otras fases suman tipos sin migrar) |
| `piece_ref` | int | clave de la pieza según el tipo (Patrón 3) |
| `first_presented_at` | timestamp NULL | cuando saltó el splash (D-09) |
| `first_opened_at`, `last_opened_at` | timestamp NULL | abrió la pantalla de compartir |
| `first_shared_at`, `last_shared_at` | timestamp NULL | tocó "Compartir" |
| `share_count` | int default 0 | |
| `last_target` | varchar(100) NULL | `activityType` si el plugin lo devolvió |
| UNIQUE | `(tenant_id, user_id, piece_kind, piece_ref)` | |

**Aura (clave de idempotencia):** crédito con `sourceType: "manual_adjustment"`, `referenceType: "share_piece"`, `referenceId: share_pieces.id`. Es el mismo atajo del Aura que da el gimnasio (`0381_aura_grants.sql`, `grant-service.ts:132-135`: "sin valores nuevos de enum"). Dos capas: (1) dentro de la transacción, `SELECT … FOR UPDATE` de la fila y se acredita solo si `first_shared_at IS NULL`; (2) el UNIQUE del libro sobre `(user, 'manual_adjustment', 'share_piece', id)` como red de seguridad. Monto por tipo en `aura/amounts.ts`: `SHARE_PIECE_AURA = { invite: null, week: 2, month: 2, year: null, achievement: null }` (D-23; los `null` los decide el discuss de 225/226). Etiqueta del movimiento: una rama nueva en `movement-labels.ts` (hoy `manual_adjustment` sin referencia conocida cae en "Ajuste de Aura") y `GRANT`-style `SHARE_REFERENCE` en un archivo de reglas propio.
- **Efecto en el Olimpo:** `manual_adjustment` queda fuera de "Aura de la semana" salvo pares explícitos (`olimpo-tables.ts:85-105`); una referencia desconocida cae en el grupo "otros" del desglose (`olimpo-breakdown.ts:153-160`). Con esta opción el Aura de compartir **no cuenta en el Olimpo** y no hay que tocar `olimpo-tables.test.ts`. Si Franco quisiera que cuente, se agrega un par al filtro (Open Question 2).
- **Alternativa B (enum nuevo `share`):** más limpia para analítica, pero obliga a `MODIFY` de dos columnas (`aura_transactions.source_type` y `aura_config.aura_config_source_type`, como hizo `0377_comienzo.sql`), a decidir adentro/afuera de `OLIMPO_WEEK_SOURCES` y a tocar `test/unit/olimpo-tables.test.ts` (lista `OUT_OF_WEEK`, línea ~20), `test/aura/olimpo-totals.test.ts:98`, `aura-movement-labels.test.ts` y los tests de enum de migraciones. No recomendada.

**Seguridad: cada tipo de pieza valida su `ref` en el servidor.** Si el endpoint aceptara cualquier `(kind, ref)`, un alumno podría llamarlo con refs inventadas y cobrar +2 por cada una. El registro `piece-kinds.ts` exige por tipo `validateRef(ctx, userId, ref)`: en la 223 solo `invite` (ref fijo 0, sin Aura); la 227 registra `week`/`month` con "semana/mes cerrado, reciente y con datos del alumno". Un `kind` sin validador registrado responde 400. Además `RATE_LIMITS` (`shared/rate-limits.ts`) por IP y por usuario, como `comienzoWrite`.

**Endpoints (todos bajo `/api/members/share`, fuera de los 8 prefijos de cobertura ISO-03, ver Pitfall 9):**
- `GET /context` → `{ eligible, reason?, code, shareBaseUrl, instagramHandle, accessesPerInvitation, auraOffers }`. Menor ⇒ `eligible:false` y sin datos de pieza.
- `POST /events` con `{ kind, ref, event: 'presented' | 'opened' | 'shared' | 'shared_result', target? }`. `shared` hace el upsert, acredita Aura una vez y devuelve `{ auraAwarded, shareUrl }`. Un menor recibe 403. **Si la llamada falla, la app comparte igual** con el link base (el registro es medición, no una puerta).
- `GET`/`PUT /api/admin/share/instagram[/:branchId]` (Patrón 7).

**Link por pieza (Q: forma del link):** reutilizar el contrato `utm_*` que la app ya captura como first-touch (`boot/attribution.ts:19`, `utils/attribution.ts:13-24`) y guarda `signup_attributions.utm_content` (varchar 150). El servidor arma `https://app.eltemplo.org/invitacion/{CODIGO}?utm_source=app&utm_medium=compartir&utm_campaign={kind}&utm_content={kind}-{ref}`. Cero cambios del lado del invitado en esta fase; leerlo es de la 224.

### Pattern 7: Cuenta de Instagram por sede (Q8)

La configuración de sede vive en `branches` (`schema/branches.ts`). Ya hay columnas editables desde el admin en esa tabla (las franjas de Sesiones de prueba, `trial_*`, con `PUT /trial-sessions/shifts/:branchId`, `reports/routes.ts:1231-1270`, solo owner/admin). **No existe un ABM de sedes en el admin** (no hay `SedesPage`). Recomendación:
- `ALTER TABLE branches ADD COLUMN instagram_handle VARCHAR(30) NULL` (migración `0383`, junto a `share_pieces`), guardado sin `@`.
- Validación `^[A-Za-z0-9._]{1,30}$` en el JSON-schema y otra vez en el servicio; se dibuja en el canvas como texto, nunca como HTML [ASSUMED: reglas de usuario de Instagram; el límite de 30 y el charset deben confirmarse].
- Endpoints `GET /api/admin/share/instagram` (lista de sedes del gimnasio con su cuenta) y `PUT /api/admin/share/instagram/:branchId`, con `requireAdminRole`, `assertTenant(request.scope, …)` y `tenantWhere(branches, ctx)`.
- UI: una sección en `ComunicacionesPage.vue`, donde ya se edita el WhatsApp de ventas por país (botón Ajustes). Sin cuentas ni cantidad de sedes en el código (D-16). Los valores reales (@eltemplomdp, @eltemplobcn) los carga Franco desde el admin; **no van en una migración con datos** salvo que él lo pida (sería dato de prod por migración, regla del repo).
- La sede del alumno es `users.branch_id`; sede virtual o sin cuenta ⇒ `instagramHandle: null` y la línea se adapta (cuatro variantes de Patrón 3).

### Pattern 8: Menores (Q9)

La regla vive en el servidor: `isMinor(dateOfBirth, todayLocal)` (`community-visibility.ts:46`, `ADULT_AGE = 18` en la línea 34, **no exportada**). El contexto de compartir arma `todayLocal` con `todayInTz(branches.timezone)` y consulta `users.date_of_birth` + sede en una sola lectura (no hace falta `getViewerCommunityState`, que trae todo el estado de comunidad). Sin fecha de nacimiento ⇒ adulto (D-47 de la 214). El cliente esconde el botón con `eligible === false` (no calcula la edad él mismo, aunque `profile.dateOfBirth` exista en `useUserStore.ts:62`), y el servidor igual rechaza `POST /events` con 403 para un menor. Menores en Mis invitados: conservan `shareInvitation` tal como está (`MisInvitadosPage.vue:334-375`, link de texto); por eso esa función se mantiene para ellos y para el caso `eligible:false`. D-21: la visibilidad de comunidad no interviene.

### Pattern 9: Splash al abrir la app (Q7)

**Qué existe hoy (verificado):** la app arbitra poco; el servidor decide. `GET /communications/me/prompt` (`PromptService.resolvePrompt`, `prompt-service.ts:135-155`) devuelve a lo sumo UN resultado con orden fijo: `plan_expiry` → aviso vigente (staff) → `rating` → `improvement`. La app lo pide una vez por apertura (`useAvisosStore.evaluate`, `stores/useAvisosStore.ts`) y 4 diálogos globales en `MainLayout.vue:205-228` reaccionan a un getter cada uno. Alrededor, dos cosas fuera de esa cola: el consentimiento de comunidad, que va primero y bloquea a los demás mientras `consentStore.gate !== 'clear'` (`MainLayout.vue:201-205`), y el pre-pedido de notificaciones (solo nativo, una vez por teléfono, fuera de la cola). Además `AddressPromptDialog` solo sale en Mi Templo, tras la evaluación y si `avisosStore.prompt === null` (`AddressPromptDialog.vue`, `quietMoment`). `AuraCelebrationCard` NO es un pop-up a pantalla completa: es una tarjeta que cuelga del encabezado (`MiTemploHeader.vue:81`), no compite.

**Recomendación:** sumar un **quinto tipo** a la cola del servidor (`kind: 'share_piece'`) en vez de un diálogo suelto en el cliente. Así "nunca más de uno por apertura" lo garantiza el mismo mecanismo que ya existe, y `AddressPromptDialog` cede solo (mira `prompt === null`).
- API: registro `splash-providers.ts` donde cada tipo de pieza aporta `resolve(ctx, userId, now) → PendingPiece | null`; `PromptService` lo consulta en una posición **configurable por una constante** y, si hay varias, entrega la de período más largo (D-09: año > mes > semana). Una pieza ya presentada (`first_presented_at` no nulo) no vuelve. **En la 223 el registro queda vacío**: el comportamiento no cambia y se prueba con un proveedor falso en el test.
- Posición sugerida: después de `plan_expiry` (un vencimiento a ≤3 días es lo más caro de perder) y antes del aviso del staff. Es una decisión de orden que D-10 delega a la fase de cada pieza; Open Question 5.
- App: `PromptResult` suma la variante; **hay que ramificar `evaluate()`** porque hoy hace `reportEvent(prompt.value.aviso.id, 'shown')` y esta variante no tiene `aviso`; el `presented` va a `POST /api/members/share/events`. `promptResponseSchema` (`communications/schemas.ts`) serializa la respuesta y hay que actualizarlo o Fastify descarta el tipo nuevo. Menores: el proveedor devuelve null.
- Alternativa descartada: componente propio en `MainLayout` mirando `avisosStore.prompt === null`. Funciona, pero dos decisiones sobre "uno por apertura" en dos lugares.

### Anti-Patterns to Avoid

- **Pasar un data URL en `Share.share({ url })`:** Android lo rechaza. No repetir el patrón del Barra.
- **`text` con el link y `url` con el mismo link a la vez:** Android lo concatena y sale dos veces (hoy pasa en Mis invitados).
- **Resolver el `ref` de una pieza sin validarlo en servidor:** farmeo de Aura.
- **Calcular la edad en el cliente** para decidir el botón: usar `eligible` del servidor.
- **Escribir el monto de Aura en el cliente:** viene del servidor (`auraOffer`); no se suma a `AURA_AMOUNTS_UI`.
- **Guardar o loguear la foto** (base64) en cualquier lado.
- **Tocar `useImageComposer.composeWithFrame`** más allá de extraer helpers sin cambiar su salida.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Acreditar Aura una vez | Un contador propio de "ya cobró" | UNIQUE de `aura_transactions` + `awardInTransaction` + `isDuplicateKeyError` | Es la técnica de El comienzo y del Aura del gimnasio; el libro ya es la fuente de verdad |
| Cola de pop-ups y prioridad | Un `localStorage` de "ya mostré" | `PromptService` (servidor) + `useAvisosStore` | Una sola decisión por apertura, ya probada |
| Atribución del link | Un parámetro propio (`?pz=`) | `utm_source/medium/campaign/content` que `captureFirstTouch` ya guarda | La captura y el `signup_attributions` existen; 224 solo los lee |
| Foto de cámara/galería y permisos | Otro flujo de permisos | Patrón de `useProfilePhoto.ts` | Ya resolvió permisos, cancelación y el caso del iPhone 16 Pro / iOS 26.6 |
| Dibujar la silueta | Redibujar el cuerpo | `anatomia.json` + `figureFor` + `Path2D` | La geometría es única; no duplicarla |
| Quitar tildes | Tabla propia de reemplazos | `String.prototype.normalize('NFD')` + quitar `\p{M}` | Cubre ñ, ü, ç y los demás |
| Cancelación del menú | Otra heurística | `isShareCanceled` de `MisInvitadosPage.vue:329` (extraer a util) | Ya contempla los mensajes de ambos sistemas |
| Config de sede editable | Una tabla nueva de ajustes | Columna en `branches` (precedente `trial_*`) | Es dato de la sede |

**Key insight:** lo difícil de esta fase no es dibujar la imagen: es que cada pieza tenga una identidad estable (`kind` + `ref`) validada en servidor. Con eso, el Aura una vez por pieza, el registro, el splash una vez por pieza y el link con `utm_content` salen de la misma clave.

## Runtime State Inventory

Aplica al renombre de códigos (D-26/D-28).

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `users.referral_code` de todos los alumnos con código (cantidad no medida; no hubo acceso a prod). `invitations` se ata por `inviter_id` (`schema/invitations.ts:43`), no por texto: sin cambio. `referrals` por ids: sin cambio. `signup_attributions.ref_code` (`varchar(32)`) guarda el texto tipeado al registrarse: registro histórico, no se toca | Migración: ensanchar columna, columna `legacy`, copia. Código: renombre perezoso (Patrón 5). **Migración de datos** (la copia) + **edición de código** (el generador nuevo): las dos van en el plan |
| Live service config | Ninguna que guarde el código (no hay plantillas de campañas ni mails con `referral_code`: grep en `modules/campaigns`, `email`, `notifications` sin resultados). Los links viejos viven en chats de WhatsApp e Instagram de los alumnos | El alias (`referral_code_legacy`) los mantiene entrando; sin acción en servicios externos |
| OS-registered state | Ninguno | None — verificado: el código solo vive en la base |
| Secrets/env vars | Ninguno nuevo. `FRONTEND_URL` ya existe para armar el link | None — ninguna variable nueva (no hay que tocar `.env.example`) |
| Build artifacts | Las apps instaladas muestran el código que manda el servidor y lo validan con `^[A-Z0-9-]{1,24}$` (cumple). `@capacitor/filesystem`, si se aprueba, cambia archivos nativos versionados y exige build de tiendas | Si hay plugin nuevo: `cap sync`, build iOS y Android, y degradar con `isPluginAvailable` en las builds viejas (no hay versión mínima ni aviso de actualización) |

## Common Pitfalls

### Pitfall 1: El Android rechaza el data URL y el Barra "funciona" por el fallback
**What goes wrong:** se copia el patrón del Barra y en Android no sale ninguna imagen; el aviso dice "Descargamos la foto" pero el `<a download>` de un blob dentro del WebView puede no hacer nada [ASSUMED].
**How to avoid:** `send-image.ts` con `files: [file://]` (Patrón 1). Probar en un Android real, no solo en iOS.
**Warning signs:** `Share.share` rechaza con "Unsupported url" (aparece en el log `share failed → fallback to download`).

### Pitfall 2: Link duplicado y texto perdido
**What goes wrong:** Android pega el link dos veces si `text` y `url` lo llevan; WhatsApp iPhone puede descartar el texto cuando viaja con imagen.
**How to avoid:** link solo en `text`; la imagen lleva el código; probar en teléfono real (Open Question 8).

### Pitfall 3: Farmeo de Aura por referencias inventadas
**What goes wrong:** `POST /events { kind:'week', ref: <cualquier fecha> }` acreditaría +2 por cada una.
**How to avoid:** `validateRef` obligatorio por tipo, 400 si el tipo no está registrado, límites de frecuencia, y test de integración que lo intente.

### Pitfall 4: `varchar(16)` corta el código nuevo
**What goes wrong:** `FRANCO-MICELI-2` ya son 15, `MARIA-RODRIGUEZ` 15, y con apellidos largos pasa de 16: el UPDATE falla (modo estricto) o trunca.
**How to avoid:** migración `MODIFY … VARCHAR(24)` ANTES de cualquier renombre; el schema Drizzle (`length: 24`) y el SQL deben coincidir. MySQL ensancha un VARCHAR dentro del mismo tamaño de prefijo (hasta 255 bytes) sin reconstruir la tabla [ASSUMED: documentación de MySQL; confirmar con `ALGORITHM=INPLACE` en el plan].

### Pitfall 5: Un partner secuestra el código de un alumno
**What goes wrong:** `resolveSignupCode` prueba partner → promo → socio y normaliza quitando los guiones (`code-resolver.ts:94-130`). Un partner con código `JUANPEREZ` captura a quien escribe `JUAN-PEREZ`, aunque ese sea el código del alumno [VERIFIED: lectura del resolver].
**How to avoid:** si la entrada trae guion, probar primero el match exacto de socio (todo código de socio lleva guion y ningún partner lo lleva) y recién después partner/promo. Un test para esto.

### Pitfall 6: Las otras búsquedas por `referral_code` ignoran el alias
**What goes wrong:** `createPartner` (`referral-partners/service.ts:138-145`) solo compara con `referral_code`; un partner podría tomar un código que es el alias de un alumno (poco probable: los alias tienen guion y los partners no, pero conviene dejar el invariante escrito).
**How to avoid:** comentar el invariante "todo código de socio tiene guion" en el generador y en `createPartner`; `grep -rn "referralCode" el-templo-api/src` antes de cerrar.

### Pitfall 7: Montserrat 900 y fuentes sin cargar
**What goes wrong:** el sketch usa `900`; la app solo empaqueta 300/600/700/800. El canvas dibuja con la fuente de reserva si la fuente aún no cargó (`document.fonts.load` falló o no se esperó).
**How to avoid:** usar 800; esperar `document.fonts.load('800 …')`, `'600 …'`, `'500 … Geologica'` antes de dibujar, como hace el Barra para Montserrat 700.

### Pitfall 8: La app no tiene typecheck ni tests en CI
**What goes wrong:** un error de tipos o una regla rota del compositor llega a producción en verde (`job app-check` solo lint y build; ver `reference_ci_no_typecheck_frontends`). El admin ni siquiera tiene runner de tests.
**How to avoid:** `vue-tsc --noEmit` local en `el-templo-app` y `el-templo-admin` en cada plan; lógica pura con `pnpm test` local en la app; reglas de negocio en la API. En este worktree no hay `node_modules`: enlazarlos antes de cualquier `npx`.

### Pitfall 9: Tabla nueva y ruta nueva disparan gates de tenancy
**What goes wrong:** CI cae por asserts numéricos que `tsc` no ve (`reference_tabla_gym_owned_nueva_cinco_conteos`, `reference_gates_tenancy_ruta_job_nueva`).
**How to avoid (valores medidos hoy, 2026-12-09, se corren si otra rama suma tablas antes):**
- `src/db/tenant-tables.ts`: `GYM_OWNED_TABLES` y `TENANT_STRICT_MODULES` (módulo nuevo `share: ["share_pieces"]`).
- `test/db/tenant-tables.test.ts:160` `GYM_OWNED_TABLES.length` 145 → 146; `:165` `schemaTables.size` 150 → 151; `MODULOS_DECLARADOS` (línea 452).
- `test/migrations/0192-0195-tenant-columns.test.ts:205` `gymOwnedChecked` 145 → 146.
- `test/migrations/0196-tenant-unique-contracts.test.ts:663-664` conteo 145 y el texto del mensaje.
- `test/helpers.ts:197` `TABLES_TO_CLEAN`: agregar `schema.sharePieces` **antes** de `users` (en 0381 el ejecutor lo olvidó y CI dio rojo).
- Rutas: `test/tenant-manifest.ts` + `ENTRADAS_BASELINE` (`test/tenancy/iso-01-manifiesto.test.ts:558`, hoy 648) +1 por cada ruta nueva (4 si son las propuestas) y el título del `it`. Usar el prefijo `/api/members/share` y `/api/admin/share` evita el gate ISO-03, porque no están entre los 8 prefijos con cobertura obligatoria (`/api/members/referrals` sí lo está).
- `con-06-lint`: sin accesos sin `tenantWhere`; no tocar `tenant-lint-allowlist.json`.
- Un test con `toEqual(` sobre respuestas viejas puede romperse si se agrega un campo: no se modifican respuestas existentes (el contexto es endpoint nuevo).

### Pitfall 10: Numeración de migraciones
**What goes wrong:** choque de números entre ramas.
**Estado verificado (git fetch 2026-12-09):** `origin/master` y `origin/staging` terminan en `0381_aura_grants.sql`; los 40+ worktrees locales tampoco pasan de 0381 (el tren `et-192-tren` está en 0315, con su propia numeración). **Próximos libres: 0382, 0383.** Re-verificar contra ambas ramas y los worktrees antes de escribir y antes de cada push. Propuesta: `0382_referral_code_names.sql` (ensanchar + `legacy` + copia), `0383_share_pieces_and_branch_instagram.sql` (tabla + columna de sede). Chicas y de un solo propósito (el runner tolera errores "duplicate" y sigue; ver skill `el-templo-db-migrations`). Sin `;` dentro de comentarios `--`. SQL junto al schema y en el mismo commit. Sin datos de prueba. Drizzle: `varchar("referral_code", { length: 24 })` y la columna nueva deben coincidir byte a byte con el SQL.

### Pitfall 11: Android guarda el archivo en una carpeta no compartible
**What goes wrong:** `FileProvider` solo comparte lo declarado en `file_paths.xml`.
**How to avoid:** escribir en `Directory.Cache` (ya declarado: `<cache-path name="my_cache_images" path="."/>`). No usar `Directory.Documents`.

### Pitfall 12: Instagram recibe la imagen, pero el alumno no sabe a quién etiquetar
**What goes wrong:** D-35 mueve el aviso a "antes de abrir el menú"; si se muestra siempre como diálogo bloqueante estorba.
**How to avoid:** texto corto en la propia pantalla sobre el botón (sketch 056) en vez de un diálogo. Decisión de UX del planner dentro de D-35.

## Code Examples

### Envío de la imagen (nativo con plugin, nativo sin plugin, web)
```typescript
// el-templo-app/src/modules/share/send-image.ts  (esqueleto; patrón de Resultado.vue y MisInvitadosPage.vue)
import { Capacitor } from '@capacitor/core'
import { isShareCanceled } from 'src/utils/share-canceled'

export type SendOutcome = { status: 'shared'; target: string | null } | { status: 'canceled' } | { status: 'fallback'; reason: string }

export async function sendImage(blob: Blob, text: string): Promise<SendOutcome> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { Share } = await import('@capacitor/share')
      if (Capacitor.isPluginAvailable('Filesystem')) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem') // solo si Franco aprueba la dependencia
        const base64 = (await blobToDataUrl(blob)).split(',')[1] ?? ''
        const { uri } = await Filesystem.writeFile({ path: 'share/pieza.jpg', data: base64, directory: Directory.Cache, recursive: true })
        const res = await Share.share({ text, files: [uri], dialogTitle: 'Compartir' }) // sin `url`
        return { status: 'shared', target: res.activityType ? res.activityType : null }
      }
      await Share.share({ text, dialogTitle: 'Compartir' }) // build sin plugin: solo texto con el link
      return { status: 'fallback', reason: 'sin-plugin-de-archivos' }
    }
    const file = new File([blob], 'el-templo.jpg', { type: 'image/jpeg' })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text })
      return { status: 'shared', target: null }
    }
    return { status: 'fallback', reason: 'web-sin-archivos' } // el llamador descarga el JPEG
  } catch (err: unknown) {
    if (isShareCanceled(err)) return { status: 'canceled' }
    throw err
  }
}
```
Fuentes: firma de `ShareOptions.files`/`ShareResult.activityType` [VERIFIED: `@capacitor/share/dist/esm/definitions.d.ts`]; `writeFile` sin `encoding` decodifica base64 y devuelve `uri` [CITED: capacitorjs.com/docs/apis/filesystem].

### Aura una vez por pieza (esqueleto del servicio)
```typescript
// el-templo-api/src/modules/share/service.ts  (patrón de comienzo/service.ts:255-283 y aura/grant-service.ts:132-135)
await db.transaction(async (tx) => {
  await tx.insert(sharePieces).values(tenantValues(ctx, { userId, pieceKind: kind, pieceRef: ref }))
    .onDuplicateKeyUpdate({ set: { lastOpenedAt: sql`CURRENT_TIMESTAMP` } }) // asegura la fila
  const [row] = await tx.select().from(sharePieces)
    .where(and(tenantWhere(sharePieces, ctx), eq(sharePieces.userId, userId), eq(sharePieces.pieceKind, kind), eq(sharePieces.pieceRef, ref)))
    .for("update").limit(1)
  const first = row.firstSharedAt === null
  await tx.update(sharePieces).set({ firstSharedAt: row.firstSharedAt ?? sql`CURRENT_TIMESTAMP`, lastSharedAt: sql`CURRENT_TIMESTAMP`, shareCount: sql`${sharePieces.shareCount} + 1` })
    .where(and(tenantWhere(sharePieces, ctx), eq(sharePieces.id, row.id)))
  const amount = SHARE_PIECE_AURA[kind]
  if (first && amount && gamificationOn) {
    try {
      await new AuraService(db).awardInTransaction(tx, ctx, {
        userId, sourceType: "manual_adjustment", referenceType: SHARE_REFERENCE, referenceId: row.id, amount,
        description: "Compartiste una pieza",
      })
    } catch (err: unknown) { if (!isDuplicateKeyError(err).isDuplicate) throw err }
  }
})
```

### Cola de pop-ups: dónde se inserta el quinto tipo
```typescript
// el-templo-api/src/modules/communications/prompt-service.ts, resolvePrompt() (hoy líneas 135-155)
const planExpiry = await this.resolvePlanExpiry(ctx, userId, now); if (planExpiry) return planExpiry;
const piece = await resolveSharePiece(this.db, ctx, userId, now);   // NUEVO: proveedores de share/splash-providers.ts; null en la 223
if (piece) return piece;                                            // { kind: "share_piece", key, ... }
const avisoVigente = await this.resolveAvisoVigente(ctx, userId, now); // ... resto sin cambios
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `Camera.getPhoto` / `pickImages` | `takePhoto` / `chooseFromGallery` (`@capacitor/camera` 8.1+) | 8.1.0 | `getPhoto` figura como `@deprecated` en 8.2.0 pero funciona y es lo validado en el repo; no migrar dentro de esta fase |
| `@capacitor/filesystem` `latest` | `latest` es 9.0.0 (pide core >=9) | 2026-12-01 | Para Capacitor 8 usar `8.1.6` (`latest-8`) |
| Web Share Level 2 en WebView | Android WebView no lo implementa | 2020 y vigente en 2025 | No es un camino |

**Deprecated/outdated:** el patrón `Share.share({ url: dataUrl })` del Desafío de la Barra no funciona en Android.

## Video (Q2): fuera de la fase

**Veredicto: no es viable sin dependencias nuevas ni sin riesgo alto; queda fuera de la 223.**
1. Compartir un video por el menú es compartir un archivo: exige el mismo `file://` y por lo tanto `@capacitor/filesystem` (o código nativo) [VERIFIED: mismo mecanismo de `files`].
2. El archivo tendría que generarse en el teléfono con los datos encima: reproducir el video elegido en un `<video>`, dibujar cada cuadro más la capa en un canvas y grabar con `canvas.captureStream()` + `MediaRecorder`, **en tiempo real** (un video de 15 s tarda 15 s, con la pantalla encendida y el WebView en primer plano) [ASSUMED].
3. Los códecs difieren: Safari/iOS grabó solo MP4 H.264+AAC hasta 18.3 y sumó WebM en 18.4, con reportes de MP4 corrupto en iOS 18.4/26; en el WebView de Android no encontré fuente que confirme qué contenedor produce [CITED: webkit.org/blog/11353/mediarecorder-api, hilos de WebKit Bugzilla]. Meta acepta H.264/H.265/WebM hasta 20 s y recomienda menos de 50 MB en iPhone, y no confirma la transparencia del sticker sobre video [CITED: `RESEARCH-que-datos-lleva-la-pieza.md`, developers.facebook.com/docs/instagram-platform/sharing-to-stories].
4. Lo que hacen Strava y Hevy (sticker transparente que la persona pega sobre su video dentro de Instagram) exige el camino directo a Instagram con App ID de Meta, justo lo que D-29 descartó.
5. `Camera.chooseFromGallery` (8.1+) sí puede elegir video y devolver una ruta, así que la **elección** es posible; lo que no es viable es **entregarlo con los datos encima**.

**Qué hacer:** dejar el compositor por capas (fondo / velo / datos) para que una fase futura pueda exportar solo la capa de datos como PNG transparente o sumar un codificador nativo. Decirle a Franco que el video necesita una decisión aparte (dependencia nativa y prueba de códecs).

## D-32: vista previa del link (Q10)

**Recomendación: no construirla en la 223; moverla a la 224.**
- No existe nada del lado del servidor: `app.eltemplo.org` es una SPA estática que sirve siempre `index.html` (`deploy/nginx/app.eltemplo.org:9-17`), sin `og:*` y con `robots noindex` (`el-templo-app/index.html:8`). Los vhosts del front no proxean `/api`. Hacerlo implica: una ruta nueva en nginx que mande `/invitacion/*` a la API, una página HTML con metatags por código, una imagen generada en servidor (`sharp` está en la API pero solo para foto de perfil, `members/photo-reencode.ts`; renderizar texto con tipografías de marca en el servidor exige fuentes instaladas en EC2) y probarlo con el depurador de Meta, que cachea.
- Por el menú del teléfono (D-29/D-32) el link viaja junto a la imagen: WhatsApp muestra la imagen y el texto; la vista previa del link importa solo cuando el link viaja solo, que es el caso de la 224.
- La 224 ya necesita HTML por link para "mostrar de quién viene la invitación y qué pieza la trajo" (criterio 1 de la 224). Se resuelve una sola vez, allá.
- Opción barata y opcional si Franco quiere algo ya: `og:title`, `og:description` y una `og:image` estática de marca en `index.html` (un solo archivo estático, sin servidor). Efecto lateral: lo heredan todos los links de `app.eltemplo.org`. Requiere un deploy web de la app.
- Consecuencia en el ROADMAP: reescribir SC-1 (sin "vista previa del link") y SC-3 (a la 224).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Instagram toma la imagen desde la hoja del teléfono e ignora el texto; el alumno etiqueta a mano | Pattern 1 | Hay que probar en teléfono real; si Instagram no ofrece "Historias" desde la hoja, D-29 pierde su sentido |
| A2 | WhatsApp iPhone puede descartar el texto cuando viaja con imagen (D-32 podría no cumplirse) | Pattern 1 | El link no llegaría en iPhone y la invitación dependería del código dentro de la imagen |
| A3 | WhatsApp Android usa el texto como pie de la imagen | Pattern 1 | Idem en Android |
| A4 | En iOS, un data URL como ítem de la hoja no se comparte como imagen | Pattern 1 | Si sí funcionara, iOS podría compartir sin plugin; Android seguiría necesitándolo |
| A5 | El `<a download>` de un blob en el WebView de Android no descarga | Pitfall 1 | Menor: el fallback actual podría sí funcionar |
| A6 | Las reglas de nombre de usuario de Instagram (30 caracteres, letras, números, punto y guion bajo) | Pattern 7 | Validación demasiado estricta o laxa; confirmar con una cuenta real |
| A7 | Ensanchar `VARCHAR(16)` a `(24)` no reconstruye la tabla `users` | Pitfall 4 | Bloqueo de la tabla durante el deploy; verificar con `ALGORITHM=INPLACE` |
| A8 | La grabación de video en tiempo real con `MediaRecorder` en el WebView tiene los problemas descritos | Video | Si fuera mejor de lo esperado, la conclusión de "fuera de la fase" seguiría valiendo por el plugin de archivos |
| A9 | `@capacitor/filesystem` se instala sin `postinstall` y es legítimo (slopcheck no corrido) | Package Legitimacy Audit | Mitigado: plugin oficial; el planner gatea con checkpoint |
| A10 | Una imagen JPEG de 400-800 KB en base64 pasa el puente de Capacitor sin problemas | Pattern 1 | Si falla en Android de gama baja, bajar calidad o resolución |
| A11 | `Camera.getPhoto` con `width: 1440` rinde bien en cover 1080x1920 | Pattern 4 | Foto algo blanda; subir `width` |
| A12 | El renombre perezoso alcanza a quienes importan (quienes usan la función) | Pattern 5 | Franco puede querer renombrar a todos de golpe (alternativa B) |
| A13 | Cuántos alumnos tienen código y cuántos no tienen apellido (no medido) | Pattern 5 | El porcentaje que cae al formato viejo puede ser mayor al previsto |

## Open Questions (RESOLVED)

Estado al planificar (2026-12-09): las nueve quedaron resueltas en los planes. Donde la decisión es de Franco, el plan usa la opción recomendada y queda anotada para que él la confirme (sección J de `223-UAT.md`).

1. **¿Franco aprueba `@capacitor/filesystem@8.1.6`?** (decisión bloqueante)
   - **Estado:** RESOLVED en el plan 223-16 (pendiente de Franco: su primera tarea es un checkpoint bloqueante con su OK). Hasta entonces, plan 223-10: en Android el menú se abre con el texto y el link, sin la imagen.
   - Qué sabemos: sin un archivo `file://` no hay imagen en Android; el plugin es oficial y compatible; hay que pinearlo en `el-templo-app/package.json` y en `src-capacitor/package.json`, correr `cap sync` y publicar un build de tiendas.
   - Qué falta: su OK. Y aceptar que hasta que cada alumno tenga el build nuevo, comparte solo texto con link.
   - Recomendación: aprobarlo. Alternativa sin dependencia: la fase entrega la pantalla, la pieza y el texto con link, y la imagen queda para cuando se decida el plugin (producto muy recortado).

2. **¿El Aura de compartir cuenta en el Olimpo semanal?**
   - **Estado:** RESOLVED en el plan 223-03b (pendiente de Franco, se usa la recomendada: no cuenta en el Olimpo de la semana).
   - Recomendación: no (queda afuera por defecto con `manual_adjustment`). Si sí, se suma un par `manual_adjustment` + `share_piece` a `olimpo-tables.ts`.

3. **¿Renombrar los códigos de golpe o cuando cada alumno pide el suyo?**
   - **Estado:** RESOLVED en el plan 223-02 (pendiente de Franco, se usa la recomendada: cambio perezoso).
   - Recomendación: perezoso (A). Cuesta cero migrar datos y cubre a los menores que cumplen 18. De golpe sería la alternativa B (UPDATE en SQL o script en el servidor).

4. **Regla de apellidos compuestos y alumnos sin apellido o con nombre vacío.**
   - **Estado:** RESOLVED en los planes 223-01 y 223-02 (pendiente de Franco, se usa la recomendada: partículas unidas, y sin apellido o menor conserva el formato viejo). La consulta de solo lectura a producción no se corrió.
   - Recomendación: partículas unidas (DELUCA); sin apellido o menores conservan el formato viejo. Validar con la consulta de solo lectura antes de escribir la migración.

5. **Posición del splash en la cola.**
   - **Estado:** RESOLVED en los planes 223-07 y 223-14 (pendiente de Franco, se usa la recomendada: después de `plan_expiry` y antes del aviso del staff).
   - Recomendación: tras `plan_expiry`, antes del aviso del staff. Lo confirma la 227.

6. **Reescribir SC-1 y SC-3 del ROADMAP y mover la vista previa a la 224.**
   - **Estado:** RESOLVED al planificar: criterios de la 223 reescritos en `.planning/ROADMAP.md` y vista previa del link anotada como heredada en la fase 224.
   - Recomendación: sí.

7. **Dónde se carga la cuenta de Instagram en el admin.**
   - **Estado:** RESOLVED en los planes 223-04 y 223-05 (pendiente de Franco, se usa la recomendada: Comunicaciones › Ajustes).
   - Recomendación: sección en Comunicaciones › Ajustes. Franco decide si prefiere otro lugar.

8. **Qué recibe cada app desde el menú (A1 a A3).**
   - **Estado:** RESOLVED en el plan 223-15 (hoja de prueba `223-UAT.md`, secciones D y E, en teléfono real).
   - Recomendación: un UAT en teléfono real (Android e iPhone) con Instagram y WhatsApp antes de dar la fase por buena; anotar el resultado en el UAT de la fase.

9. **¿La invitación simple suma Aura?** (D-23 lo deja para el discuss de 225/226)
   - **Estado:** RESOLVED en el plan 223-03b (pendiente de Franco, se usa la recomendada: monto `null` para la invitación simple).
   - Recomendación: monto `null` en la 223, mecanismo listo.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | typecheck/tests | ✓ | v22.22.0 | — |
| pnpm | instalar/enlazar | ✓ | 10.28.2 | — |
| `node_modules` en este worktree | `vue-tsc`, vitest, `tsc` | ✗ (ni app, ni api) | — | Enlazar los del checkout principal (regla del repo: antes de cualquier `npx`) |
| MySQL local `eltemplo_test*` | tests de integración de la API | no verificado | — | Los corre CI (regla del repo: no correr tests de API local) |
| Teléfono Android y iPhone reales | validar el menú de compartir y qué recibe Instagram/WhatsApp | no verificable desde aquí | — | Sin fallback: es el UAT de la fase |
| Build de tiendas con el plugin nuevo | probar `files` en nativo | ✗ (depende de la decisión de Franco) | — | Hasta entonces, la rama sin plugin (solo texto) |
| Depurador de vista previa de Meta | vista previa del link | n/a | — | Fuera de la fase |

**Missing dependencies with no fallback:** teléfonos reales (UAT) y el OK de Franco para el plugin.
**Missing dependencies with fallback:** `node_modules` (enlazar).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework API | Vitest contra MySQL real (`eltemplo_test`), `test/helpers.ts` (`createTestApp`, `getAuthToken`, `cleanAllTestData`) |
| Framework app | Vitest 4 en `environment: 'node'` (`el-templo-app/vitest.config.ts`); **no corre en CI** |
| Framework admin | Sin runner (`el-templo-admin` no tiene vitest) |
| Config API | `el-templo-api/vitest.config.*` |
| Quick run (API) | `cd el-templo-api && pnpm vitest run test/share/<archivo>.test.ts` (un solo archivo; los suites amplios los corre CI) |
| Quick run (app) | `cd el-templo-app && pnpm vitest run src/modules/share` |
| Typecheck | `cd el-templo-api && npx tsc --noEmit`; `cd el-templo-app && npx vue-tsc --noEmit`; idem admin |

### Phase Requirements → Test Map
| Criterio | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| SC-4 / D-22 | Compartir una pieza registra la fila y acredita Aura una sola vez (dos tomas, un asiento) | integración API | `pnpm vitest run test/share/events-aura.test.ts` | ❌ Wave 0 |
| D-22 / seguridad | Un `kind` sin validador o un `ref` ajeno responde 400 y no acredita | integración API | `…/events-validation.test.ts` | ❌ Wave 0 |
| D-20 | Un menor: `eligible:false` en contexto y 403 en eventos | integración API | `…/context-minors.test.ts` | ❌ Wave 0 |
| D-21 | Un adulto oculto en la comunidad comparte normal | integración API | `…/context-minors.test.ts` | ❌ Wave 0 |
| D-23 | Aura apagada (`templo-gamification`) no acredita pero registra | integración API | `…/events-aura.test.ts` | ❌ Wave 0 |
| D-26/D-28 | Renombre: tildes, ñ, partículas, `-2`/`-3`, largo máximo, sin apellido conserva; el código viejo resuelve | unit puro + integración | `test/referrals/code-names.test.ts` | ❌ Wave 0 |
| D-27 | Una invitación ya activada sigue atada al alumno tras el renombre | integración API | `…/code-names.test.ts` | ❌ Wave 0 |
| Pitfall 5 | `JUAN-PEREZ` resuelve al alumno aunque exista un partner `JUANPEREZ` | integración API | `test/referral-partners/code-resolver.test.ts` (ampliar) | ✅ (ampliar) |
| D-16 | Alta/edición de la cuenta de Instagram por sede, aislada por tenant, rol admin/owner | integración API | `test/share/instagram-admin.test.ts` | ❌ Wave 0 |
| D-09 | La cola devuelve a lo sumo un tipo y respeta el orden; con proveedor falso, una pieza no repite | integración API | `test/communications/prompt-share-piece.test.ts` | ❌ Wave 0 |
| Migración | Columnas, índices y copia de `legacy` (patrón `0377-comienzo.test.ts`, sin afirmar "termina en") | migración | `test/migrations/0382-*.test.ts`, `0383-*.test.ts` | ❌ Wave 0 |
| Tenancy | Gates: manifiesto de rutas, conteos de tablas, `TABLES_TO_CLEAN` | tenancy | `iso-01`, `tenant-tables`, `0192-0195`, `0196` (actualizar números) | ✅ (actualizar) |
| D-15 | Líneas de invitación (4 combinaciones, sin "3" fijo) | unit app | `pnpm vitest run src/modules/share/share-copy.test.ts` | ❌ Wave 0 |
| D-36 | Se recortan a 4 rutas; la silueta resalta solo las zonas de esas rutas | unit app | `…/piece-layout.test.ts` | ❌ Wave 0 |
| D-29 | Qué ruta de envío se elige según plataforma y plugin (nativo+plugin / nativo sin plugin / web) | unit app (funciones inyectables) | `…/send-image.test.ts` | ❌ Wave 0 |
| Dibujo del canvas, menú real, Instagram/WhatsApp | — | **manual en teléfono** (canvas no corre en node; el menú es nativo) | — | UAT |

### Sampling Rate
- **Por commit de tarea:** typecheck del paquete tocado + el archivo de test nuevo de ese paquete.
- **Por merge de plan:** `vue-tsc` app y admin, `tsc` API, tests de app locales.
- **Gate de fase:** CI verde en API (lo informa Franco) + UAT en Android e iPhone antes de `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `el-templo-api/test/share/` (carpeta nueva) con los cuatro archivos de arriba y una `_helpers.ts` (alumno adulto, menor por `date_of_birth`, sede con `instagram_handle`).
- [ ] `el-templo-api/test/referrals/code-names.test.ts` y migración tests 0382/0383.
- [ ] `el-templo-app/src/modules/share/*.test.ts` (puros).
- [ ] Sin framework nuevo que instalar (todo ya existe).

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (sin cambios de login) | `fastify.authenticate` existente en todas las rutas |
| V3 Session Management | no | — |
| V4 Access Control | sí | userId siempre del token (nunca del body); `requireMemberRole` en las de alumno; `requireAdminRole` y `assertTenant` en las de admin; menores 403 |
| V5 Input Validation | sí | JSON-schema de Fastify (`kind` enum acotado, `ref` entero, `event` enum, `target` ≤100 con charset), `handle` con regex, código del socio ya validado (`^[A-Za-z0-9-]+$`, ≤24) |
| V6 Cryptography | no | — |
| V8 Data Protection / privacidad | sí | La foto nunca sale del teléfono ni se loguea; el nombre completo viaja en el código solo para adultos (los menores conservan el formato viejo) |

### Known Threat Patterns for este stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Farmeo de Aura con refs inventadas | Tampering / Elevation | `validateRef` por tipo en servidor, UNIQUE del libro, rate limit por IP y por usuario |
| IDOR sobre los eventos de otra persona | Tampering | `userId` del token, `tenantWhere` en toda consulta |
| Secuestro de código por partner | Spoofing | Match exacto de socio primero cuando la entrada trae guion (Pitfall 5) |
| Adivinar el código NOMBRE-APELLIDO de otro | Information disclosure / DoS de cupo | **Fuera de la 223** (diferido a la 224 en CONTEXT); el código nuevo lo vuelve más fácil, dejarlo anotado |
| Texto de la cuenta de Instagram con caracteres raros | Tampering | Regex en JSON-schema y servicio; se dibuja como texto en canvas |
| Foto personal en Sentry/logs | Information disclosure | No pasar base64 ni blobs a `createLogger`; los errores solo llevan causa corta (patrón de `useProfilePhoto.ts`) |
| Enumeración de alumnos por el contexto | Information disclosure | El contexto devuelve solo lo del propio alumno; no hay lectura de terceros |

## Project Constraints (from CLAUDE.md)

- **Logging:** API con `request.log`/`app.log`; apps con `createLogger()` de `src/utils/logger.ts`. Nunca `console.*`.
- **TypeScript:** sin `any`; `unknown` con acotación; `catch (err: unknown)` con `instanceof Error`.
- **Tests de API:** toda ruta nueva lleva tests de integración en `el-templo-api/test/`, contra MySQL real; no se corren localmente los suites amplios (lo hace CI).
- **Migraciones:** esquema en `src/db/schema/`; SQL escrito a mano en `src/db/migrations/` en el mismo commit; **nunca `drizzle-kit migrate`**; sin `;` dentro de comentarios `--`; sin datos de prueba; datos de prod por migración.
- **Variables de entorno:** si se agrega alguna, actualizar `.env.example` (esta fase no necesita ninguna).
- **Dependencias:** no instalar ni actualizar nada sin OK de Franco (regla dura). `@capacitor/filesystem` queda como decisión pendiente.
- **Hooks de commit:** lint-staged/Prettier; si falla, commit nuevo (no `--amend`); `git add` siempre por ruta explícita.
- **Patrones:** servicios de API con fachada; stores Pinia con `setup`; composables con `cleanup()` y sin `onUnmounted` adentro.
- **CI/CD:** CI no typechequea ni testea las apps; `vue-tsc` local.
- **Ejecución de planes:** planifica el modelo caro; los ejecuta `gsd-executor` en sonnet, secuenciales, tests solo en foreground; el orquestador verifica tras cada plan. Sin push sin OK (staging primero), sin bump de versión de la app dentro de las fases.
- **Reglas del milestone:** "sesión", nunca "clase"; nunca "promo"; sin la palabra "ranking" para el alumno; sedes por calle y sin cantidades fijas. No tocar `.planning/STATE.md` ni `REQUIREMENTS.md`.

## Sources

### Primary (HIGH confidence)
- Código del repo leído en esta sesión: `el-templo-app/src/modules/bar-challenge/composables/useImageComposer.ts`, `pages/Resultado.vue`, `pages/MisInvitadosPage.vue`, `utils/invitation-view.ts`, `utils/invitation-code.ts`, `utils/attribution.ts`, `components/anatomy/anatomia.ts`, `BodyFigure.vue`, `layouts/MainLayout.vue`, `stores/useAvisosStore.ts`, `composables/useProfilePhoto.ts`; `el-templo-api/src/modules/referrals/*`, `referral-partners/code-resolver.ts`, `aura/{amounts,service,movement-labels,olimpo-tables,olimpo-breakdown,grant-service}.ts`, `communications/prompt-service.ts`, `scheduling/community-visibility.ts`, `comienzo/service.ts`, `reports/routes.ts`; `db/schema/{users,invitations,branches,aura-transactions}.ts`; migraciones 0176, 0354, 0377, 0381; tests de tenancy y `helpers.ts`.
- `node_modules/@capacitor/share` 8.0.1 y `@capacitor/camera` 8.2.0 (código fuente Java/Swift y definiciones), en el checkout principal.
- <https://capacitorjs.com/docs/apis/share> (`files` solo file://, Android solo carpeta de cache por defecto).
- <https://capacitorjs.com/docs/apis/filesystem> (`writeFile` base64, `Directory.Cache`, retorna `uri`).
- npm registry (`npm view @capacitor/filesystem`, versiones, peerDependencies) y <https://api.npmjs.org/downloads/point/last-week/@capacitor/filesystem>.

### Secondary (MEDIUM confidence)
- <https://github.com/ionic-team/capacitor/discussions/3213> (mantenedor, 2020-07-06: el WebView de Android no implementa `navigator.share`; en iOS depende de la versión).
- <https://webkit.org/blog/11353/mediarecorder-api/> y hilos de WebKit Bugzilla sobre MP4/WebM de `MediaRecorder` en Safari 14.1 a 26.
- `.planning/compartir-logros/RESEARCH-que-datos-lleva-la-pieza.md` (Meta sharing-to-stories: H.264/H.265/WebM, 20 s, 50 MB).

### Tertiary (LOW confidence)
- Foros de Ionic sobre compartir imágenes con Capacitor (el consenso: Share no admite base64, hay que guardar con Filesystem y compartir el `file://`).
- Comportamiento de WhatsApp/Instagram al recibir imagen + texto: sin fuente, es la hipótesis A1-A3 a probar.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH para lo ya instalado (código leído); MEDIUM para `@capacitor/filesystem` (docs oficiales + registro, sin slopcheck y sin probarlo en el proyecto).
- Architecture: MEDIUM-HIGH en servidor (patrones copiados de fases hermanas: 0354, 0381, 222.1, 193); MEDIUM en el compositor (conversión del sketch por factor 3, sin dibujarlo).
- Pitfalls: HIGH para los verificados en código (Unsupported url, `varchar(16)`, resolver, conteos de tenancy, numeración); LOW-MEDIUM para el comportamiento de Instagram/WhatsApp.

**Research date:** 2026-12-09
**Valid until:** 2026-12-23 (la numeración de migraciones y los conteos de tenancy cambian con cada merge; los hechos de los plugins son estables)
