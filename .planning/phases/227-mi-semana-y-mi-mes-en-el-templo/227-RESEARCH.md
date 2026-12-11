# Phase 227: Mi semana y Mi mes en El Templo - Research

**Researched:** 2026-12-11
**Domain:** módulo `share` de la API (piezas de período, avisos, grupo de prueba), avisos/Ágora/Mi Templo/estiramiento de la app Quasar, ajustes de Comunicaciones del admin
**Confidence:** HIGH (todo sale de leer el código de esta rama, HEAD `91b6e1271`; nada depende de librerías nuevas)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Ya decidido en fases anteriores (no se vuelve a discutir)**

- **Ventanas:** semana de lunes a domingo, mes calendario, con la fecha local de la sede (225.1 D-17). Referencia de la semana = su lunes `YYYYMMDD`; del mes = `YYYYMM`.
- **Contenido de la pieza:** títulos «MI SEMANA» y «MI MES», las sesiones como dato grande (días distintos con sesión, 225.1 D-18) y debajo hasta 4 ejercicios estimados «+ DE N» (225.1 D-10 a D-13, UAT 2 y 11: «SQUATS»). Una sola escala para semana y mes, desde 10 repeticiones o 1 minuto (225.1 D-15). Si ningún ejercicio llega al mínimo, solo las sesiones.
- **Sin rutas ni mapa de músculos** (225.1 D-14 anuló 223 D-34 y D-36). El criterio 3 del ROADMAP («minutos, ejercicios más realizados, zonas») y `MILESTONE.md` línea 22 quedaron viejos: valen las piezas de la 225.1.
- **Mínimos:** pieza de semana desde 2 sesiones, de mes desde 4 (UAT 225.1, puntos 10 y 10b).
- **Foto y fondos:** foto propia opcional, elegida dentro de la app, no se sube; sin foto, tres relieves (anillas, barra, atleta) y se recuerda el último elegido; el aviso usa ese (223 D-12, D-13, D-33; 225.1 D-02 a D-09; UAT 3).
- **Compartir:** abre el menú del teléfono, un solo botón (223 D-29 a D-31).
- **Aura:** +2 por cada semana y +2 por cada mes compartido, una sola vez por cada uno, al tocar «Compartir», mostrado con el ícono pickup (223 D-22 a D-24, D-31).
- **Quién:** los menores quedan afuera, sin botón ni avisos (223 D-20). Los adultos ocultos de la comunidad comparten igual (223 D-21).
- **El resumen del año va solo**, fuera de la tanda de avisos (Franco, 2026-12-11).

**Cuándo salta el aviso**

- **D-01 Semana:** el aviso de «Mi semana» aparece la primera vez que el alumno abre la app después del cierre del domingo y sigue vigente **toda la semana siguiente** (de lunes a domingo). Pasada esa semana ya no sale: lo reemplaza el de la semana nueva. Las semanas viejas no se acumulan. Ejemplo: semana del 7 al 13; si abre la app el miércoles 16, lo ve; si recién abre el lunes 21, ya no.
- **D-02 Mes:** el aviso de «Mi mes» vale **los primeros 10 días** del mes siguiente. Después solo se encuentra en la tarjeta de Ágora. Ejemplo: noviembre avisa del 1 al 10 de diciembre.
- **D-03 El push de los sábados se elimina.** Hoy sale a las 15:00 a todos («Tu resumen semanal · Mirá lo que tu constancia construyó esta semana»), sin números y antes del cierre. Se saca el envío y no se reemplaza por otro push: el alumno se entera al abrir la app o al entrar a Ágora. (Franco descartó la opción de pasarlo al lunes con datos.)
- **D-04 Quien no llega al mínimo no ve nada:** ni pieza, ni aviso, ni tarjeta (ver D-11). Esto reemplaza la idea original de «que cada alumno lo vea al menos una vez por semana» (223 D-10 y el «A resolver» del ROADMAP). Dato: casi 1 de cada 3 alumno-semanas tiene un solo día de entrenamiento.

**La tanda de avisos**

- **D-05** Todos los avisos pendientes se muestran **juntos, sin tope**, en una sola pantalla que se pasa deslizando en horizontal, con una señal de cuántos hay (puntitos o similar). En el peor caso son unos 5: podio de la semana, podio del mes, moneda de sesiones, «Mi mes», «Mi semana».
- **D-06 Orden: primero las hazañas**, después «Mi mes», al final «Mi semana». Entre las hazañas vale el orden que ya arma la 226 (podios, sesiones, especiales, antigüedad). Motivo: lo primero es lo único que ve seguro quien cierra rápido, y las hazañas pasan pocas veces.
- **D-07 «Ahora no» (o cerrar) cierra la tanda entera y todos se dan por vistos**, también los que no llegó a deslizar. No vuelven a saltar. Los sigue encontrando en Ágora (semana y mes) y en «Mis hazañas».
- **D-08 Después de compartir uno, vuelve a la tanda parado en el siguiente**, con el compartido marcado (+2 de Aura). Puede seguir compartiendo o cerrar.

**La tarjeta en Ágora y Mi Templo**

- **D-09** La tarjeta va arriba de todo en Ágora, con la opción semanal y la mensual (223). Muestra **la última semana cerrada y el último mes cerrado**, los mismos del aviso, con «Compartir». La semana cambia cada lunes y el mes cada día 1. No muestra la semana en curso.
- **D-10** La tarjeta sigue mostrando el mes cerrado durante todo el mes siguiente, aunque el aviso del mes ya haya vencido a los 10 días (D-02), y la semana cerrada aunque el alumno haya cerrado el aviso.
- **D-11 Si no hay nada para compartir, la tarjeta no aparece.** Franco eligió esto antes que una tarjeta de aliento («con 2 sesiones tenés tu resumen»).
- **D-12 Mi Templo:** se borra el bloque «Tus sesiones» (`WeekStrip.vue`: «3 sesiones esta semana», los siete días y el total) y **no queda nada en su lugar**; sube lo de abajo. «Mi semana» vive solo en Ágora y en el aviso.

**Grupo de prueba**

- **D-13 Mientras dura la prueba, quien no es de prueba ve las monedas y «Mis hazañas», pero nada de compartir:** sin botón «Compartir», sin avisos al abrir, sin tarjeta en Ágora y sin resumen del año. Es el mismo trato que hoy recibe un menor. Reemplaza 225 D-17 («sale para todos sin grupo de ensayo»).
- **D-14 La invitación a un amigo sigue funcionando para todos.** Para Franco es obvio («¿por qué no podrían invitar?»). El grupo de prueba no puede bloquear la pieza `invite`.
- **D-15 En el admin, dentro de Comunicaciones:** un control para elegir quiénes ven todo (los alumnos de prueba) y, aparte, otro interruptor que lo abre a todos. Palabras de Franco: «un interruptor en comunicaciones que me permita elegir quiénes ven todo y luego otro interruptor que permita todo».
- **D-16 El día que se abre a todos:** las hazañas ganadas antes no avisan (se ven en «Mis hazañas»), igual que la regla del estreno de la 226 (226 D-21). «Mi semana» y «Mi mes» sí salen si están vigentes (D-01 y D-02). Desde ahí todo lo nuevo avisa normal.
- **D-17 Es a medida para compartir.** No se arma como mecanismo general para funciones futuras. (Franco descartó la opción «queda permanente».)

**Estiramiento (viaja con la versión)**

- **D-18** El mínimo para que el estiramiento post-clase sume Aura pasa de 3 a **5 minutos**, en el servidor y en la app a la vez, con sus textos («Con 5 minutos sumás AURA», «Todavía no llegaste a los 5 minutos»). Con la app nueva, el reproductor no le dice «Ya sumás AURA al terminar» a quien ya llegó al tope de 10 del mes.
- **Dato de producción (2026-12-11, últimos 30 días):** 81 estiramientos terminados, 70 con Aura; de esos 70, 56 duraron menos de 5 minutos (22 de los 39 alumnos que estiraron). Solo 14 llegaron a 5 minutos. Todas las rutinas duran 5 min 20 s o más (320, 365, 410 y 455 segundos). La decisión de subir a 5 sigue en pie.

**Diseño**

- **D-19 Sin sketch.** Contexto, `/gsd-ui-phase 227`, y **revisar los diseños de la 227 en el UAT, al final de todo**. Las dos pantallas nuevas (la tanda de avisos y la tarjeta de Ágora) salen del contrato de diseño y se arman con el lenguaje de las piezas y avisos que ya existen. El UAT de la 227 tiene que traer capturas de las dos para que Franco opine.

### Claude's Discretion

