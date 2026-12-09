# Fase 223: Verificación contra el código (plan 15)

Contrato de este documento: cada criterio de éxito del ROADMAP y cada decisión vigente se comprobó leyendo el código, no los SUMMARY. "Cumplido" significa que el código hace lo que dice la decisión y que los tests de lógica lo cubren. NO significa que se haya visto en un teléfono o en un navegador: nada de la fase se vio en pantalla. Los tests de integración de la API (necesitan MySQL) se escribieron y nunca se corrieron: los corre CI.

Estados: **cumplido**, **en parte**, **no cumplido**. Las rutas son de `el-templo-app/src` (app), `el-templo-api/src` (API) y `el-templo-admin/src` (admin).

## 1. Criterios de éxito del ROADMAP

| # | Criterio | Estado | Evidencia |
|---|----------|--------|-----------|
| 1 | Un único generador arma la imagen de cualquier pieza con el mismo contrato, con foto o sin foto | Cumplido | `modules/share/compose-piece.ts:394` (`composePiece(spec, { photo, gender })`) es el único generador; el contrato es `PieceSpec` (`modules/share/types.ts:52`) con los cinco tipos en `types.ts:11`. `photo: string \| null` decide con o sin foto (`compose-piece.ts:157-164`). Solo `invite` tiene validador en el servidor (`week`, `month`, `year` y `achievement` responden 400 hasta las fases 225-227): es lo previsto. La pieza de semana solo existe como ejemplo de desarrollo. |
| 2 | La imagen lleva el código legible NOMBRE-APELLIDO y se saca con un interruptor | En parte | Línea con el código: `share-copy.ts:29` (`inviteLineSegments`) dibujada por `piece-layout.ts:332`. Interruptor "Mostrar mi código", prendido por defecto: `pages/SharePage.vue:87-103` y `:214`; `piece-spec.ts` pone `invite.code` en `null` con el interruptor apagado. Código nuevo: `referrals/service.ts:157-229` (API). **En parte** porque el renombre es perezoso: un alumno existente recibe NOMBRE-APELLIDO recién cuando se le pide el código (abrir Mis invitados o la pantalla Compartir), no de golpe; sin apellido, o menor de 18, conserva el formato viejo; nombre y apellido se cortan a 10 letras cada uno (`referrals/name-code.ts:13`). Son decisiones de planificación, ver sección J de `223-UAT.md`. |
| 3 | "Compartir" es un solo botón que abre el menú del teléfono con la imagen y un texto con el link, sin botones por canal ni entrada directa | Cumplido en el código, sin probar en teléfono | Un solo botón: `SharePage.vue:152-164`. Salida única al menú: `modules/share/send-image.ts:153` (`sendImage`: imagen, luego solo texto con el link, luego descarga; cancelar corta la cadena). Greps de esquemas de apps (`instagram://`, `instagram-stories`, `whatsapp://`) y de tiendas (`apps.apple.com`, `play.google.com`) en `modules/share`, `SharePage.vue` y `MisInvitadosPage.vue`: vacíos. **Android:** sin el complemento de archivos (plan 16, sin el OK de Franco) el menú sale con el texto y el link, sin la imagen: `send-image.ts:109-131` trata el rechazo "Unsupported url" como paso al texto. Eso es lo esperado, no una falla. **iPhone:** la imagen viaja como data URL en `Share.share({ url })`; que iOS la trate como imagen (y no como un link) NO está comprobado (supuesto A4 de la investigación). |
| 4 | Queda registrado que abrió la pieza y que tocó Compartir, con qué pieza | Cumplido | Tabla `share_pieces` por alumno y pieza (`db/migrations/0383_share_pieces.sql`). Eventos `presented` (`SharePieceSplash.vue:94`), `opened` (`SharePage.vue:298-306`), `shared` (`modules/share/share-flow.ts`, `runGesture`) y `shared_result` con la app elegida si el teléfono la informa (opcional, D-30). Servidor: `share/service.ts` (`recordShareEvent`). Cada evento lleva `kind` + `ref`. Matices en el hueco 6. |
| 5 | Menor sin piezas; adulto oculto comparte; la imagen no lleva nombre; la foto no sale del teléfono | Cumplido | Menor: `share/service.ts:130-139` (`resolveEligibleViewer` con `isMinor`, rol `member`), 403 en eventos, `eligible:false` en el contexto; la app lo respeta en `SharePage.vue:314-318` y `MisInvitadosPage.vue:347-380` (`inviteAccesses`, `build-invite-piece.ts:18`), que cae al link de texto de siempre. Oculto: la visibilidad de la comunidad no interviene en `service.ts`. Sin nombre: `PieceSpec` no tiene campo de nombre (`types.ts:52`); el nombre de pila solo va en el texto que acompaña (`build-invite-piece.ts`, `messageLead`), igual que en el mensaje de hoy. Foto: `share-api.ts:44-56` manda solo `kind`, `ref`, `event` y `target`; la foto vive en memoria (`useSharePhoto.ts`, `saveToGallery: false` en `:102`) y `composePiece` no hace pedidos de red. |

