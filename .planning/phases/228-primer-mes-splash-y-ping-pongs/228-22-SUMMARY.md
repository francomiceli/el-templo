---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 22
subsystem: api-consulta-diaria
tags: [camino, consulta-sql, solo-lectura, reached_home, REQ-18]
requirements: [REQ-18]
key-files:
  created:
    - el-templo-api/src/modules/camino/primer-mes-diaria.sql
    - el-templo-api/test/camino/primer-mes-diaria.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 22: consulta diaria «¿todo alumno dado de alta llegó a Mi Templo?»

Un archivo `.sql` de solo lectura (un único SELECT con WITH) que, para un día argentino, devuelve por gimnasio las seis cuentas (altas, abrieron la app, llegaron a Mi Templo, abrieron y NO llegaron, abrieron y no se puede saber, nunca abrieron) y la lista por id de los que abrieron y no llegaron y de los que abrieron y no se puede saber. Sin nombre, email ni teléfono.

## Commits

- `6e7cdae55` test(228-22): consulta diaria del primer mes contra datos sembrados
- `3a7c07833` feat(228-22): consulta diaria de quien se dio de alta y no llegó a Mi Templo

## Cómo correrla en prod (con OK de Franco, por el canal de solo lectura)

Por el canal de solo lectura de siempre (preludio `SET SESSION TRANSACTION READ ONLY` y `max_execution_time=30000`), mandar por stdin, en este orden:

1. `SET @dia = 'AAAA-MM-DD';` (día en hora argentina. Si no se manda, la consulta usa HOY en hora argentina y lo muestra en la columna `dia`).
2. El contenido tal cual de `el-templo-api/src/modules/camino/primer-mes-diaria.sql`.

Nadie corrió nada contra ninguna base remota.

## Cómo se lee

Una sola tabla. Columnas: `seccion, tenant_id, gimnasio, dia, concepto, cantidad, user_id, estado, alta_ar, version_app, plataforma, ultimo_error`.

- `1 resumen`: seis filas por gimnasio (todos los gimnasios, también los que tuvieron 0 altas): 1 dados de alta ese día, 2 abrieron la app, 3 llegaron a Mi Templo, 4 abrieron y NO llegaron (revisar), 5 abrieron y no se puede saber, 6 nunca abrieron (no es falla). Cierran: 2 = 3 + 4 + 5 y 1 = 2 + 6 (hay un test).
- `2 abrieron y no llegaron`: la lista a mirar: `user_id`, `alta_ar`, `version_app`, `plataforma`, `ultimo_error` (código y paso del último error del camino).
- `3 no se sabe, abrieron`: quienes abrieron pero no hay forma de saber si llegaron, con su `estado`.

Cada alumno cae en un solo estado: `llego` / `nunca_abrio` / `abrio_y_no_llego` (tiene la marca `camino2_entered_at`, es la única donde la ausencia de `reached_home` es un dato) / `no_se_sabe_app_nueva_sin_marca` (versión conocida, sin marca) / `no_se_sabe_app_vieja_o_sin_version`. «Abrió» = tiene alguna fila en `member_logins` o en `camino_events`. «Alta» = `users.created_at` dentro del día argentino (offset fijo −3 h, sin `CONVERT_TZ`), rol `member`, sin baja.

## Resultados reales (primer plano, de a un archivo)

- `test/camino/primer-mes-diaria.test.ts`: 16 de 16 (9 de resultado contra MySQL real con el preludio de prod, `only_full_group_by` incluido, y 7 de texto del archivo). Primera corrida (rojo, con el archivo solo con cabecera): 13 de 16 fallaban; la siembra de los 10 alumnos y la conexión andaban, falló por el resultado vacío (no por error de conexión ni de siembra).
- `tsc --noEmit -p .` (API): 0 errores.
- Criterios del plan: `convert_tz` en el archivo 0; comentarios con `;` 0; verbos de escritura o `SET` fuera de comentarios 0; ids fijos en el test 0; `git diff 771b0c20f -- test/entrada/ | grep -c '^-[^-]'` 0.
- No toqué nada de `src/` fuera del `.sql`: no corrí `puertas-de-entrada` ni `contrato-app-vieja`.

## Mutaciones (de a una, revertidas, el archivo quedó idéntico con `cmp`)