- La forma de la señal de «cuántos avisos hay» y del gesto de deslizar; con un solo aviso pendiente no hace falta la señal.
- Cómo se elige entre semana y mes dentro de la tarjeta de Ágora (pestañas, dos botones, etc.) y qué muestra la tarjeta además del número de sesiones.
- Los textos de la tarjeta y de la tanda, con el vocabulario de las fases anteriores.
- Dónde exactamente se guarda la lista de alumnos de prueba y el interruptor (ajuste por gimnasio).
- Si el push del sábado se saca borrando el envío o dejándolo apagado; qué se hace con `GET /progression/weekly-summary`, que nadie usa.
- El número de migración: la 226 usa la 0387; la próxima libre sería la 0388, a verificar contra `origin/master`, `origin/staging` y los otros worktrees.

### Deferred Ideas (OUT OF SCOPE)

- **Aura por racha de asistencia en la semana** (idea de Franco del 12-10): queda para después del estreno.
- **Que otros alumnos vean el resumen compartido dentro de Ágora:** fuera de la 227.
- **Push del lunes con datos:** descartado; Franco eligió no tener push.
- **Grupo de prueba como mecanismo general** para funciones futuras: descartado; queda a medida para compartir.
- **Tarjeta de aliento** en Ágora para quien no llega al mínimo: descartada.
- **Video** de la pieza: sigue fuera (223).
</user_constraints>

<phase_requirements>
## Phase Requirements

La fase no trae IDs en REQUIREMENTS.md. Se usan IDs de trabajo (SM = «Mi semana / Mi mes»), uno por bloque de decisiones, para que el planificador los mapee a planes y a la tabla de validación.

| ID | Descripción | Decisiones | Qué lo habilita en esta investigación |
|----|-------------|------------|----------------------------------------|
| SM-01 | Registrar `week` y `month` como piezas compartibles (validación estricta de `ref`, mínimos 2/4, +2 Aura una vez) | D-04, mínimos, Aura | Q1: `period-piece.ts`, `lastClosedWeekRef/MonthRef`, `PERIOD_MIN_SESSIONS` |
| SM-02 | Ruta `GET /api/members/share/period` con los datos reales de la última semana y el último mes cerrados | D-09, D-10, D-11 | Q1: contrato de respuesta, manifiesto, rate limit |
| SM-03 | Aviso de «Mi semana» (vigente toda la semana siguiente) y de «Mi mes» (días 1 a 10) | D-01, D-02, D-04, supuestos 3, 4, 9 | Q2: `period-splash.ts` |
| SM-04 | Tanda de avisos: lista ordenada, deslizable, cierra todo, vuelve parado en el siguiente | D-05..D-08, año solo | Q2: contrato `pieces`, componente de tanda |
| SM-05 | Tarjeta «Tu resumen» arriba de Ágora (semana/mes), sin tarjeta si no hay nada | D-09..D-11 | Q3: `AgoraPeriodCard.vue` |
| SM-06 | Grupo de prueba por gimnasio + interruptor «abrir a todos» (servidor) con la invitación siempre abierta | D-13, D-14, D-16, D-17, supuestos 5-8 | Q4: `share/access.ts` sobre `tenant_settings` |
| SM-07 | Bloque «Compartir: grupo de prueba» en Comunicaciones › Ajustes del admin | D-15 | Q4: rutas admin + `AjustesCompartir.vue` |
| SM-08 | Mi Templo sin «Tus sesiones» | D-12 | Q5: lista exacta de borrados y tests |
| SM-09 | Sacar el push del sábado «Tu resumen semanal» | D-03 | Q6: `notification-cron.ts`, plantilla, textos |
| SM-10 | Estiramiento: mínimo de Aura 3→5 min, tope visible, textos | D-18 | Q7: servidor + app + tests |
| SM-11 | Capturas de la tanda, la tarjeta y las pantallas tocadas para el UAT | D-19 | Q10: guion de capturas |
| SM-12 | `227-UAT.md` con los supuestos sin confirmar y los diseños para Franco | D-19, supuestos | Assumptions Log |
</phase_requirements>

## Summary

Casi todo el cálculo ya existe y nadie lo llama: `period-rules.ts` (`weekWindowOf`, `monthWindowOf`, `buildPeriodFacts`) y `period-summary.ts` (`loadPeriodFacts`). Lo que falta es conectar: registrar `week`/`month` en `piece-kinds.ts` (hoy dan 400), una ruta que entregue los datos, un proveedor de aviso, y cambiar el aviso de «una pieza» a «lista». **No hace falta migración**: `share_pieces.piece_kind` es `varchar(20)`, el enum `PIECE_KINDS` ya incluye `week` y `month`, `SHARE_PIECE_AURA` ya vale 2 para ambos, y el grupo de prueba se guarda en `tenant_settings` (clave-valor existente). La próxima migración libre sería **0388** (origin/master y origin/staging terminan en 0382, esta rama en 0387, ningún otro worktree tiene 0383+), pero esta fase no la usa.

Hay cuatro hallazgos que matizan el CONTEXT. (1) La app 1.10.x de las tiendas **no manda `?pieces=1`** (el parámetro nació en la 223, sin publicar), así que «la app vieja espera una sola pieza» solo vale para builds intermedios; igual conviene un contrato compatible (`piece` + `pieces`). (2) Para D-16, la regla de podio nuevo de la 226 (`isNew: launched && fact.start === lastClosedStarts[kind]`) **no compara contra la fecha de estreno**: hoy es un no-op por construcción porque el estreno lo escribe el tick; si el estreno pasa a ser «el día que se abre a todos», hay que agregar `fact.end >= launch` y la fecha de estreno pasa a tener dos escritores. (3) Los helpers de los tests de la 223 (`registerFakeWeek`, `registerFakeMonthOwnedBy`, `provide()` en `splash-prompt.test.ts`) registran tipos y proveedores `week`/`month` falsos que **chocarán** («ya registrado») con los reales. (4) Con el grupo de prueba cerrado por defecto, todos los tests de integración de 223-226 que ejercitan compartir tienen que abrir el acceso en su `beforeAll`.

El riesgo operativo principal es de ejecución: la 227 toca tests de «fuente» muy aferrados a la estructura (`share-splash-source`, `hazana-splash-source`, `mis-hazanas-source`), el gate de imports livianos (`share-achievement-imports`), el manifiesto de tenancy (658 → 661 con las 3 rutas nuevas) y la brecha 180/300 s del estiramiento mientras las apps viejas sigan en las tiendas.

**Primary recommendation:** ejecutar 12 planes secuenciales (acceso servidor → piezas de período → avisos en lista → estiramiento servidor → push → app tanda → app tarjeta → Mi Templo → app estiramiento → admin → capturas → verificación/UAT). Grupo de prueba en `tenant_settings` con dos claves, cerrado por defecto (fail-closed), sin migración ni tabla nueva; contrato de avisos `piece` (primero) + `pieces` (lista completa).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Qué semana/mes es compartible (último cerrado, mínimos 2/4, vigencia del aviso) | API / Backend | — | Fecha local de la sede y conteo de sesiones: solo el servidor lo sabe; además valida el `ref` antes de dar Aura |
| Datos de la pieza (sesiones, 4 ejercicios) | API / Backend | — | `loadPeriodFacts` ya existe; la app solo compone la imagen |
| Aura +2 por compartir | API / Backend | — | `recordShareEvent` en transacción con `FOR UPDATE` + UNIQUE del libro; la app nunca escribe Aura |
| Grupo de prueba (quién ve compartir) | API / Backend | Admin | El corte tiene que estar en el servidor (la app ya oculta lo que el servidor dice que no); el admin solo edita el ajuste |
| Orden y composición de la tanda | API / Backend | Browser / Client | El servidor ordena y entrega la lista; el cliente solo la muestra |
| Gesto de deslizar, puntitos, volver parado en el siguiente | Browser / Client | — | Interacción pura; sin medir layout desde JS (bucle WebKit) |
| Composición de la imagen (foto/relieve → JPEG) | Browser / Client | — | La foto no se sube (223); ya existe `buildImage` |
| Tarjeta «Tu resumen» en Ágora | Browser / Client | API / Backend | Pide `/members/share/period` y no dibuja nada sin datos |
| «Tus sesiones» fuera de Mi Templo | Browser / Client | — | Solo borrado de UI |
| Push del sábado | API / Backend | — | Cron en `notification-cron.ts` |
| Mínimo de Aura del estiramiento y tope visible | API / Backend | Browser / Client | El servidor decide y dice el tope; la app solo lo muestra |
| Interruptor y lista de prueba | Admin (web) | API / Backend | Pantalla en Comunicaciones › Ajustes; rutas solo `ADMIN_ROLES` |

## Standard Stack

Sin librerías nuevas. **No se instala nada** (regla de Franco: nunca instalar sin preguntar).

