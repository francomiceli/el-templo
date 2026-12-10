---
phase: 224-la-llegada-del-invitado
plan: 11
subsystem: app-pages
tags: [invitacion, landing, d-01, d-02, d-03, d-11, d-15]
requires: ["224-10"]
provides: ["invitationLandingView", "invitationPlace", "LandingState", "InvitacionLandingPage reescrita"]
key-files:
  created:
    - el-templo-app/src/utils/invitation-landing.ts
    - el-templo-app/src/utils/__tests__/invitation-landing.test.ts
    - el-templo-app/src/utils/__tests__/invitacion-landing-source.test.ts
  modified:
    - el-templo-app/src/pages/InvitacionLandingPage.vue
metrics:
  tasks: 2
  commits: 2
---

# Fase 224 Plan 11: la página de llegada nueva

`/invitacion/:code` dice quién invita y en qué sede, avisa el código inexistente antes de crear la cuenta, no cierra la puerta cuando no hay cupo (sin prometer nada gratis) y cuenta la apertura con su pieza sin mostrarla.

## Commits

- `46146165a` feat(224-11): modelo de la página de llegada (D-01, D-02, D-11)
- `2d9fb9e37` feat(224-11): la página de llegada dice quién invita y avisa el código inexistente

## Textos finales (para la UAT)

`place`: sin sede `El Templo`; sede que empieza con "El Templo" tal cual; si no, `El Templo de <calle>`. `where`: `en la app` (nativo) o `en el navegador`.

| Estado | Titular | Detalle | Nota |
|---|---|---|---|
| ok, con nombre | `<Nombre> te invita a entrenar en <place>.` | `Tenés <N> sesiones gratis para probar.` / `Tenés 1 sesión gratis para probar.` / `Tenés sesiones gratis para probar.` (sin número) | `Creá tu cuenta acá, <where>, y activá tu invitación. Si ya tenés cuenta en El Templo, ingresá con ella.` |
| ok, nombre vacío | `Te invitaron a entrenar en <place>.` | igual | igual |
| unavailable | `<Nombre> te invitó a entrenar en <place>.` (vacío: `Te invitaron a entrenar en <place>.`) | `Podés conocer El Templo igual.` | `Creá tu cuenta acá, <where>, y te mostramos cómo empezar. Si ya tenés cuenta en El Templo, ingresá con ella.` |
| not_found / código mal formado | `No encontramos ese código.` | (vacío) | `Revisá que esté bien escrito o pedile a quien te invitó que te mande el link de nuevo.` |
| error (falló la red o el tope) | `Te invitaron a entrenar en El Templo.` | `Tenés sesiones gratis para probar.` | igual que ok |
| loading | `TemploLoader`, sin botones | | |

Botones (todos los estados salvo loading): "Crear cuenta" (principal, `pd-cta`) y "Ya tengo cuenta". Con código inexistente van a `/register` y `/login` sin código. Sin botones de tiendas.

## Comportamiento de la página

1. Lee el código (`normalizeInvitationCode`) y la pieza (`pieceFromQuery(utm_campaign, utm_content)`). Sin código válido: estado `invalid`, no consulta ni guarda.
2. `fetchPublicInvitation`; si falla: `log.warn` + estado `error` (los botones siguen con el código).
3. Con `ok` o `unavailable` y `invitationOpenMark.shouldCount`: `postInvitationOpen` en segundo plano, `mark` al terminar, `catch` con `log.warn`; nunca frena la página.
4. Si `keepCode` (ok, unavailable, error): `pendingInvitation.save(code, piece)`; con sesión, `router.replace({ name: 'activar-invitacion' })`. Con `not_found`/`invalid` no se guarda ni se redirige.

## Verificación

| Chequeo | Resultado |
|---|---|
| `invitation-landing.test.ts` | 16 tests en verde |
| `invitacion-landing-source.test.ts` | 8 tests en verde |
| eslint de los 4 archivos | sin errores |
| `check.sh app` | total 21, nuevos 0 (incluye el `.vue`) |
| `grep -ci "clase\|no disponible" invitation-landing.ts` | 0 |
| `grep -c "[0-9] sesiones" invitation-landing.ts` | 0 |
| `grep -c "fetchPublicInvitation\|postInvitationOpen\|invitationOpenMark" InvitacionLandingPage.vue` | 6 |
| `grep -ci "app store\|google play\|clase" InvitacionLandingPage.vue` | 0 |

Sin cambios en la API (no corre `lint:tenant`). Sin dependencias nuevas. Los tests de la API no se corrieron (no aplican).

## Supuestos

- Los textos son los de la tabla del plan, a confirmar por Franco en la UAT.
- En el estado `error` no se cuenta la apertura (no hay certeza de que el código exista), pero sí se guarda el pendiente y se redirige a Activar si hay sesión (T-224-46).
- Nombre de pila que solo tiene espacios se trata como vacío.
- `branchLabel` con solo espacios se trata como `null`.
- El detalle se pinta en terracota de la marca sobre el fondo charcoal, para distinguirlo del titular crema y de la nota.

## Desvíos

Ninguno.

## Bugs o sorpresas

Ninguno.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Los 4 archivos existen y los dos commits están en `feat/compartir-logros`.
