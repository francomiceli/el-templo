---
status: partial
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
source: [231-CONTEXT.md, 231-11-PLAN.md]
started: 2026-12-22T22:00:00Z
updated: 2026-12-22T22:00:00Z
---

## En qué cambian los números respecto de la maqueta

La maqueta que miró Franco el 22-12 tenía números reales, pero algunas reglas se precisaron después. Por eso la pantalla no va a dar lo mismo. No son errores:

- **Se ve un país por vez (D-23).** La maqueta sumaba Argentina y Barcelona. La pantalla muestra el país elegido, como las otras pestañas de Analíticas. En la quincena del 7 de diciembre, de 914 personas quedan unas 814 en Argentina.
- **Compartir cuenta personas, no piezas (D-22).** Si alguien compartió tres veces, cuenta una. Los números son más bajos que en la maqueta.
- **"Mismo horario" mira la hora (D-24).** Quien viene lunes y miércoles a las 19 ahora cuenta como mismo horario. La maqueta tomaba cada día como un horario distinto, así que ese porcentaje cambia.
- **Redondeo (D-25).** Las diferencias se redondean a un decimal antes de decidir si se sostienen: 9,96 puntos cuentan como 10. Algún porcentaje puede variar en 1 punto y alguna marca que estaba en el borde puede cambiar.

Tres aclaraciones más:

- **"Tiene la app" en los embudos es haberla abierto alguna vez (D-21).** No coincide con el grupo "Sin app", que mira solo las dos semanas: alguien que tiene la app y no la abrió en la quincena está en "Sin app" y pasa ese paso del embudo. La maqueta, además, solo miraba desde el 26 de octubre.
- **Encuentros sin medir** ya no dice que hubo uno solo: dejaría de ser cierto con el próximo.
- **Orden de los planes en los cortes (D-16).** "De prueba" y "Bonificado" van antes de "Wellhub"; en la maqueta Wellhub estaba primero.

El lunes siguiente al cierre, la quincena recién cerrada todavía se puede mover un poco, porque entran los arranques y los regalos de ese día. Desde el martes queda fija, salvo la foto, el cartel y los avisos, que se leen como están hoy (D-18).

## Current Test

[esperando verificación humana]

## Tests

### 1. Suite completa en CI al subir a staging

quién: Franco da el OK para subir e informa el resultado de CI.
expected: CI en verde: tipos, pruebas de integración, controles de aislamiento entre gimnasios (manifiesto 672, casos 69) y build. Esta fase no trae migraciones.
result: [pending]

### 2. Comparación contra producción (REQ-16)

quién: Claude corre las consultas de solo lectura; Franco descarga los archivos desde la pantalla con "Descargar números".
expected: después del deploy a producción se descargan los números de Argentina con todas las sedes, los de cada sede y los de España. Enseguida de cada descarga se corre `el-templo-api/src/db/scripts/community_verification/compare.ts` (instrucciones en el README de esa carpeta). Tiene que dar cero diferencias en todos. La salida se guarda en esta carpeta. Sin eso la fase no se cierra. Una diferencia se resuelve contra `231-CONTEXT.md`, nunca cambiando la consulta para que coincida.
result: [pending]

### 3. La pantalla con datos reales (REQ-15 y REQ-17)

quién: Franco.
expected: en computadora y en teléfono, Analíticas → Comunidad tiene el orden y los textos de la maqueta, sin gráficos y sin ninguno de los bloques viejos. Se abre una lista de cada tipo y la cantidad de nombres es la del número tocado. Se encuentra un nombre con tilde escribiéndolo sin tilde, y desde la lista se entra a la ficha. En la página Comunidad ya no está "Cómo se está usando" y lo demás sigue igual.
result: [pending]

### 4. Un usuario admin de sede ve solo su sede

quién: Franco, con un usuario `admin_sede`.
expected: los números, las listas y los cortes son solo de su sede. No aparece el corte por sede.
result: [pending]

### 5. Primer día con datos de la fase 230

quién: Claude, con la consulta de control de la 230 en producción.
expected: el primer día con filas de `community_usage_days` en producción es el 2026-12-22, que es la fecha escrita en `community-unmeasured.ts` (`USAGE_MEASUREMENT_SINCE`). Si es otra, se cambia ahí y en ningún otro lado.
result: [pending]

### 6. Jujuy con la quincena siguiente (P-10)

quién: Claude mira y Franco decide.
expected: el umbral de 8 puntos en los cortes se eligió después de ver los datos, y Jujuy era el único que pasaba. Se vuelve a mirar cuando cierre la quincena del 21 de diciembre al 3 de enero. Si no se sostiene, se le cuenta a Franco.
result: [pending]

## Summary

total: 6
passed: 0
issues: 0
pending: 6
skipped: 0
blocked: 0

## Gaps