### Core
| Pieza existente | Dónde | Para qué |
|-----------------|-------|----------|
| Registro de piezas | `el-templo-api/src/modules/share/piece-kinds.ts` (`registerPieceKind`, `validateRef`) | Registrar `week` y `month` como ya se hizo con `year` y `achievement` |
| Reglas de período | `share/period-rules.ts`, `share/period-summary.ts`, `share/year-exercise-lines.ts` | Ventanas, hechos y 4 líneas de ejercicio |
| Proveedores de aviso | `share/splash-providers.ts`, `year-splash.ts`, `achievement-splash.ts` | Patrón a copiar para `period-splash.ts` |
| `tenant_settings` clave-valor | `aura/gift-settings.ts`, `share/achievement-launch.ts` | Guardar interruptor y lista de prueba |
| Pinia + `useCardHadContentStorage` | app | Esqueleto de la tarjeta solo si la última vez hubo tarjeta |
| `SharePage.vue` + `useSharePieceStore` | app | Pantalla de compartir ya soporta `week`/`month` con foto y relieves |
| `AjustesDialog.vue` + `DarAuraCard.vue` (buscador) | admin | Bloque nuevo y buscador de alumnos reutilizable |

### Alternatives Considered
| En vez de | Podría usar | Tradeoff |
|-----------|-------------|----------|
| `tenant_settings` para el grupo de prueba | Tabla nueva `share_test_group` (mig 0388) | Obliga a los 6 lugares de tenancy, los 5 conteos fijos y una migración, para un mecanismo «a medida» y temporal (D-17). Descartada |
| `tenant_settings` | Columna en `users` | Es por alumno pero no por gimnasio, ensucia `users`; descartada |
| Una sola pieza por apertura con `pieces=2` | Campo `pieces` en la respuesta | `promptQuerySchema` rechaza `pieces=2` (un test lo exige); además no hay que versionar la consulta |
| Endpoint batch de «presented» | N POST `/events` en paralelo | El batch es más barato pero es una ruta más; para ≤5 piezas «engineered enough» pide los POST existentes |

**Installation:** ninguna.

## Package Legitimacy Audit

No se instala ningún paquete externo. Auditoría no aplicable.

**Packages removed due to slopcheck [SLOP] verdict:** ninguno
**Packages flagged as suspicious [SUS]:** ninguno

## Architecture Patterns

### System Architecture Diagram

```
 ABRIR LA APP
   │  GET /communications/me/prompt?pieces=1   (rol alumno)
   ▼
 prompt-service.resolvePrompt ─ orden fijo: vencimiento → PIEZAS → staff → valoración → mejora
   │
   ▼  resolveSplashPieces(db, log, ctx, userId)
 ┌─ share/access.readShareAccess ── 1 consulta a tenant_settings ──┐
 │   ¿es de prueba o abierto a todos? NO → [] (corta, sin más consultas)
 └─────────────────────────────────────────────────────────────────┘
   │ SÍ
   ├─ year-splash   → ¿resumen del año pendiente?  SÍ → devuelve SOLO [year] (va solo)
   └─ NO → junta, en este orden (D-06):
        1. achievement-splash → lista completa pendingAchievementNotices (226)
        2. period-splash  mes   → último mes cerrado, día local ≤ 10, ≥ 4 sesiones, sin presentar/compartir
        3. period-splash  semana → última semana cerrada, ≥ 2 sesiones, sin presentar/compartir
   ▼
 respuesta { prompt: { kind:'share_piece', piece: pieces[0], pieces: [...] } }
   │
   ▼  APP  useAvisosStore.sharePieces
 Tanda (oscura, N puntitos, swipe) ── prepara imágenes (tope 8 s; la que falla se omite)
   ├─ «Compartir» en la tarjeta i → useSharePieceStore.open + router 'compartir'
   │      SharePage → POST /share/events shared → +2 Aura (una vez por ref) → vuelve a la tanda en i+1
   └─ «Ahora no» / × → POST /share/events presented por CADA pieza de la tanda → cierra todo

 ÁGORA
   AgoraPeriodCard → GET /members/share/period → { eligible, today, week|null, month|null }
   (eligible=false o ambos null → no dibuja nada) → «Compartir» → SharePage (mismo camino)

 ADMIN  Comunicaciones › Ajustes › «Compartir: grupo de prueba»
   GET/PUT /api/admin/share/access → tenant_settings (share.open_to_all, share.test_group)
   Al ENCENDER «abrir a todos»: achievements.launch_date = hoy (D-16)
```

### Recommended Project Structure
```
el-templo-api/src/modules/share/
├── access.ts            # NUEVO liviano: readShareAccess / isShareEnabledFor / writeShareAccess
├── period-piece.ts      # NUEVO: lastClosedWeekRef/MonthRef, registerPeriodPieces(), buildPeriodContent
├── period-splash.ts     # NUEVO: proveedor de aviso semana/mes (importado desde prompt-service)
├── period-rules.ts      # + PERIOD_MIN_SESSIONS, funciones puras de «último cerrado» y vigencia
├── piece-kinds.ts       # + llamar registerPeriodPieces() al pie (igual que year/achievement)
├── splash-providers.ts  # + resolveSplashPieces (lista)
├── service.ts           # + corte por acceso en getShareContext/recordShareEvent (invite exento)
├── routes.ts            # + GET /period; cortes en /year y /achievements
└── admin-routes.ts      # + GET/PUT /access

el-templo-app/src/modules/share/
├── components/ShareSplashBatch.vue   # NUEVO presentacional de la tanda
├── utils/splash-batch.ts             # NUEVO lógica pura (índice, arrastre, sacar el compartido)
└── components/AgoraPeriodCard.vue    # (en modules/agora/components/)
el-templo-admin/src/components/comunicaciones/AjustesCompartir.vue  # NUEVO
```

### Pattern 1: Pieza registrada con `validateRef` estricto (Q1)
**What:** `week` y `month` se registran en un archivo propio, llamado al pie de `piece-kinds.ts` para evitar ciclos (igual que `registerYearPiece()` y `registerAchievementPiece()`).
**Why estricto:** el modelo actual aceptaría cualquier lunes o mes, y como el +2 se da una vez por `(user, kind, ref)`, un alumno podría cobrar Aura por todo su historial. Solo vale la **última semana cerrada** y el **último mes cerrado** de la sede, con sesiones ≥ mínimo.
```typescript
// share/period-rules.ts (puras, sin base)
export const PERIOD_MIN_SESSIONS = { week: 2, month: 4 } as const;
export function lastClosedWeekRef(today: string): string {
  return shiftDate(mondayOf(today), -7).replace(/-/g, "");        // lunes YYYYMMDD
}
export function lastClosedMonthRef(today: string): string {       // YYYYMM del mes anterior
  const [y, m] = today.split("-").map(Number);
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return `${prev.y}${String(prev.m).padStart(2, "0")}`;
}
export function monthNoticeIsOpen(today: string): boolean {       // D-02: del 1 al 10 inclusive
  return Number(today.slice(8, 10)) <= 10;
}
```
```typescript
// share/period-piece.ts (esqueleto)
export function registerPeriodPieces(): void {
  for (const kind of ["week", "month"] as const) {
    registerPieceKind({
      kind,
      auraAmount: SHARE_PIECE_AURA[kind],
      ledgerDescription: kind === "week" ? "Compartiste tu semana" : "Compartiste tu mes",
      validateRef: async (db, ctx, userId, ref) =>
        isShareablePeriodRef(db, ctx, userId, kind, ref), // today = branchToday del alumno
    });
  }
}
```
El conteo de sesiones del `validateRef` usa `COUNT(DISTINCT date)` liviano sobre la ventana con `tenantWhere` (no `loadPeriodFacts` completo). Borde: el alumno deja la pantalla abierta pasado el lunes 00:00 y toca «Compartir» → 400 (la semana ya no es la última cerrada). Anotarlo como supuesto del UAT y manejarlo en la app con un mensaje corto (sin Aura, sin romper).

### Pattern 2: Ruta `GET /api/members/share/period`
Respuesta (todo campo declarado en `share/schemas.ts`; Fastify descarta lo no declarado):
```
{ eligible: boolean, today: 'YYYY-MM-DD',
  week:  { ref, start, end, shared, content: PieceContent } | null,
  month: { ref, start, end, shared, content: PieceContent } | null }
```
`content` lo arma una función única `buildPeriodContent` (kicker, hero con `value` numérico = sesiones, hasta 4 ejercicios, `messageLead` «Mirá mi semana/mes en El Templo.») que usan **la ruta y el proveedor del aviso** (DRY). `shared` sale de `share_pieces.first_shared_at`. `eligible:false` (menor, no alumno o fuera del grupo de prueba) devuelve `week:null, month:null`. Rate limit propio `sharePeriod` en `shared/rate-limits.ts` (junto a `shareYear`/`shareAchievements`), `assertTenant(request.scope, 'share.member.period')`, entrada nueva en `test/tenant-manifest.ts`.

### Pattern 3: Grupo de prueba en `tenant_settings` (Q4)
Dos claves por gimnasio: `share.open_to_all` (`'1'`/`'0'`) y `share.test_group` (JSON de ids numéricos, cabe en `setting_value text`). Módulo liviano `share/access.ts`: `readShareAccess(db, ctx)` hace UNA consulta `inArray(settingKey, [...])` con `tenantWhere`. **Fail-closed:** sin filas = prueba activa con lista vacía = nadie comparte. Puntos de corte:

