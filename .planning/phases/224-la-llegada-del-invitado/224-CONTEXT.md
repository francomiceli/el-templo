# Phase 224: La llegada del invitado - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning

<domain>

## Phase Boundary

Qué ve y qué puede hacer el desconocido que recibe una pieza compartida por un alumno. Tiene dos caminos:

- **Link** (WhatsApp o cualquier app que mande texto): toca `app.eltemplo.org/invitacion/CODIGO` y cae en la página de llegada, en el navegador.
- **Código leído en la imagen** (historia de Instagram, donde la imagen no se toca): lo escribe en la app o se lo manda a la cuenta de Instagram de la sede.

La fase cubre: la página de llegada, la vista previa del link, que el link abra la app cuando está instalada, dónde se escribe un código a mano, la herramienta del staff para un código recibido por Instagram, qué pasa cuando el alumno ya no tiene cupo, el registro de aperturas, y el embudo de hoy como punto de comparación. También deshace el código NOMBRE-APELLIDO de la fase 223 (D-07).

No entra: cobros, cambios al plan Invitación, cambios a las reglas de quién puede ser invitado, piezas nuevas (fases 225 a 227), ni lo que responde el staff por Instagram (queda fuera de la app).

Sin fecha de estreno ni cronogramas (decisión de Franco del 2026-12-09). La rama `feat/compartir-logros` se sube completa cuando esté el milestone, no fase por fase (Franco, 2026-12-10).

</domain>

<decisions>

## Implementation Decisions

### La página de llegada

- **D-01:** La página dice quién invita: nombre de pila del alumno, sede y cantidad de accesos. Ejemplo: "Franco te invita a entrenar en El Templo de [calle de la sede]. Tenés 3 sesiones gratis para probar". Sin foto y sin apellido. La sede se nombra por su calle, nunca "Centro/Sur". El "3" sale de la configuración de Invitaciones, no va fijo. Esto reemplaza la página genérica de la fase 194 (T-194-86) y necesita un dato público nuevo: hoy la página no consulta nada sin sesión.
- **D-02:** Un código que no existe se avisa en la misma página, antes de que la persona cree la cuenta. Hoy se entera recién después de registrarse.
- **D-03:** La página es igual para todas las piezas (invitación simple, semana, mes, año, logro). No cambia el texto según la pieza ni muestra números de entrenamiento del alumno. Qué pieza trajo a la persona queda anotado por dentro, para medir (D-13). Esto ajusta el criterio 1 del ROADMAP: "qué pieza la trajo" se registra, no se muestra.
- **D-04:** Cuenta primero, app después. El botón principal sigue siendo "Crear cuenta" en el navegador. Los botones de App Store y Google Play aparecen cuando la persona terminó de activar sus accesos. Así no hay código que se pierda entre el link y la tienda. Confirma D-19 de la 223 (los botones de descarga van en la llegada, no en la pieza).
- **D-05:** Vista previa del link al pegarlo solo en WhatsApp: una imagen fija y un texto fijo, iguales para todos los links. Texto exacto, fijado por Franco el 2026-12-10: "Te invitaron a entrenar en El Templo. Tenés sesiones gratis para probar". Va sin el número de accesos, porque el texto es fijo y el número se cambia desde el admin. No dice quién invita y no se arman imágenes por alumno. Cierra D-32 de la 223.
- **D-06:** El link de invitación abre la app en Android y en iPhone cuando está instalada, incluido `/invitacion/*` (criterio 2 del ROADMAP, sin cambios). Para Android hace falta que Franco saque la huella de firma de Play Console. Para iPhone hay que reactivar Associated Domains, que se sacó para destrabar un build.

### El código de invitación

- **D-07:** Se vuelve al código anterior: primeras 4 letras del nombre más 4 caracteres al azar (ejemplo `FRAN-7K2Q`). El código NOMBRE-APELLIDO de la 223 (D-26 a D-28 de `223-CONTEXT.md`) se deshace. Motivos de Franco y de Claude: se podía adivinar y gastarle el cupo a otro alumno, y ponía el apellido en una imagen pública cuando la 223 había decidido que la pieza no lleve el nombre. No salió a producción: los 7.865 códigos de prod siguen con la forma anterior (medido el 2026-12-10), así que no hay códigos que migrar ni alias que mantener.
- **D-08:** La línea de la imagen (D-15 de la 223) no cambia de forma: "Usá el código FRAN-7K2Q en la app o envialo a @eltemplomdp para tener 3 sesiones gratis de prueba".
- **D-09:** Con el código no adivinable, no se construye el aviso al alumno cuando alguien activa su invitación ni ningún paso de aprobación.

### El cupo

- **D-10:** El cupo no cambia: 2 invitaciones por mes por alumno, configurable en el admin, y se descuenta al activar.
- **D-11:** Sin puerta cerrada. Cuando el alumno ya no tiene cupo, al invitado no se le dice "no disponible": se le ofrece la primera clase gratis de siempre (la de la web) y queda anotado que llegó por ese alumno. Reemplaza el texto "Esta invitación no está disponible en este momento..." para ese caso.