## 2. Decisiones vigentes (CONTEXT, con los cambios posteriores al discuss)

| Decisión | Estado | Evidencia o nota |
|----------|--------|------------------|
| D-01, D-02 sin fecha de estreno ni de corte | Cumplido | Ninguna fecha escrita en código de la fase (grep de fechas sobre los archivos nuevos y sobre las líneas agregadas: solo comentarios con fecha de cambio en tests y registros). |
| D-03, D-04, D-05, D-17 (canales) | Reemplazadas por D-29 | No se construyó nada de eso, a propósito. |
| D-06 nombre "Compartir" | Cumplido | `SHARE_COPY.title` y `SHARE_COPY.button` (`share-copy.ts`). |
| D-07 botón dentro de cada pieza, sin lugar nuevo en el menú | Cumplido | No se agregó ninguna entrada de menú; ver `router/routes.ts:125-140` (solo la ruta). |
| D-08 "Invitar a alguien" abre la misma pantalla | Cumplido | `MisInvitadosPage.vue:347-380` con respaldo al link de texto (`shareInvitation`, `:382`). |
| D-09, D-10 splash, una por apertura, mecanismo | Cumplido (el mecanismo); sin pieza real | Servidor: un solo aviso por apertura y una vez por pieza (`communications/prompt-service.ts`, `share/splash-providers.ts`). App: `SharePieceSplash.vue`, montado en `layouts/MainLayout.vue:223`. El registro de proveedores está vacío: en producción no salta ninguno. |
| D-11 / D-34 la imagen no lleva el nombre | Cumplido | Ver criterio 5. |
| D-12 foto opcional de cámara o galería, sin foto de perfil | Cumplido | `useSharePhoto.ts` (cámara, galería, archivo en web); no usa la foto de perfil. |
| D-13 foto sin subir | Cumplido | Ver criterio 5. |
| D-14 interruptor del código, activado | Cumplido | `SharePage.vue:214`, `:87-103`. |
| D-15 línea de la imagen con el 3 desde la configuración | Cumplido en parte (por diseño) | El número sale de `accessesPerInvitation` del servidor (`share/service.ts`, nunca fijo). En la pieza de invitación el número grande ya dice las sesiones y la línea va en versión corta ("Usá el código X en la app o envialo a @cuenta", `share-copy.ts:29-50`), por el sketch; la frase completa con "para tener N sesiones gratis de prueba" es la de las piezas largas. |
| D-16 cuenta por sede, cargada en el admin, nada fijo en el código | Cumplido | `branches.instagram_handle` (mig 0384); admin `components/comunicaciones/AjustesInstagram.vue`; API `share/admin-routes.ts`. Grep de las dos cuentas conocidas: ninguna en `share`. Dos menciones fijas en el Desafío de la Barra, previas a la fase (hueco 5). |
| D-18 / D-32 texto con link por el menú; vista previa del link | Cumplido / movida a la 224 | `shareText` (`share-copy.ts`). La vista previa se anotó como heredada en la fase 224. |
| D-19 sin links de tiendas | Cumplido | Grep vacío; `share/share-url.ts` arma solo `/invitacion/<CODIGO>` más marcas `utm_*`. |
| D-20 menores sin piezas | Cumplido | Ver criterio 5. |
| D-21 ocultos comparten | Cumplido | Ver criterio 5. |
| D-22 mecanismo de Aura por tipo de pieza, una vez por pieza | Cumplido | `share/service.ts` (`FOR UPDATE` en la fila de `share_pieces`, más el UNIQUE del libro como segunda red). Escrito, test de integración sin correr. |
| D-23 montos: semana +2, mes +2 | Cumplido | `aura/amounts.ts:54-60` (`SHARE_PIECE_AURA`: invitación, año y logros sin monto). |
| D-24 ícono pickup | Cumplido en el código, no visible hoy | `modules/share/components/AuraPickup.vue`. Como la invitación no suma Aura, no hay ninguna pieza real que lo muestre en esta fase. |
| D-25 / D-31 Aura al tocar Compartir | Cumplido | `share-flow.ts`: el evento `shared` sale al tocar, antes de abrir el menú. Ver hueco 6. |
| D-26 código NOMBRE-APELLIDO | En parte | Ver criterio 2. |
| D-27 invitaciones activadas intactas | Cumplido | Se atan por `invitations.inviter_id`; la fase no toca esa tabla. |
| D-28 el código viejo sigue entrando | Cumplido | `referral_code_legacy` (mig 0382); `referrals/service.ts:444-460` (`resolveReferralCode` acepta vigente y alias, gana el vigente) y `referral-partners/code-resolver.ts`. Un menor que vuelve al formato viejo deja de resolver su código por nombre (decisión de privacidad, plan 02). |
| D-29, D-30 menú del teléfono, sin canal obligatorio | Cumplido en el código | Ver criterio 3 y 4. |
| D-33 foto dentro de la app, pantalla arranca sin foto con botón | Cumplido | `SharePage.vue:63-86`. |
| D-34, D-35 pieza sobre la foto; pantalla oscura con un solo botón y aviso de etiquetar antes | Cumplido en el código, sin ver | Aviso: `tagHint` (`share-copy.ts`) sobre el botón. Sin foto, fondo del templo en terracota. No hay prueba visual de la pieza real. |
| D-36 hasta 4 rutas con rótulo "CON MAYOR INTENSIDAD" | Cumplido | `types.ts:16` (`MAX_PIECE_ROUTES`), recorte en `piece-spec.ts:31`, tope del servidor `communications/schemas.ts:362`. El cálculo de las rutas es de la fase 227. |