| Lugar | Comportamiento si NO tiene acceso |
|-------|-----------------------------------|
| `getShareContext` (piece distinta de invite) | igual que un menor (no elegible) |
| `getShareContext` con `piece === null` (invitación) y `recordShareEvent` con `kind === 'invite'` | **pasan siempre** (D-14) |
| `recordShareEvent` (kinds ≠ invite) | rechazado como un menor |
| `GET /year` | `{eligible:false}` |
| `GET /achievements` | `canShare:false` + `withoutSharing` (ven monedas, D-13) |
| `GET /period` | `{eligible:false}` |
| `resolveSplashPieces` | corta tras 1 consulta (más barato que hoy para los que no son de prueba) |

Admin: `GET /api/admin/share/access` → `{open, members:[{id,firstName,lastName,dni}]}`; `PUT` con `{open?: boolean, userIds?: number[]}` valida que los ids sean alumnos del gimnasio con `tenantWhere` (tope razonable, p. ej. 200), solo `ADMIN_ROLES`.

**D-16 (hallazgo):** al ENCENDER el interruptor se fija `achievements.launch_date` a «hoy» (el más temprano entre sedes, `launchDateOf`) con escritura forzada (función nueva `setAchievementsLaunchDate`; hoy `ensureAchievementsLaunchDate` solo escribe si no existe y el tick de `runOlimpoPodiumClose` es el único escritor). Además `isNew` de los podios en `achievement-rules.ts` hoy es `launched && fact.start === lastClosedStarts[kind]`; hay que sumar `&& fact.end >= launch` para que un podio ganado antes de abrir no avise, y editar `share-achievement-rules.test.ts`. Apagar el interruptor no restaura la fecha (supuesto 5).

### Pattern 4: Avisos en lista (Q2)
Nuevo `resolveSplashPieces` (lista) conviviendo con la lógica actual de `pickSplashCandidate`. Los proveedores pasan a poder devolver `SplashPiece | SplashPiece[] | null`; `achievement-splash.ts` devuelve **toda** la lista de `pendingAchievementNotices` (hoy toma solo `[0]`). El año pendiente va solo: si hay año, la lista es `[year]` y lo demás queda pendiente para la próxima apertura (al cerrar solo el año se marca presentado).

**Contrato propuesto de la respuesta:**
```
prompt: { kind: 'share_piece', piece: SplashPiece, pieces: SplashPiece[] }   // piece === pieces[0]
```
- `promptResponseSchema` declara `pieces` (extraer el schema de pieza a una constante y reusarlo). `promptQuerySchema` no cambia (`pieces=1`; el test (10) exige que `pieces=2` dé 400).
- App nueva: `pieces ?? [piece]` (compatible con una API vieja que no manda `pieces`). App vieja o intermedia: ignora `pieces` y muestra `piece`.
- `PIECE_PERIOD_RANK`/`pickSplashCandidate` pueden quedar para el año-solo o simplificarse; ajustar `share-splash-providers.test.ts` y los casos (5) y (13) de `splash-prompt.test.ts`.

### Anti-Patterns to Avoid
- **Medir layout desde JS** (bucle WebKit): carrusel con `transform: translateX(calc(-N*100% + dx px))` y umbral `SWIPE_MIN_PX = 40` copiado de `NovedadesCard.vue`.
- **Llamar `loadPeriodFacts` en el corte barato del aviso:** corre en CADA apertura; leer primero `share_pieces` de los 2 refs candidatos y el conteo de sesiones, y calcular los hechos completos solo si el aviso está pendiente.
- **Importar `prompt-service`/`olimpo-*`/`notifications` desde módulos livianos** del share: rompe el gate `share-achievement-imports`; un ciclo no da error, deja los proveedores en `undefined`.
- **Reusar `GET /progression/weekly-summary` como base** (usa la hora UTC del servidor, no la de la sede).

## Don't Hand-Roll

| Problema | No construir | Usar | Por qué |
|----------|--------------|------|---------|
| Ventana de semana/mes y hechos | Otro cálculo de fechas | `weekWindowOf`, `monthWindowOf`, `buildPeriodFacts`, `loadPeriodFacts` | Ya implementan 225.1 D-17/D-18 y las 4 líneas «+ DE N» |
| Aura por compartir | Escribir en el libro desde la ruta nueva | `recordShareEvent` | Transacción con `FOR UPDATE` + UNIQUE del libro: una vez por `(user, kind, ref)` |
| Fecha local de la sede | `new Date()` UTC | `branchToday` (`year-summary.ts`) / `todayInTz` | Auckland ≠ Buenos Aires los domingos; el lunes y el día 1/10/11 son los bordes |
| Marcar «presentado» | Una tabla/columna nueva | `share_pieces.first_presented_at` | Ya hay UNIQUE y eventos `presented` |
| Ajuste por gimnasio | Tabla nueva | `tenant_settings` (patrón `gift-settings.ts`) | Sin migración ni conteos de tenancy |
| Buscador de alumnos en admin | Otro autocompletar | El de `DarAuraCard.vue` (`membersApi.searchMembers`, mínimo 2 letras, `input-debounce=300`) | Ya resuelto; **no** filtrar por `status === 'activo'` para el grupo de prueba |
| Composición de la imagen del aviso | Un componente de imagen por tipo | El camino genérico de `SharePieceSplash.vue` (`buildImage`) | La app ya compone semana/mes con `pieceCardOf`/`periodCard` |

**Key insight:** la fase es de cableado, no de cálculo. Cada vez que el plan quiera «calcular» algo de semana/mes, el cálculo ya está en `share/period-*.ts`.

## Runtime State Inventory

La fase no es rename/refactor/migración de datos, pero sí **borra** funciones. Para el push del sábado y «Tus sesiones»:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Notificaciones `weekly_summary` ya enviadas viven en la bandeja de los alumnos (tabla de notificaciones). `tenant_settings` no tiene claves de esta fase hoy | Ninguna migración: las filas viejas siguen siendo legibles; si se borra la plantilla `weekly_summary`, verificar que la bandeja no la requiera para renderizar el historial (ver Q6) |
| Live service config | Ninguna (el cron vive en código, no en un panel externo) | Ninguna |
| OS-registered state | Ninguna: `node-cron` dentro del proceso de la API | Ninguna; el reinicio del servicio aplica el cambio |
| Secrets/env vars | Ninguna variable nueva ni borrada | Ninguna (no hay `.env.example` que tocar) |
| Build artifacts | App: `WeekStrip.vue` y funciones huérfanas de `check-in-summary.ts` | Borrado de código; sin artefactos instalados |

## Common Pitfalls

### Pitfall 1: Registros duplicados de `week`/`month` en los tests
**What goes wrong:** al registrar los tipos reales, `registerFakeWeek`/`registerFakeMonthOwnedBy` (`test/share/_helpers.ts:179-206`) y el `provide()` de `splash-prompt.test.ts:182-196` lanzan «ya registrado». Afecta `context.test.ts:314`, `events.test.ts:148,400`, `splash-prompt.test.ts`, y los unit `share-piece-kinds.test.ts` (~66-70 afirma «week y month no están registrados»; ~175-200 registra y quita `week`/`month`; `SHARE_PIECE_AURA toEqual`) y `share-splash-providers.test.ts:96-104`.
**How to avoid:** agregar hooks de override solo para tests (`overridePieceKindForTest`, `overrideSplashProviderForTest`) o reescribir los helpers con refs reales y sesiones sembradas. Decidirlo en el plan 02 (piezas) y no dejarlo para después.
**Warning signs:** `Error: piece kind already registered` en CI.

### Pitfall 2: Default cerrado del grupo de prueba rompe los tests de 223-226
**What goes wrong:** con acceso cerrado por defecto, todo test de integración que ejercita compartir da «no elegible».
**How to avoid:** fixture `test/fixtures/share-access.ts` modelada en `comienzo-desde.ts` (guarda y restaura; `tenant_settings` NO se limpia entre tests), llamada en el `beforeAll` de `test/share/{context,events,year,year-events,achievements,achievement-events,achievement-splash,splash-prompt}.test.ts`. Revisar también `communications/prompt-endpoint.test.ts` y `tenancy/iso-03-communications.test.ts` (según grep no usan share). Todo en el MISMO plan que cierra el acceso.

### Pitfall 3: Tests de «fuente» aferrados a la estructura
**What goes wrong:** `share-splash-source.test.ts`, `hazana-splash-source.test.ts`, `mis-hazanas-source.test.ts`, `demo-*-source`, `piece-cleanup-source`, `year-layout` y 2×`mi-2026-demo` leen archivos como texto y cuentan comentarios, `markPresented` una vez, `omit`, ramas year/achievement.
**How to avoid:** cada plan que toca esos archivos lista en sus `files_modified` el test de fuente que corresponde y lo edita en el mismo commit. La foto dorada del año (`year-layout-golden`) **nunca se actualiza con `-u`**.