Todas en rojo: (1) sacar el `+ INTERVAL 3 HOUR` del inicio del día: cae el borde del día, las cuentas y la lista (3 tests); (2) la versión más vieja en vez de la más nueva: cae la lista (versión 1.10.2); (3) sacar el `user_id` del `reached_home`: el de otro alumno esconde a B, caen 4; (4) sacar `deleted_at IS NULL`: cae el borde y las cuentas (3); (5) clasificar como «abrió y no llegó» sin mirar la marca: caen 3 (separación de «no se sabe»).

## Desvíos del plan

El encargo del orquestador cambió la forma del resultado respecto del plan. Se siguió el encargo:

- **Universo**: alumnos dados de alta ese día (`users.created_at`), no «entraron al camino nuevo ese día o antes» (`camino2_entered_at`). Así entran también los que nunca abrieron la app y los de app vieja, que el plan no veía.
- **Todos los gimnasios**, cada uno con sus cuentas (el plan filtraba `tenant_id = 1`). El test afirma que ningún filtro fija un gimnasio ni un id.
- **Sin nombre** (el plan listaba `nombre_completo`): id solamente, y un test afirma que el archivo no lee nombre, email, teléfono, DNI ni password.
- **Con `GROUP BY` y `WITH`** (el plan pedía sin `GROUP BY`, solo subconsultas): para las cuentas por gimnasio. Corre bajo `only_full_group_by` en el test. MySQL 8 en ambos lados (los CTE ya se usaban en consultas anteriores; solo se evitó el nombre `lag`).
- Resultado en una sola tabla (`UNION ALL`) y un único `;` final, para que el canal devuelva un único resultado.
- **Error del plan**: dice que `D0 + 15 h` es las 12:00 AR y que `entro_ar` sería `13:00`. `D0` es la medianoche argentina (03:00 UTC), así que `D0 + 15 h` son las 15:00 AR y B (`D0 + 16 h`) las 16:00 AR. Los tests usan los valores correctos.
- Preludio del test: `SET @dia = NULL` para probar «sin día = hoy». La siembra de `users.created_at`, `member_logins`, `camino_events` y `member_profiles` es con SQL crudo sobre una conexión aparte de escritura (con `FROM_UNIXTIME`, para no depender de la zona horaria del proceso); la conexión de lectura queda en READ ONLY.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.

## Decisiones tomadas

- Versión y plataforma: la última conocida (la fila más nueva de `member_logins` que las tenga, y si no hay, la del último evento del camino). Si nunca se supo, vacío.
- La lista 3 («no se sabe») se muestra además de la 2: no es falla confirmada, pero sirve para mirar a mano a un alumno de El Templo que abrió con versión nueva y no tiene marca.
- Los gimnasios sin altas aparecen con ceros (`LEFT JOIN` desde `tenants`).

## Qué NO puede distinguir la consulta (honestidad del dato)

- Un alumno del camino nuevo que SÍ llegó pero cuyo `reached_home` no se registró (sin red, app cerrada antes de enviar) figura como «abrió y no llegó».
- Un alumno con app vieja (o que no informó versión) que llegó o no llegó: siempre «no se puede saber». Lo mismo todo alumno de un gimnasio que no usa el camino nuevo.
- Un alumno de app nueva sin marca (servidor que no pudo decidir a tiempo, ventana apagada, alta antes de `primer_mes.desde`): «no se puede saber», no se sabe si entró al camino.
- «Abrió» es un piso: `member_logins` se escribe en `GET /auth/me` y solo la app nueva manda versión; quien abrió una vez sin sesión válida no figura como «abrió».

## Para Franco

- Correrla con OK suyo; mirar primero la cuenta 4 (abrieron y NO llegaron) y la columna `ultimo_error` de esa lista.
- Los seis nombres de las cuentas y las secciones son texto interno de operación (no se muestran al alumno).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. El archivo no escribe, no tiene datos personales, corre con `max_execution_time` y solo recorre las altas de un día con subconsultas por alumno sobre `(user_id, created_at)` y `user_id`.

## Self-Check: PASSED

`primer-mes-diaria.sql` y `primer-mes-diaria.test.ts` presentes, commits `6e7cdae55` y `3a7c07833` en el log.