## 3. Reglas que cruzan planes (greps)

- Cuentas fijas: `eltemplomdp` y `eltemplobcn` no aparecen en código de la fase. Aparecen dos veces en el Desafío de la Barra, anterior a la fase: `modules/bar-challenge/pages/Explicacion.vue:13` y `Resultado.vue:46`.
- Tiendas de apps en `modules/share` (API y app): ninguna.
- `Share.share` en la app: solo `modules/share/send-image.ts` (líneas 53 y 63), `pages/MisInvitadosPage.vue:391` (respaldo de texto) y `modules/bar-challenge/pages/Resultado.vue:200` (Desafío).
- Esquemas de apps (`instagram://`, `instagram-stories`, `whatsapp://`): ninguno.
- `@capacitor/filesystem`: ni en los `package.json` ni en imports (es del plan 16).
- Respaldo de solo texto antes de la descarga: `send-image.ts:61` (`nativeShareText`) y `:162`; `MisInvitadosPage.vue:382` conserva `shareInvitation`.
- `console.` y `: any` en los archivos nuevos y en las líneas agregadas: ninguno. Vocabulario vedado en archivos nuevos: ninguno en textos (una palabra en un comentario interno de `piece-layout.ts:157`, no llega al alumno).
- Fechas: ninguna en código de la fase.

## 4. Huecos encontrados (no se arreglaron en este plan)