### Pitfall 4: Gate de imports livianos
**What goes wrong:** `test/unit/share-achievement-imports.test.ts` (`LIGHT_ENTRIES`, `SHARE_ENTRIES`) exige que los módulos nuevos se sumen a la lista y no importen `olimpo-push`, `olimpo-service`, `olimpo-podiums`, `notifications`, `communications`, `prompt-service`, `photo-reencode`.
**How to avoid:** `access.ts` y `period-rules.ts` van a `LIGHT_ENTRIES`; `period-piece.ts` y `period-splash.ts` a `SHARE_ENTRIES`; `period-splash.ts` se importa **solo** desde `prompt-service.ts`.

### Pitfall 5: Schemas de respuesta cerrados
**What goes wrong:** un campo nuevo no declarado se descarta en silencio (`pieces` en `promptResponseSchema`, `week`/`month` en `/period`, `auraMonthlyCap` en `stretchTodayResponse`, los campos de `/admin/share/access`).
**How to avoid:** cada plan que agrega un campo lo declara y tiene un test de integración que lo lee de la respuesta.

### Pitfall 6: Fechas fijas y bordes de calendario en tests
**What goes wrong:** lunes (cambia la semana), día 1 (cambia el mes), día 10/11 (vence el aviso del mes) y 29 de febrero rompen tests con fecha fija; UTC vs `todayInTz(sede)` rompe de noche.
**How to avoid:** `now`/`today` inyectables en las funciones puras; los integration usan fechas relativas a `todayInTz(sede)`; casos explícitos para día 10 y día 11 y para el lunes.

### Pitfall 7: `presented` en lote y límite de tasa
**What goes wrong:** al cerrar la tanda la app manda un `presented` por pieza (≤5); `shareEventsPerUser` es 30/min y cada evento corre `validateRef` (el de hazañas llama `loadAchievementFacts`). Hay que contemplar que `validateRef` de una hazaña ya vencida devuelve 400 (el alumno compartió o cambió algo en el medio).
**How to avoid:** `Promise.allSettled`, no frenar la tanda por un fallo, y no reintentar un 400. El `sendPresented` actual reintenta 3 veces: reutilizarlo pieza a pieza.

### Pitfall 8: Semana o mes que se vence con la pantalla abierta
**What goes wrong:** el alumno ve el aviso el domingo a las 23:59, toca compartir pasado el lunes: la semana ya no es «la última cerrada» → 400.
**How to avoid:** mensaje corto y reabrir/recargar la tarjeta; anotarlo en el UAT (es consecuencia de la validación estricta).

### Pitfall 9: Brecha 180/300 s del estiramiento
**What goes wrong:** al desplegar la API con 300 s, las apps viejas siguen diciendo «Con 3 minutos sumás AURA» y el alumno que llega a 3:00 no recibe Aura.
**How to avoid:** desplegar API y app juntas en lo posible; anotar para Franco la ventana hasta que la app nueva esté en las tiendas. D-18 pide los dos lados «a la vez»: como el milestone no se pushea hasta estar completo, el riesgo existe solo en el momento del deploy.

### Pitfall 10: Mi Templo y `useWeekData`
**What goes wrong:** borrar `useWeekData` entero rompe `todayRouteName`/`nextRouteName` (los alimenta `weekSessions`). Quedan sin uso `completedDates`, `weekLoaded`, `weekHasData` (solo para WeekStrip y los slots).
**How to avoid:** borrar solo lo huérfano; mantener `weekStartsFor` (se usa ~línea 497). `sessionsThisWeek` de `stats` (`TrainingStats.vue`, `SessionSummaryPage.vue`) es OTRO campo y se queda.

### Pitfall 11: `PushPermissionDialog` coincide con la tanda
No pasa por la cola de avisos; en el primer arranque puede superponerse a la tanda (hueco ya anotado en la 223). Anotarlo en el UAT; no resolver en esta fase.

### Pitfall 12: Entorno local
Sin `sharp` ni `@fastify/rate-limit` en local: los tests que los importan solo corren en CI. `tsc` de los tests de la API: `NODE_OPTIONS=--max-old-space-size=8192 node_modules/.bin/tsc -p tsconfig.test-check.json`. Nunca hardcodear ids de `users` en tests.

## Code Examples

### Estiramiento: constante y vista (Q7)
```typescript
// sessions/stretch-service.ts
export const STRETCH_AURA_MIN_SECONDS = 300;   // antes 180 (D-18)
// StretchTodayView suma: auraMonthlyCap: number; auraMonthlyCapReached: boolean
// y se declaran en sessions/stretch-schemas.ts stretchTodayResponse (schema cerrado)
```
```typescript
// app: modules/training/utils/stretchSession.ts
export const STRETCH_AURA_SECONDS = 300
// textos de StretchPlayer.vue: 'Con 5 minutos sumás AURA' · 'Todavía no llegaste a los 5 minutos'
// con el tope alcanzado: 'Este mes ya sumaste AURA en 10 estiramientos' (el 10 viene del servidor)
```
Los tests `stretch-complete.test.ts` que usan `avanzar(4 * MIN)` para dar Aura (líneas ~334, 393, 460, 485, 565, 597, 729, 816, 835) deben derivarse de la constante (5-6 min); el caso (d) 180/179 s (~423-450) pasa a 300/299; `expect(res.body.minutes).toBe(4)` (~344) se ajusta; revisar `stretch-today.test.ts`. Rutinas ≥ 320 s (`STRETCH_MIN_SECONDS = 300` en `stretch-selection.ts:31`) alcanzan para llegar a 300 s. Comentarios con «3 minutos» en `stretch-service.ts:22` y `aura/types.ts:19`.

### Fixture de acceso para tests (Pitfall 2)
```typescript
// test/fixtures/share-access.ts  (modelo: comienzo-desde.ts)
export async function openShareAccess(db: DbInstance, ctx: TenantCtx): Promise<() => Promise<void>> {
  const prev = await readRawShareSettings(db, ctx);          // guardar lo que había
  await writeShareAccess(db, ctx, { open: true });
  return async () => restoreRawShareSettings(db, ctx, prev); // afterAll
}
```

### Tanda en la app (lógica pura testeable)
```typescript
// modules/share/utils/splash-batch.ts
export const SWIPE_MIN_PX = 40
export function nextIndex(index: number, dx: number, count: number): number {
  if (dx <= -SWIPE_MIN_PX) return Math.min(index + 1, count - 1)
  if (dx >= SWIPE_MIN_PX) return Math.max(index - 1, 0)
  return index
}
// translateX(calc(-N*100% + dx px)) en el CSS, sin leer layout
```

## State of the Art

| Antes | Ahora (227) | Cambio | Impacto |
|-------|-------------|--------|---------|
| Aviso de UNA pieza (`pickSplashCandidate`) | Lista ordenada (`pieces`) | 227 | `HazanaSplash.vue` se adapta (sin fondo ni × propios; botón 50 px dentro de la tanda) |
| Compartir abierto a todos (225 D-17) | Grupo de prueba cerrado por defecto | 227 | Fixture de tests y apertura en 8 archivos |
| Push del sábado 15:00 sin datos | Sin push | 227 | Se borra `runWeeklySummaryForTz` y el cron `"0 15 * * 6"` |
| «Tus sesiones» en Mi Templo | Nada en su lugar | 227 | Se borra `WeekStrip.vue` y sus slots |
| Estiramiento suma Aura desde 3 min | Desde 5 min | 227 | Servidor y app a la vez |

**Deprecated/outdated:**
- `GET /progression/weekly-summary`: ningún componente de la app lo consume (solo `useProgressionApi.fetchWeeklySummary` y `progressionStore.weeklySummary`, sin llamadas desde páginas; verificado por grep en app, admin y web). Borrarlo baja `ENTRADAS_BASELINE` en 1. Opción conservadora: dejarlo y anotar la deuda (ver Open Questions).
- Criterio 3 del ROADMAP y `MILESTONE.md` línea 22 (minutos y zonas): reemplazados por las piezas de la 225.1.

## Mi Templo, push del sábado y estiramiento: detalle para el plan