### Código a mano e Instagram

- **D-12:** Además del campo del registro, quien ya tiene cuenta y no tiene membresía ve una opción "Tengo un código de invitación", lo escribe y pasa a la pantalla de activar. Las reglas de quién puede ser invitado no cambian (D-14).
- **D-13:** Instagram: lo que responde quien atiende la cuenta de la sede queda fuera de la app. Del lado del sistema, en el admin se escribe un código y aparece quién invita y el link listo para copiar, y el buscador de quien invita acepta el código al cargar una invitación a mano (hoy solo busca por nombre o DNI). Claude entrega aparte un texto sugerido de respuesta para que Franco se lo pase a quien maneja la cuenta.
- **D-14:** Ex alumnos: queda la regla de hoy. Puede ser invitado quien nunca tuvo membresía o la terminó hace 6 meses o más (configurable en el admin), y la misma persona no puede ser invitada dos veces en 90 días. Franco lo preguntó y decidió no tocarla.

### Qué se mide

- **D-15:** Se cuenta cada apertura del link: de qué alumno era, qué pieza lo trajo y el día. Nada del visitante (ni nombre ni datos personales). No se registra el canal: la app no sabe por qué app viajó la pieza (D-30 de la 223). Esto ajusta el criterio 3 del ROADMAP: "pieza y canal" pasa a ser "pieza".
- **D-16:** No hay meta fija. A las 4 semanas de estrenar, Claude arma el mismo cuadro (compartieron, abrieron, activaron, vinieron, compraron) al lado del de hoy y se lee con Franco.
- **D-17:** Embudo de hoy, medido en producción el 2026-12-10 (solo lectura): desde el 2026-10-28 se activaron 18 invitaciones (unas 3 por semana) de 15 alumnos distintos, sobre unos 900 activos. De esas 18, 14 vinieron al menos una vez y 4 compraron (varias siguen dentro del plazo). Una sola vez un alumno usó las 2 invitaciones del mismo mes. Ninguna anulada. Refrescar el número justo antes del estreno.

### Claude's Discretion

- Cómo se deshace el código NOMBRE-APELLIDO en la rama: qué se revierte de los planes 223-01 y 223-02 y qué pasa con la migración 0382 (columna ensanchada y `referral_code_legacy`), que no se subió. Dejar la app, los tests y las hojas `223-UAT.md` y `223-VERIFICATION.md` coherentes con el código anterior.
- Cómo se sirve la vista previa fija (metatags) y qué imagen se usa, dentro de la paleta de la marca.
- Texto exacto de la página de llegada, del aviso de código inexistente y del ofrecimiento de la primera clase gratis.
- Dónde aparece "Tengo un código de invitación" dentro de la app para quien no tiene membresía.
- Forma de guardar las aperturas y cómo evitar que recargas o robots inflen el conteo.
- Qué se expone en el dato público de la página (D-01) y cómo se limita para que no sirva para probar códigos en masa.

</decisions>

<canonical_refs>

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone y fase anterior

- `.planning/compartir-logros/MILESTONE.md` — objetivo, método (sin push, sin bump, ejecutores sonnet) y datos de partida
- `.planning/ROADMAP.md` §"Phase 224: La llegada del invitado" — criterios de éxito (el 1 y el 3 quedan ajustados por D-03 y D-15)
- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-CONTEXT.md` — D-15 (línea de la imagen), D-19, D-26 a D-28 (código que D-07 deshace), D-29 a D-32 y la sección de diferidos a la 224
- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-VERIFICATION.md` — supuestos sin confirmar de la 223
- `.planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-01-SUMMARY.md` y `223-02-SUMMARY.md` — lo que hay que deshacer del código

### Invitaciones (fase 194)

- `.planning/phases/194-invitaciones/194-CONTEXT.md` — D-06 (flujo), D-10 (cupo), D-11 y D-12 (elegibilidad), T-194-86 (página genérica a propósito)
- `.planning/phases/194-invitaciones/194-BRIEF-INVITACIONES.md` — brief original

### Links que abren la app y atribución (fase 195)

- `.planning/phases/195-web-seo-local-aeo-atribucion/195-CONTEXT.md` — D-14, assetlinks y AASA
- `docs/guia-195-web-seo-atribucion.md` — cómo sacar la huella de Play Console (líneas 67 y 496-500) y el problema del tipo de contenido de la AASA
- `deploy/ROLLOUT-195.md` y `deploy/nginx/app.eltemplo.org` — cómo se sirve la app

</canonical_refs>

<code_context>

## Existing Code Insights

### Reusable Assets

