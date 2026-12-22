---
phase: 230-medicion-de-comunidad
reviewed: 2026-12-21T00:00:00Z
depth: standard
files_reviewed: 15
files_reviewed_list:
  - el-templo-api/src/db/schema/community-usage-days.ts
  - el-templo-api/src/db/schema/index.ts
  - el-templo-api/src/db/migrations/0395_community_usage_days.sql
  - el-templo-api/src/db/tenant-tables.ts
  - el-templo-api/src/modules/community-usage/events.ts
  - el-templo-api/src/modules/community-usage/record-use.ts
  - el-templo-api/src/modules/encuentros/encuentro-open.ts
  - el-templo-api/src/modules/encuentros/member-routes.ts
  - el-templo-api/src/modules/encuentros/signup-service.ts
  - el-templo-api/src/modules/aura/olimpo-cover.ts
  - el-templo-api/src/modules/aura/olimpo-routes.ts
  - el-templo-api/src/modules/aura/gift-member-routes.ts
  - el-templo-api/src/modules/scheduling/routes.ts
  - el-templo-api/src/modules/share/routes.ts
  - el-templo-api/src/db/scripts/community_usage_control.sql
findings:
  critical: 0
  warning: 0
  info: 6
  total: 6
status: issues_found
---

# Fase 230: Informe de revisión de código

**Profundidad:** standard
**HEAD:** `55abdd437` (cambios de la fase: `95791ea0e..c10b6fb1c`)
**Estado:** issues_found (solo Info)

## Resumen

No encontré defectos Critical ni Warning. Los seis puntos de abajo son precisiones sobre qué cuenta el dato, mantenimiento y costo. Ninguno bloquea.

Lo que se verificó contra el código:

1. **El registro no rompe la ruta.** `recordCommunityUse` y `recordEncuentroOpen` envuelven todo el cuerpo en `try/catch`. Todas las llamadas están después del servicio, dentro del `try` de la ruta, y `ctx` sale de `assertTenant` antes. Las respuestas no cambian: `joined` se descarta por desestructuración y `left` no se copia al `return` de `leave`.
2. **Solo éxito y solo alumnos.** El filtro `role = 'member'` está en `loadUseContext`. El rol del token se contrasta con el de la base en `attachScope`, y las cuentas borradas se cortan ahí. `encuentro_signup` y `encuentro_leave` van después del commit y solo con alta o baja real (incluidas la carrera por duplicado y el CAS perdido). `service.attend` y `service.leave` solo se llaman desde las rutas del alumno.
3. **Día local.** `todayInTz` con la zona de la sede, con respaldo a Buenos Aires si no hay sede o zona. Una zona inválida cae en el `catch` (no registra y avisa).
4. **Tenancy.** `users`, `branches`, `member_logins` e inscripciones usan `tenantWhere`. El insert usa `tenantValues`. No encontré cruces.
5. **Upsert.** La clave única coincide entre schema y SQL y ninguna de sus columnas admite NULL. `first_at` no se toca, `app_version` no se borra con NULL y el incremento es atómico.
6. **Portada de Olimpo.** El querystring no declara `default` y `app.ts` no cambia las opciones de AJV, así que los parámetros desconocidos se descartan y la comparación ve lo que mandó la app. Las versiones 1.9.10 a 1.11.0 de la app mandan la misma portada (`tabla=mes&periodo=esta`) y reinician la selección antes de pedirla.
7. **Ventana de 10 s.** `signed_at` (reloj de MySQL) se compara con `CURRENT_TIMESTAMP` y `left_at` (reloj de la app) con un `Date`. No se mezclan. La consulta tiene índice por `(tenant_id, encuentro_id, user_id)`.
8. **Reglas del repo.** Sin `console.log`, sin `any`, `catch (err: unknown)`, sin `;` en comentarios SQL.

`tsc --noEmit` sobre `el-templo-api` pasa. No corrí vitest (por instrucción) ni `EXPLAIN`.

### Consultas que agrega cada pedido

| Pedido                                                                                         | Consultas nuevas                                      |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `GET /encuentros/upcoming`                                                                     | 2 (lectura de contexto y upsert)                      |
| `GET /encuentros/:id`                                                                          | 3 (ventana, contexto, upsert). 1 si cae en la ventana |
| `GET /aura/olimpo`                                                                             | 0 en la portada, 2 en el resto                        |
| `GET /aura/olimpo/desglose`, candidatos, lista de anotados, compartir, anotarse, baja, regalar | 2                                                     |

## Info

### IN-01: `olimpo_detail` también cuenta a quien solo vio el cartel de "no podés ver el Olimpo"