**Q5 — Mi Templo (D-12).** Borrar: `WeekStrip.vue`; bloque `CardSkeleton slots.weekStrip` (~113-130), `WEEKSTRIP_SKELETON_PX = 144` (~324), import (~249), comentarios de cabecera (líneas 8 y 240 «Tus sesiones», ~143 `Mi2026Entry` «va debajo de Tus sesiones»); input `week: {loaded, ok, hasData}` (~709) y `weekLoading` (~659); `weekStrip` en `MI_TEMPLO_CARD_KEYS`, input `week`, `weekHas`, slot `weekStrip` y `records.weekStrip` de `utils/mi-templo-slots.ts`; `weekStrip` en `CardKey` y `CARD_KEYS` de `composables/useCardHadContentStorage.ts`; en `utils/check-in-summary.ts` las huérfanas `weekDots`, `sessionsThisWeek`, `dotAriaLabel`, `sessionsTotalCaption`. Tests a editar: `mi-templo-slots.test.ts` (~180, 346-404, 492, 509), `check-in-summary.test.ts` (imports 5-8 y describes 62-137), `useCardHadContentStorage.test.ts:101`, `pages/__tests__/mi-2026-entry-source.test.ts:101` («va después de Tus sesiones y antes de Mi Árbol»), posiblemente `mi-templo-comienzo-source.test.ts`.

**Q6 — Push del sábado (D-03).** Borrar el cron `"0 15 * * 6"` dentro del loop por timezone de `jobs/notification-cron.ts` (~1107-1148) y `runWeeklySummaryForTz`/`runWeeklySummaryForTenantTz` (~465/~490), más los comentarios de cabecera (línea 4 y ~309). **Recomendación: borrar el envío (no dejarlo apagado)**: código muerto con `forEachActiveTenant` confunde al gate `con-04-crons-per-tenant.test.ts`, cuya lista `JOBS_ESPERADOS` es por archivo (`notification-cron.ts` sigue existiendo, no cambia). La plantilla `weekly_summary` (`notifications/types.ts:216`) la usan `test/notifications.test.ts:692` y `test/notifications/inbox-queue.test.ts:293`: si se borra la plantilla hay que reescribir esos dos tests; recomendación: **dejar la plantilla** (los avisos viejos de la bandeja la necesitan para mostrarse) y borrar solo el envío, anotándolo. Textos de la app a revisar: `utils/notification-categories.ts:19` («Recordatorios de check-in, resumen semanal») y `PermissionBanner.vue:6` («…no perderte tu resumen semanal»): sacar la mención del resumen semanal.

**Q7 — Estiramiento.** Ver ejemplos de código. Archivos de la app: `modules/training/utils/stretchSession.ts` (`STRETCH_AURA_SECONDS = 180`, `STRETCH_AURA_MARGIN_SECONDS = 2`, `stretchAuraReady`) y su test, `StretchPlayer.vue` (~122-126, ~224, comentario ~298), `stores/useStretchStore.ts`, `modules/training/types/stretch.ts`, `stores/__tests__/stretch-store.test.ts`. Con el tope alcanzado, el reproductor no muestra «Ya sumás AURA al terminar» y la confirmación de terminar no promete Aura.

**Q8 — Migraciones.** Ninguna necesaria. Verificado: origin/master y origin/staging terminan en 0382, esta rama en 0387 (`0387_olimpo_podiums.sql`), ningún otro worktree ni ref tiene 0383+. Si el planificador igual quisiera una, la libre es **0388** (recomprobar con `git fetch` + `git ls-tree` al planificar). La memoria del usuario anota que la 0388+ la reserva «estiramiento»: no hace falta porque el estiramiento no cambia de esquema.

**Tenancy sin tabla nueva:** los conteos `GYM_OWNED_TABLES.length` = 149 y `schemaTables.size` = 154 no cambian. `ENTRADAS_BASELINE` pasa de **658 a 661** (`GET /api/members/share/period`, `GET /api/admin/share/access`, `PUT /api/admin/share/access`; −1 si se borra `weekly-summary`); editar `test/tenancy/iso-01-manifiesto.test.ts:565` (y el título del `it` línea 708) con su comentario fechado, y las entradas en `test/tenant-manifest.ts` (vecinas ~1302-1311 y ~2235-2237).

## Assumptions Log

> Todo lo de acá es lo que el CONTEXT no fija. Va al UAT con la recomendación; ninguno es una decisión de producto tomada.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Estado inicial del grupo de prueba = cerrado (nadie comparte hasta que Franco elija) [ASSUMED] | Q4 | Si Franco esperaba que arranque abierto, el primer deploy esconde compartir a todos |
| A2 | `validateRef` acepta SOLO la última semana y el último mes cerrados [ASSUMED] | Q1 | Si Franco quiere compartir semanas viejas desde algún lado, habría que ampliar |
| A3 | Con el año pendiente, la tanda muestra solo el año y lo demás queda para la próxima apertura [ASSUMED, sale de «El resumen del año va solo»] | Q2 | Se pierde una apertura de hazañas, vencen podios |
| A4 | Al encender «abrir a todos», `achievements.launch_date` pasa a «hoy» (D-16) y apagar no la restaura [ASSUMED] | Q4 | Hazañas ganadas antes de la prueba avisarían de golpe |
| A5 | La cuenta de revisión de Apple/Google tiene que estar en el grupo de prueba (supuesto 6) | Q4 | Los revisores no ven lo que se les describe |
| A6 | Los de prueba se eligen solo entre alumnos; staff no puede compartir (supuesto 7) | Q4 | Franco no podría probar con una cuenta de staff |
| A7 | El tope de 10 del estiramiento se lee del servidor (`auraMonthlyCap`) y no se duplica en la app [ASSUMED] | Q7 | Si cambia el tope, la app queda desfasada |
| A8 | Dejar la plantilla `weekly_summary` y borrar solo el envío [ASSUMED] | Q6 | Si Franco prefiere limpieza total, hay que reescribir 2 tests |
| A9 | Dejar `GET /progression/weekly-summary` (no borrarla) salvo que Franco pida limpieza [ASSUMED] | Deprecated | Deuda anotada; si se borra, −1 en el baseline y borrar test y schema |
| A10 | El aviso del mes mira el día de la fecha local de la sede del alumno (`branchToday`) [ASSUMED] | Q1 | Alumnos de otra zona horaria verían el aviso un día más o menos |
| A11 | Una semana que se vence con la pantalla abierta da 400 al compartir y se informa con un mensaje corto [ASSUMED] | Pitfall 8 | UX confusa en un borde raro |
| A12 | Textos de la tarjeta, de la tanda y del admin con el vocabulario de las fases anteriores («sesión», «squats», nunca «clase» ni «ranking») [ASSUMED] | UI-SPEC | Franco los ajusta en el UAT |

**Supuestos del CONTEXT (1-9)** siguen vigentes y se llevan al UAT tal cual. El 9 (mes vencido + semana vigente → solo semana) lo cumple el proveedor por construcción.

## Open Questions

1. **¿Se borra `GET /progression/weekly-summary`?**
   - Sabemos: ningún componente lo llama; usa UTC del servidor.
   - No está claro: si Franco quiere limpieza ahora.
   - Recomendación: dejarlo (A9). Borrarlo es un commit chico e independiente si se pide (manifiesto −1, test, schema).

2. **¿Qué pasa con la plantilla `weekly_summary`?** Recomendación A8: dejarla, borrar solo el envío.

3. **¿Estado inicial del grupo de prueba?** Recomendación A1: cerrado. Confirmar con Franco antes del deploy.

4. **Forma exacta de `PieceContent` y `SplashPiece`** (`share/types.ts`): el planificador debe leerla antes de fijar el schema de `/period` y el del aviso; este documento asume que `PieceContent` ya lleva `hero.value` numérico y `exercises`, como lo consume `pieceCardOf` en la app.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node + `node_modules` del worktree | tipos, lint, unit | ✓ | — | — |
| `vitest` unit (API y app) | verificación local | ✓ | — | — |
| `tsc` / `vue-tsc` (`.docs/tools/check.sh`) | tipos con base (api 5, app 8, admin 43) | ✓ (`vue-tsc` desde el checkout principal) | — | — |
| MySQL local | tests de integración | ✗ | — | Se escriben y corren solo en CI (lo informa Franco) |
| `sharp`, `@fastify/rate-limit` | tests que los importan | ✗ local | — | CI |
| Chrome de Windows (`/mnt/c/Program Files/Google/Chrome/Application/chrome.exe`) | capturas | ✓ | — | — |
| Servidor `quasar dev` | capturas (puerto de la fase) | ✓ | — | — |