1. **`createPartner` no revisa el choque con un código de alumno sin guiones.** `referral-partners/service.ts:143-150` compara solo contra `users.referral_code` exacto. Un partner `JUANPEREZ` se acepta aunque exista el alumno `JUAN-PEREZ`; el resolver ya da prioridad al alumno cuando la entrada trae guion, así que no hay captura, pero quien teclee `JUANPEREZ` llega al partner. Arreglo propuesto: comparar contra `REPLACE(referral_code,'-','')` y contra `referral_code_legacy` en esa validación (plan aparte; no es de una línea).
2. **El bloque de Instagram del admin no se oculta por rol.** `AjustesInstagram.vue` se muestra a todo el staff que entra a Ajustes; el servidor responde 403 a quien no es dueño o admin (`share/admin-routes.ts`) y el motivo se muestra en la fila. Arreglo propuesto: ocultar el bloque con el mismo chequeo de rol que ya usa el admin para otras secciones.
3. **Aura apagada al compartir:** si el Aura del gimnasio está apagada cuando el alumno toca Compartir, la marca de "ya compartió" queda puesta y ese crédito no se recupera al prenderla (`share/service.ts`, rama `shared`). Es conocido y aceptado; la alternativa es no marcar `first_shared_at` mientras el Aura esté apagada.
4. **`PushPermissionDialog` puede coincidir con el aviso de compartir en el primer arranque.** Está fuera de la cola de avisos (`layouts/MainLayout.vue:208`, el aviso de compartir en `:223`). Hoy ninguna pieza dispara el aviso en producción, así que no se ve; hay que mirarlo antes de la fase 227.
5. **Dos menciones fijas de cuentas de Instagram en el Desafío de la Barra** (`Explicacion.vue:13`, `Resultado.vue:46`): previas a la fase, fuera de su alcance.
6. **Los avisos de `Resultado.vue` del Desafío de la Barra probablemente quedan tapados:** la página tiene `z-index: 9999` (`Resultado.vue:268`) y avisa con `$q.notify` (`:210`, `:251`), que queda por debajo. Previo a la fase.
7. **El Aura se acredita aunque el menú se cancele o falle por completo.** El evento `shared` sale al tocar el botón, antes de saber el resultado (`share-flow.ts`, `runGesture`). Es lo que pide D-31, pero el SUMMARY del plan 10 decía "Aura solo con `shared`": prevalece D-31. Si Franco prefiere acreditar solo cuando el teléfono confirme, hay que mover el evento después del menú (se pierde el gesto en la web).
8. **Dentro de la pantalla Compartir no hay link de texto si el contexto falla después de entrar** (el alumno vuelve con la "×" a Mis invitados): previsto por el plan 13; el respaldo de texto existe en la pantalla de error de armado de imagen.
9. **Formato de `useSharePhoto.ts`:** `prettier --check` marca el archivo (un `fitWithin` partido en cinco renglones, `:158-162`); cosmético, del plan 11.
10. **El Aura "pickup" no se puede ver en esta fase:** la invitación no suma Aura y las piezas de semana y mes aún no existen. Se prueba en las fases 225-227.

## 5. Lo que se corrió y lo que no

Corrido en este plan (salidas pegadas en `223-UAT.md`, "Verificación automática"):

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- `check.sh app`: `== app: base 32, ahora 32, nuevos 0`.
- `check.sh admin`: `== admin: base 43, ahora 43, nuevos 0`.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`.
- eslint en los archivos de la fase de la app y del admin: sin errores.
- Tests unitarios de la app: 23 archivos, 382 tests, todos verdes.
- Tests unitarios puros de la API: 6 archivos, 105 tests, todos verdes.
- Typecheck de los tests de la fase de la API con un tsconfig acotado: solo errores previos y ajenos.

Escritos y sin correr (pendientes de CI, necesitan MySQL): `test/migrations/0382-referral-code-names.test.ts`, `0383-share-pieces.test.ts`, `0384-branches-instagram-handle.test.ts`, `test/referrals/code-names.test.ts` (23 casos), `test/share/context.test.ts` (12), `test/share/events.test.ts` (18), `test/share/instagram-admin.test.ts` (19), `test/share/splash-prompt.test.ts` (14), los ajustes de `code-generation`, `code-resolver`, `register`, `anti-fraud` y los de tenancy (`tenant-tables`, `0192-0195`, `0196`, `iso-01-manifiesto`).

No corrido: `pnpm typecheck:tests` completo (se queda sin memoria, regla de la fase), tests del admin (no tiene `vitest`: `instagram-handle.test.ts` quedó escrito sin correr y suma el único error de tipos nuevo aceptado, base 43), cualquier prueba en teléfono real o navegador, y cualquier cosa contra Instagram o WhatsApp.