**File:** `el-templo-api/src/modules/aura/olimpo-routes.ts:58-71`
**Issue:** `getBoard` responde 200 con `access.canSee: false` (sin plan, menor, oculto del Olimpo). La ruta registra igual. Caso: alguien cuyo plan venció, o que se ocultó, toca el aviso del lunes. La app manda `tabla`, `sede` y `periodo` (`AgoraOlimpoPage.vue`, rama `deepLink`), ve solo el cartel y queda contado como uso de Olimpo. Cumple T-05 (2xx y alumno), pero el nombre del evento y el comentario de `events.ts` dicen "lo que se hace adentro".
**Fix:**

```ts
if (!isCover && board.access.canSee) {
  await recordCommunityUse(/* ... */);
}
```

### IN-02: La consulta de control afirma que abrir Olimpo desde la portada nunca aparece

**File:** `el-templo-api/src/db/scripts/community_usage_control.sql:25-26`
**Issue:** No es cierto cuando la tabla del mes de la sede está vacía: `OlimpoPanel` pide solo `periodo=pasada` con `sede`, y eso deja `olimpo_detail`. `olimpo-cover.ts:11-13` lo documenta, pero quien lea los números mira la consulta. A comienzo de mes puede verse un pico de `olimpo_detail` que no es uso real. Lo mismo vale para `events.ts:9-11`.
**Fix:** Sumar la excepción a la nota de la consulta y anotarla para la fase 231.

### IN-03: La ventana de 14 días de la consulta usa la fecha del servidor, no la de la sede

**File:** `el-templo-api/src/db/scripts/community_usage_control.sql:40`
**Issue:** `local_date` es el día de la sede y `CURRENT_DATE` es el de la sesión de MySQL. Con la base en UTC, entre las 21:00 y las 24:00 de Argentina la consulta muestra un día local menos hacia atrás. No afecta el control de "hoy y ayer".
**Fix:** Dejarlo y aclararlo en la cabecera, o usar `INTERVAL 15 DAY` como margen (habría que ajustar el test que fija 14).

### IN-04: La búsqueda de plataforma recorre los arranques del alumno en cada registro

**File:** `el-templo-api/src/modules/community-usage/record-use.ts:55-80`
**Issue:** El índice de `member_logins` es `(user_id, logged_in_at)` y no incluye `platform`. Para quien no tiene ningún arranque con plataforma (app anterior a la 1.11.0), el `LEFT JOIN` recorre todas sus filas en cada pedido medido, incluidos `/upcoming` y la lista de anotados. Está acotado por persona. El plan de ejecución no se verificó con `EXPLAIN`.
**Fix:** Correr `EXPLAIN` contra prod (solo lectura) con un alumno de muchos arranques y sin plataforma. Si aparece `filesort` sobre miles de filas, separar en dos consultas o acotar la búsqueda por fecha.

### IN-05: El registro se espera dentro del pedido, sin límite de tiempo

**File:** `el-templo-api/src/modules/community-usage/record-use.ts:123-149`
**Issue:** Los errores se tragan, pero una demora no. Si el upsert queda esperando un candado, la respuesta espera con él (por ejemplo, el 201 de un regalo que ya se guardó, o los avisos de "conseguiste lugar" en `signup-service.ts:581-603`, que salen después del registro). Es el mismo patrón que `recordListOpen`.
**Fix:** Aceptable como está. Si aparece lentitud, pasar el registro a `void recordCommunityUse(...)` (la función no rechaza) y ajustar los tests para esperar la fila.

### IN-06: Dos listas duplicadas que pueden desalinearse sin avisar

**File:** `el-templo-api/src/modules/community-usage/events.ts:28-31, 48, 53-57`
**Issue:**

- `COMMUNITY_USE_PLATFORMS` repite `PLATFORMS` de `el-templo-api/src/modules/camino/capability.ts:31`. Si allá se suma una plataforma y acá no, las filas quedan como `sin_dato` sin ningún aviso.
- `CommunityEncuentroEvent` (tipo) y `ENCUENTRO_EVENTS` (runtime) se declaran por separado. Un evento de encuentro agregado solo al tipo guardaría `ref_id` 0.

**Fix:** Exportar la lista de `capability.ts` y reutilizarla, y derivar el tipo de la lista:

```ts
const ENCUENTRO_EVENTS = [
  COMMUNITY_USE.encuentroOpen,
  COMMUNITY_USE.encuentroSignup,
  COMMUNITY_USE.encuentroLeave,
] as const;
export type CommunityEncuentroEvent = (typeof ENCUENTRO_EVENTS)[number];
```

---

_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