**Missing dependencies with no fallback:** ninguna.
**Missing dependencies with fallback:** MySQL local, `sharp`, `@fastify/rate-limit` → CI.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (API unit sin base; API integración contra MySQL `eltemplo_test` SOLO en CI; app `environment: node` sin `@vue/test-utils`; los «tests de fuente» leen los archivos como texto) |
| Config file | `el-templo-api/vitest.config.unit.ts` (unit); config de integración de la API (CI); `el-templo-app/vitest.config.*` |
| Quick run command | API: `cd /home/franco/projects/et-compartir-logros/el-templo-api && timeout 300 node_modules/.bin/vitest run -c vitest.config.unit.ts <archivo>` · App: `cd /home/franco/projects/et-compartir-logros/el-templo-app && timeout 300 node_modules/.bin/vitest run <archivo>` |
| Full suite command | `bash /home/franco/projects/et-compartir-logros/.docs/tools/check.sh api\|app\|admin` (debe terminar en `nuevos 0`) + `cd el-templo-api && pnpm lint:tenant` + unit/app de la fase. Integración y tenancy: CI |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SM-01 | `lastClosedWeekRef/MonthRef`, mínimos 2/4, vigencia del mes (día 10 sí, 11 no), lunes y día 1 | unit (tdd) | `... vitest run -c vitest.config.unit.ts test/unit/share-period-rules.test.ts` | ❌ Wave 0 |
| SM-01 | `validateRef` estricto: ref viejo/futuro/1 sesión → 400; el +2 una sola vez; menor y de otro gimnasio rechazados | integración (CI) | `test/share/period-events.test.ts` (CI, no local) | ❌ Wave 0 |
| SM-01 | registro de `week`/`month` y `SHARE_PIECE_AURA` | unit | `... test/unit/share-piece-kinds.test.ts` | ✅ (se edita) |
| SM-02 | `/period` declara todos sus campos, sin ids ajenos; `eligible:false` para menor y para no-prueba; sin nada → `week/month:null`; segundo gimnasio | integración (CI) | `test/share/period.test.ts` (CI, no local) | ❌ Wave 0 |
| SM-02 | entradas de manifiesto y baseline 661 | lint + tenancy | `pnpm lint:tenant` (local) + `iso-01-manifiesto.test.ts` (CI) | ✅ (se edita) |
| SM-03 | proveedor semana/mes: pendiente, presentado no vuelve, compartido desde la tarjeta no avisa, mes vencido deja solo la semana, corte barato | unit (tdd) + integración (CI) | `... test/unit/share-period-splash.test.ts` · `test/share/period-splash.test.ts` (CI) | ❌ Wave 0 |
| SM-04 | `resolveSplashPieces`: año va solo; orden hazañas → mes → semana; contrato `piece`+`pieces`; `pieces=2` sigue en 400 | unit + integración (CI) | `... test/unit/share-splash-providers.test.ts` · `test/share/splash-prompt.test.ts` (CI) | ✅ (se editan) |
| SM-04 | lógica de la tanda: `nextIndex`, quitar el compartido, cerrar marca todos, sin medir layout | unit app + fuente | `cd el-templo-app && ... vitest run src/modules/share/__tests__/splash-batch.test.ts` | ❌ Wave 0 |
| SM-04 | `SharePieceSplash`/`HazanaSplash` adaptados | fuente | `... share-splash-source.test.ts hazana-splash-source.test.ts` | ✅ (se editan) |
| SM-05 | tarjeta de Ágora: no dibuja nada sin datos o con error; esqueleto solo si hubo tarjeta (`agoraResumen`); sin `v-html` | unit app + fuente | `... src/modules/agora/__tests__/agora-period-card-source.test.ts` · `useCardHadContentStorage.test.ts` | ❌ Wave 0 / ✅ |
| SM-06 | acceso: cerrado por defecto; lista; abierto; la invitación pasa siempre; cortes en context/events/year/achievements/period/splash; D-16 (podio anterior no avisa, `end >= launch`) | unit + integración (CI) | `... test/unit/share-access.test.ts` · `test/share/access.test.ts` (CI) · `share-achievement-rules.test.ts` | ❌ Wave 0 / ✅ |
| SM-06 | tests existentes de 223-226 abren el acceso con la fixture | integración (CI) | `test/fixtures/share-access.ts` | ❌ Wave 0 |
| SM-07 | rutas admin: solo `ADMIN_ROLES` (403 al resto), ids validados con `tenantWhere`, tope | integración (CI) | `test/share/admin-access.test.ts` (CI) | ❌ Wave 0 |
| SM-07 | bloque del admin: sin `v-html`, interruptor con confirmación, buscador sin filtro de status | fuente admin | `cd el-templo-admin && ... vitest run src/components/comunicaciones/__tests__/ajustes-compartir-source.test.ts` | ❌ Wave 0 |
| SM-08 | Mi Templo sin `weekStrip`: slots, `CardKey`, orden de bloques, `useWeekData` sigue alimentando rutas | unit app | `... mi-templo-slots.test.ts check-in-summary.test.ts useCardHadContentStorage.test.ts mi-2026-entry-source.test.ts` | ✅ (se editan) |
| SM-09 | sin cron del sábado; sigue existiendo `notification-cron.ts` en `JOBS_ESPERADOS`; textos sin «resumen semanal» | unit/fuente | `... test/unit/notification-cron-source.test.ts` (nuevo, afirma ausencia) + `con-04-crons-per-tenant.test.ts` (CI) | ❌ Wave 0 / ✅ |
| SM-10 | 300 s: 299 no suma, 300 sí; tope en la vista; textos con 5 minutos | integración (CI) + unit app | `test/sessions/stretch-complete.test.ts`, `stretch-today.test.ts` (CI) · `stretchSession.test.ts` (app) | ✅ (se editan) |
| SM-11 | 11 capturas del UI-SPEC existen y pesan más que el mínimo | script | `timeout 540 node .docs/tools/capturas-227.cjs` | ❌ Wave 0 |
| SM-12 | `227-UAT.md`: una pregunta por supuesto y por elección de diseño | comando | `grep -c` de los 9 supuestos + A1..A12 | ❌ Wave 0 |

### Sampling Rate
- **Después de cada commit de tarea:** el test nuevo o tocado + `check.sh` del componente + eslint/prettier de lo tocado (+ `pnpm lint:tenant` si toca consultas, rutas o manifiesto).
- **Después de cada plan (ola):** el orquestador corre `bash .docs/tools/check.sh api|app|admin` (según lo tocado), revisa worktree limpio (solo `STATE.md` modificado) y repite `grep -rn "ENTRADAS_BASELINE\|gymOwnedChecked\|MODULOS_DECLARADOS" el-templo-api/test`.
- **Antes de `/gsd:verify-work`:** último plan completo + CI verde de la API (lo informa Franco; no chequear GitHub).
- **Max feedback latency:** 300 segundos por comando.

### Wave 0 Gaps
- [ ] `test/fixtures/share-access.ts` y apertura en los 8 archivos de integración de share (con el plan de acceso, no después)
- [ ] `test/unit/share-period-rules.test.ts`, `share-period-splash.test.ts`, `share-access.test.ts`
- [ ] `test/share/{period,period-events,period-splash,access,admin-access}.test.ts` (escritos, corren en CI)
- [ ] hooks de override de tipo/proveedor para tests (o reescribir `_helpers.ts`)
- [ ] app: `splash-batch.test.ts`, `agora-period-card-source.test.ts`; admin: `ajustes-compartir-source.test.ts`
- [ ] `.docs/tools/capturas-227.cjs` y su `prompt-ejecutor-227.md`/`reglas-ejecutor-227.md` (copiar de 226)
- [ ] pantalla de prueba solo en desarrollo para la tanda y la tarjeta (`/compartir-demo` con `vista=tanda|tarjeta` o una ruta hermana, dentro de `import.meta.env.DEV`, con datos de mentira), más su test de fuente modelado en `demo-hazanas-source.test.ts`
- [ ] Framework: ya instalado, nada que instalar

**Capturas del UI-SPEC (D-19).** Las 11 salen de `capturas-226.cjs` adaptado: Chrome de Windows sin ventana, `quasar dev` como proceso hijo en un puerto propio, `--only=` para filtrar, apagado siempre (`OK-apagado`). El guion exacto lo fija el UI-SPEC; incluye: tanda con 1, 3 y 5 avisos; tanda con año solo; tarjeta de Ágora con semana, con mes, con ambos y sin datos (no aparece); control SEMANA|MES; Mi Templo sin «Tus sesiones»; bloque del admin; reproductor del estiramiento con 5 minutos y con tope. Anchos 320/360/390/430 para lo que se desarma en pantallas angostas.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (sin cambios) | `fastify.authenticate` ya aplicado |
| V3 Session Management | no | — |
| V4 Access Control | **sí** | `ADMIN_ROLES` en las rutas admin; el alumno sale de `request.user` (nunca de params/body); `resolveEligibleViewer` + acceso de prueba; `tenantWhere`/`assertTenant` en cada consulta |
| V5 Input Validation | **sí** | schemas Fastify (`userIds` enteros positivos con tope, `ref` formateado); `validateRef` en el servidor; ids de prueba validados contra alumnos del gimnasio |
| V6 Cryptography | no | — |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cobrar Aura por refs de semanas/meses viejos | Tampering / Elevation | `validateRef` estricto: solo la última cerrada con sesiones ≥ mínimo; +2 una vez por `(user,kind,ref)` en transacción |
| IDOR: ver o compartir datos de otro alumno | Info disclosure | Alumno del token; schema de respuesta sin ids ni nombres ajenos; segundo gimnasio con test |
| Ids de otro gimnasio en la lista de prueba | Tampering | `PUT /access` valida cada id con `tenantWhere`; solo alumnos |
| Que el grupo de prueba bloquee la invitación o abra de más | Tampering | Corte con `kind !== 'invite'`; fail-closed; test explícito de la invitación |
| XSS en nombres del admin o textos de la tanda | Tampering | Sin `v-html`, test de fuente; texto interpolado |
| Abuso de `POST /events` o de la ruta nueva | DoS | Rate limit propio `sharePeriod`, `shareEventsPerUser` 30/min; corte barato en el proveedor |
| Menores | Info disclosure | `resolveEligibleViewer` (adulto) en todos los cortes; igual que 223 D-20 |
| Fuga de configuración entre gimnasios | Info disclosure | `tenant_settings` con `tenantWhere`/`tenantValues`; único `(tenant_id, setting_key)` |

