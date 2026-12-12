// Module: share — aviso a pantalla completa de la hazaña nueva (fase 226, plan 08, D-20 y D-21)
//
// Registra el proveedor del tipo `achievement` en `splash-providers.ts`: al abrir la app, si el
// alumno cruzó un escalón o ganó un podio DESPUÉS del estreno y todavía no se le presentó ni la
// compartió, la cola de pop-ups le ofrece el aviso. Marcarlo como presentado es trabajo de la app
// (evento `presented`). La app no usa el `content` que viaja acá: busca el `ref` en
// `GET /api/members/share/achievements` y dibuja la moneda con esos datos.
//
// Todas las pendientes (fase 227, D-05, D-06): `pendingAchievementNotices` devuelve la lista ENTERA y
// ORDENADA de pendientes (podios, sesiones, especiales, antigüedad) y este proveedor las aporta
// todas, en ese orden, para que la tanda de avisos las muestre juntas. Qué entra en la tanda y en
// qué orden respecto de «Mi mes» y «Mi semana» lo decide `orderSplashBatch` (`splash-order.ts`); acá
// no se recorta nada. Con el resumen del año pendiente, la tanda es solo el año (A3) y las hazañas
// esperan su turno sin perderse.
//
// Por qué corta barato: `resolveSplashPieces` corre TODOS los proveedores en cada apertura de la
// app de todos los alumnos. El orden de los cortes va de lo más barato a lo más caro:
//   1. sin fecha de estreno (una lectura de `tenant_settings`) → null, sin cargar nada más;
//   2. alumno inexistente o menor (D-20) → null;
//   3. nada pendiente (nuevo, sin presentar y sin compartir) → null.
// Solo después de la fecha de estreno se piden los hechos del alumno (`loadAchievementFacts`).
//
// Solo LEE. La fecha de estreno tiene un solo escritor (el paso del tick de los podios): nada se
// inserta ni se actualiza dentro de este proveedor, que corre dentro de un GET.
//
// Qué NO avisa (lo resuelven las reglas puras, no este archivo): lo ganado hasta el día del
// estreno INCLUSIVE, una hazaña ya presentada, una ya compartida desde «Mis hazañas» y un podio
// que no es el del último período cerrado.
//
// Por qué vive en un archivo propio: `splash-providers.ts` importa `service.ts`, que importa
// `piece-kinds.ts`. Registrar el proveedor desde `achievement-piece.ts` armaría el ciclo
// `achievement-piece → splash-providers → service → piece-kinds → achievement-piece`. Este
// archivo importa SOLO el registro, el cargador de hechos, la fecha de estreno y las reglas
// (nada de esa cadena lo importa a él: lo carga el consumidor de los proveedores, la cola de
// avisos del módulo de comunicaciones). Lo vigila `test/unit/share-achievement-imports.test.ts`.

import { readAchievementsLaunchDate } from "./achievement-launch";
import { pendingAchievementNotices } from "./achievement-rules";
import { loadAchievementFacts } from "./achievement-summary";
import { registerSplashProvider } from "./splash-providers";

registerSplashProvider("achievement", async (db, ctx, userId) => {
  if ((await readAchievementsLaunchDate(db, ctx)) === null) return null;

  const facts = await loadAchievementFacts(db, ctx, userId);
  if (facts === null || facts.minor) return null;

  const pending = pendingAchievementNotices(facts.medals, facts.presentedRefs);
  if (pending.length === 0) return null;

  // La app no compone imagen con lo que viene acá (plan 15): `content` es el mínimo válido.
  return pending.map((ref) => ({
    kind: "achievement" as const,
    ref,
    title: "Nueva hazaña",
    subtitle: "",
    content: {
      kicker: "",
      hero: { value: "", unit: "" },
      exercises: [],
      messageLead: "",
    },
  }));
});
