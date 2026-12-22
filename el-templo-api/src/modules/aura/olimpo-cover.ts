// Module: aura — el pedido de Olimpo que hace la portada de Ágora (fase 230)
//
// La portada de Ágora manda en cada entrada exactamente `tabla=mes&periodo=esta`
// sin `sede` (`el-templo-app/src/utils/agora-cover.ts:42`, `COVER_REQUEST`). Ese
// pedido no es "usar Olimpo" y no se mide. Si la app cambia lo que pide la
// portada, hay que cambiarlo ACÁ.
//
// La pantalla de Olimpo reusa esa respuesta sin pedir nada, así que abrirla desde
// la portada no se puede medir desde el servidor.
//
// Excepción conocida: cuando la tabla del mes está vacía, la pantalla de Olimpo
// pide sola `periodo=pasada` (`OlimpoPanel.vue:246-258`), así que esos días
// abrirla también deja `olimpo_detail`.
//
// Se mira la query tal como llegó: el schema no declara `default` y los valores
// por defecto los pone `OlimpoService`. Módulo puro: sin base.
import type { OlimpoQuery } from "./olimpo-schemas";

/** `true` solo para el pedido exacto de la portada de Ágora. */
export function isOlimpoCoverRequest(query: OlimpoQuery): boolean {
  return (
    query.tabla === "mes" &&
    query.periodo === "esta" &&
    query.sede === undefined
  );
}