## Project Constraints (from CLAUDE.md)

- API: Pino (`request.log`, `app.log`), nunca `console.log`. Frontends: `createLogger()` de `src/utils/logger.ts`, nunca `console.*`.
- TypeScript sin `any`: `unknown` + type narrowing; `catch (err: unknown)` con `instanceof Error`.
- Rutas nuevas de la API con tests de integración en `el-templo-api/test/` (corren contra MySQL real, en CI; usar `test/helpers.ts`).
- Cambios de esquema por Drizzle + migración con el runner propio; **nunca** `drizzle-kit migrate` ni `db:push` (esta fase no migra).
- Variable de entorno nueva ⇒ actualizar `.env.example` (esta fase no agrega ninguna).
- Pre-commit Husky + lint-staged (Prettier); si falla, commit nuevo, no `--amend`.
- Patrones: Pinia composition API; composables exponen `cleanup()` y no usan `onUnmounted`; fachada para servicios complejos.
- Ejecución con `gsd-executor` en sonnet, planes secuenciales, tests solo en foreground con timeout amplio (PROHIBIDO `run_in_background` y loops con `pgrep`), sin docs commiteados en el checkout principal.
- Memoria del usuario: nunca instalar/actualizar deps sin preguntar; nunca `git add -A`/`git add .`; no correr tests de integración local (CI), typecheck sí; sedes por calle, nunca por zona; textos «sesión» (nunca «clase»), «squats», nunca «ranking»; sin fechas de estreno ni cronogramas; sin push (milestone completo); no editar `STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`; no tocar `/home/franco/projects/el-templo`; no hardcodear ids de `users` en tests.
- Tabla o ruta nueva dispara los gates de tenancy (`lint:tenant`, manifiesto, conteos): acá solo rutas (661).

## Orden sugerido de planes y riesgos

Los planes son chicos y verificables con unit + tipos + lint. El acceso va primero para que todo lo demás nazca respetándolo y los tests de 223-226 se abran una sola vez.

| # | Plan | Toca | Verificación local | Riesgo |
|---|------|------|--------------------|--------|
| 01 | Servidor: acceso/grupo de prueba (`access.ts`, cortes, rutas admin, fixture y apertura en los 8 tests, `setAchievementsLaunchDate`, regla de podio `end >= launch` D-16) | API | unit + check.sh api + lint:tenant | Alto: toca tests de 223-226; baseline +2 |
| 02 | Servidor: piezas `week`/`month` (reglas puras, `period-piece.ts`, `/period`, schemas, rate limit, manifiesto) + hooks de override de tests | API | unit + check.sh api + lint:tenant | Registros duplicados en tests |
| 03 | Servidor: avisos en lista (`period-splash.ts`, `resolveSplashPieces`, `achievement-splash` lista, contrato `pieces`, schemas, gate de imports) | API | unit + check.sh api | Ciclo de imports; tests de `splash-prompt` |
| 04 | Servidor: estiramiento 300 + `auraMonthlyCap` + tests | API | unit + check.sh api | Brecha 180/300 con apps viejas |
| 05 | Servidor: quitar el push del sábado (+ decisión `weekly-summary`/plantilla) | API + textos app | unit + fuente | Tests de la plantilla |
| 06 | App: contrato de avisos + lógica pura de la tanda + componente + adaptar `HazanaSplash`/`SharePieceSplash` + demo en DEV | App | vitest app + check.sh app | Tests de fuente aferrados; rate limit de `presented` |
| 07 | App: tarjeta de Ágora + store + `CardKey` `agoraResumen` | App | vitest + check.sh app | Medir layout (prohibido); esqueleto |
| 08 | App: Mi Templo sin «Tus sesiones» | App | vitest + check.sh app | `useWeekData` mal borrado |
| 09 | App: estiramiento (5 min, tope, textos) | App | vitest + check.sh app | Textos y ventana de apps viejas |
| 10 | Admin: bloque «Compartir: grupo de prueba» | Admin | vitest admin + check.sh admin | Buscador filtrando `activo` por copia |
| 11 | Capturas (11 del UI-SPEC + demos) | `.docs/` | script, `OK-apagado` | Servidor dev colgado: apagar siempre |
| 12 | Verificación + `227-UAT.md` (supuestos A1..A12 y 9 del CONTEXT, 12 elecciones de diseño) | `.planning/` | greps de preguntas | — |

**Lecciones heredadas de la 226 para los prompts de los ejecutores** (`.docs/tools/prompt-ejecutor-226.md`, `reglas-ejecutor-226.md`): un test de fuente cuenta también los comentarios (un comentario con el literal del grep rompe el `<automated>`); `fakeDb` unitario no evalúa `where`; `vi.resetModules` no reinicia `importOriginal`; `check.sh app` no tipa plantillas `.vue` (queda para CI/UAT); `sharp` falta local; bajar `ENTRADAS_BASELINE` solo si se borra una ruta.

## Sources

### Primary (HIGH confidence) — código de la rama `feat/compartir-logros` (HEAD `91b6e1271`)
- `el-templo-api/src/modules/share/`: `piece-kinds.ts`, `types.ts`, `period-rules.ts`, `period-summary.ts`, `session-rows.ts`, `splash-providers.ts`, `year-splash.ts`, `achievement-splash.ts`, `achievement-piece.ts`, `achievement-launch.ts`, `achievement-summary.ts`, `achievement-rules.ts`, `year-piece.ts`, `year-summary.ts`, `service.ts`, `routes.ts`, `schemas.ts`, `admin-routes.ts`
- `el-templo-api/src/modules/communications/prompt-service.ts`, `schemas.ts`, `routes.ts:402-424`
- `el-templo-api/src/modules/sessions/stretch-service.ts`, `stretch-schemas.ts`, `stretch-selection.ts`
- `el-templo-api/src/jobs/notification-cron.ts`, `modules/notifications/types.ts`
- `el-templo-api/test/tenancy/iso-01-manifiesto.test.ts`, `con-04-crons-per-tenant.test.ts`, `test/tenant-manifest.ts`, `test/share/_helpers.ts`, `test/unit/share-*.test.ts`, `test/sessions/stretch-*.test.ts`
- `el-templo-app/src/` (avisos, `SharePieceSplash.vue`, `HazanaSplash.vue`, `SharePage.vue`, `AgoraPage.vue`, `MiTemplo.vue`, `mi-templo-slots.ts`, `check-in-summary.ts`, `StretchPlayer.vue`, `stretchSession.ts`, `useCardHadContentStorage`, `NovedadesCard.vue`)
- `el-templo-admin/src/components/comunicaciones/AjustesDialog.vue`, `AjustesInstagram.vue`, `components/comunidad/DarAuraCard.vue`, `composables/useShareSettingsApi.ts`, `useMembersApi.ts`
- Git: `git ls-tree`/`git log` sobre `origin/master` y `origin/staging` (ambos `62c9390d6`) para migraciones y para confirmar que las apps de tiendas no mandan `pieces=1`
- `.planning/phases/227-*/227-CONTEXT.md`, `227-UI-SPEC.md`; `226-RESEARCH.md`, `226-VALIDATION.md`, `226-VERIFICATION.md` y SUMMARYs 03, 05-08, 11, 14, 15, 18; `.docs/tools/*226*`

### Secondary / Tertiary
- Ninguna fuente externa: no hay librerías nuevas ni APIs de terceros. No se usó web ni Context7.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, no cambia; todo es código del repo.
- Architecture: HIGH para piezas, avisos, rutas y grupo de prueba (código leído); MEDIUM para la forma exacta de `PieceContent`/`SplashPiece` y para el detalle visual (lo fija el UI-SPEC y se mira en el UAT).
- Pitfalls: HIGH, salen de tests y gates reales; sin ejecutarlos (no hay MySQL local y la integración corre solo en CI).

**Research date:** 2026-12-11
**Valid until:** hasta que la 226 o una rama nueva cambie `share/` o los avisos (releer `git log -- el-templo-api/src/modules/share` al planificar); recomprobar el número de migración libre antes de usarlo.
