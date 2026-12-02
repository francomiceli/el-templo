# UAT Comunidad 2 en staging — hallazgos y veredictos

Prueba guiada iniciada el 2026-12-02 con la cuenta de Franco (`francomiceli.94@gmail.com`, usuario 5230 de `eltemplo_staging`, Flex+ asignado desde el admin), en el navegador del teléfono contra `app-staging.eltemplo.org`. Guía: `GUIA-UAT-COMUNIDAD-2.md`.

## Veredictos

| Paso | Origen | Resultado |
|---|---|---|
| Pop-up a un alumno sin plan | 219.1 D-12/D-20 | OK por diseño: lo ve todo alumno mayor de 18 que no respondió la versión vigente, tenga plan o no |
| E5.1/E5.2 pop-up y "Acepto" | 219.1 §1.1, §1.2 | OK |
| E6.1 tres interruptores | 218 §1.1–1.4 | OK de comportamiento; cambio de nombre (H1) |
| E1.1 alta de encuentro paso a paso | 219 (a), 221 §6.1, §6.3 | OK (7 pasos, frase arriba, "todas las sedes de Argentina" sin selector, barra en el calendario) |

## Hallazgos

| # | Qué | Decisión | Estado |
|---|---|---|---|
| H1 | El interruptor "Aparecer en quiénes van" | Se llama "Aparecer en Reservas y encuentros" (controla la lista de clases, la de encuentros y quién te puede regalar Aura). "Aparecer en el Olimpo" queda igual: llamarlo "Ágora" engañaría, porque los encuentros dependen del otro | Hecho, sin push |
| H2 | El ícono de Ágora en la barra se ve más chico que el resto (el glifo `groups` es ancho y bajo) | Pasa de 24 a 28 px | Hecho, sin push |
| H3 | "Sé el primero" en encuentros desalienta (tarjeta, página del encuentro y vista previa del admin) | Con 0 anotados el contador no muestra nada y la caja "Quiénes van" de la página no aparece. "Sé el primero" de las clases en Reservas queda igual (no es de este milestone) | Hecho, sin push |
| H4 | La vista previa del admin no mostraba el "+N" de Aura de fondo junto al botón (sí estaba en la app) | Copia del de la app (220.1 D-09), con la misma regla: modo Asisto y Aura mayor a 0 | Hecho, sin push |