- `el-templo-app/src/pages/InvitacionLandingPage.vue` — la página de llegada de hoy: texto fijo, guarda el código pendiente 7 días (`utils/pending-invitation.ts`), no llama a la API
- `el-templo-app/src/pages/ActivarInvitacionPage.vue` — pantalla de activar (elige sede, teléfono, DNI). Acá ya se muestra "<Nombre> te invitó"
- `el-templo-api/src/modules/referrals/invitation-rules.ts` — cupo y elegibilidad. `invitation-settings.ts` — valores configurables (`monthly_quota` 2, `ex_member_inactivity_months` 6, `reinvite_window_days` 90)
- `el-templo-api/src/modules/referrals/service.ts` — generación del código. El formato anterior (`PREFIJO-XXXX`) sigue en el código para menores y alumnos sin apellido
- `el-templo-admin/src/components/InvitationCreateDialog.vue` con `ReferrerSelect` — carga asistida de una invitación, busca por nombre o DNI
- `el-templo-api/src/modules/referrals/invitation-report.ts` e `invitation-lead-list.ts` — reportes del embudo que ya existen
- `el-templo-web/data/app-landing.ts:216-219` — links de App Store y Google Play. También en la API como `app.store_url.android/ios`
- `el-templo-api/src/modules/share/share-url.ts` — arma el link con `utm_campaign` y `utm_content` por pieza
- Ruta `/r/trial` de la app y página `primera-clase-gratis` de la web — la primera clase gratis de siempre (D-11)

### Established Patterns

- La API no tiene rutas públicas de invitación: todo exige sesión de alumno. D-01, D-02 y D-15 necesitan las primeras
- `app.eltemplo.org` es una página estática servida por nginx: todas las rutas devuelven el mismo `index.html`, que hoy no tiene metatags de vista previa
- Ruta o job nuevo dispara los 3 gates de tenancy. Tabla nueva: los 5 conteos fijos
- Migraciones: SQL junto al schema, sin `;` en comentarios. La rama usó 0382 a 0384. Re-verificar el próximo número libre contra `origin/master`, `origin/staging` y los worktrees

### Integration Points

- `el-templo-app/src/boot/deep-links.ts` — solo reconoce `/r/trial`. Cualquier otro link se ignora, y sin sesión manda a `/login`
- `AndroidManifest.xml` (un solo filtro, `/r/trial`), `public/.well-known/assetlinks.json` (huellas `TODO`), `public/.well-known/apple-app-site-association` (solo `/r/trial`), `ios/App/App/App.entitlements` (Associated Domains comentado)
- `signup_attributions` — una fila por usuario, solo al registrarse desde el navegador. Quien ya tenía cuenta o se registra dentro de la app no deja rastro
- `marketing/channel.ts:244-251` — con `utm_source=app` el canal queda clasificado como `otro`, no como referido. Para medir hay que usar `utm_campaign` y `utm_medium`
- `share_pieces.first_opened_at` es el alumno abriendo su propia pieza, no el invitado abriendo el link
- `RegisterPage.vue:309` — cualquier código con guion vuelve obligatorio el teléfono, exista o no
- `invitations` (`status`, `quota_month`, `access_starts_on`, `access_expires_on`, `converted_at`) y `attendance` — de acá salió el embudo de D-17

</code_context>

<specifics>

## Specific Ideas

- Franco preguntó "¿al llegar a dónde?": la página de llegada es una página web en el navegador del invitado. Los textos para él tienen que decir siempre dónde pasa cada cosa.
- Sobre Instagram, Franco: "nosotros no controlamos eso". El sistema da la herramienta, no el proceso.
- Sobre el código, Franco: "esto es cierto, tal vez deberíamos volver a los códigos anteriores".

Supuestos de Claude sin confirmar por Franco:

- Corregido por la investigación: la "primera clase gratis" de D-11 NO es `/r/trial`. Es el registro como freemium y después la sesión de prueba desde Reservas. Sirve para cuentas nuevas. Al ex alumno o a quien ya usó su prueba se le ofrecen los planes, con un texto que no promete una sesión gratis. Franco fue avisado el 2026-12-10 y no objetó.
- Con el link abriendo la app (D-06): con sesión de alumno va a activar; sin sesión muestra la misma página de llegada dentro de la app.
- El conteo de aperturas (D-15) se hace también cuando el código no existe o el alumno no tiene cupo.

</specifics>

<deferred>

## Deferred Ideas

- Imagen de vista previa propia por alumno o por pieza: descartada por ahora (D-05). Volver si el link suelto resulta ser un camino importante.
- Página de llegada con los números de la pieza: descartada (D-03).
- Aviso al alumno cuando alguien activa su invitación: no hace falta con el código anterior (D-09).
- Lectura del resultado a las 4 semanas del estreno (D-16): no es una fase, es una consulta.

### Reviewed Todos (not folded)

- "Rollout de datos v5.1 — poblar milestone_exercise_id": coincidió por palabras sueltas, no tiene relación con la fase.

</deferred>

---

_Phase: 224-La llegada del invitado_
_Context gathered: 2026-12-10_
