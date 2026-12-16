import { defineRouter } from '#q-app/wrappers'
import { createRouter, createWebHistory } from 'vue-router'
import routes from './routes'
import { useAuthStore } from 'stores/useAuthStore'
import { useUserStore } from 'stores/useUserStore'
import { hasPersistedActiveAttempt } from 'src/modules/bar-challenge/stores/useBarChallengeStore'
import { resolveGuardRedirect } from './guards'
import { isMagicLinkOnboardingBypass } from 'src/composables/useMagicLink'
import { caminoNavigationFallback, resolveCaminoGuardFields } from 'src/modules/camino/entry'
import { hasLocalSplashMark, writeLocalSplashMark } from 'src/modules/camino/splash-mark'

export default defineRouter(function () {
  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history: createWebHistory(),
  })

  Router.onError((error, to) => {
    // Fase 228 (F10, T-228-16-05): si no carga el chunk del splash o de un ping pong, NO se recarga la
    // misma ruta (sería un bucle de recargas con el splash roto): se deja la marca local, para que el
    // guard no vuelva a ofrecerlo, y se va a Mi Templo. Va ANTES de la recarga de chunks de abajo.
    const fallback = caminoNavigationFallback(to.name as string | undefined)
    if (fallback) {
      writeLocalSplashMark(useAuthStore().user?.id)
      window.location.href = fallback
      return
    }

    const chunkErrors = [
      'Failed to fetch dynamically imported module',
      'Importing a module script failed',
    ]
    if (chunkErrors.some((msg) => error.message.includes(msg))) {
      window.location.href = to.fullPath
    }
  })

  Router.beforeEach((to, from) => {
    const authStore = useAuthStore()
    const userStore = useUserStore()

    // App 1.7.9 (boot optimista): si el boot arrancó la sesión sin poder
    // cargar el perfil rico (corte de red/5xx en el refresh o en /auth/me),
    // reintentarlo acá, en la primera navegación disponible — fire-and-forget,
    // nunca bloquea la decisión del guard. No-op si no hace falta (ver
    // useUserStore.retryProfileLoad).
    if (authStore.isAuthenticated && userStore.profileStale) {
      void userStore.retryProfileLoad()
    }

    // Adaptador delgado: lee stores + persistencia y delega la decisión en
    // la función pura `resolveGuardRedirect` (Phase 180, D-21). Sin lógica
    // de decisión acá — ver src/router/guards.ts. Fase 228: el modo de entrada del camino nuevo y si
    // esta entrada pasa por el splash salen de la función pura `resolveCaminoGuardFields` (siempre los
    // dos campos; perfil null, stale o sin `camino` = 'desconocido' = Mi Templo, nunca el cuestionario).
    const { caminoMode, caminoSplash } = resolveCaminoGuardFields({
      profile: userStore.profile,
      profileStale: userStore.profileStale,
      toName: to.name as string | undefined,
      fromName: from.name as string | undefined,
      localShown: hasLocalSplashMark(authStore.user?.id),
      splashRouteExists: Router.hasRoute('camino-splash'),
    })

    return resolveGuardRedirect({
      toName: to.name as string | undefined,
      toPath: to.path,
      fromName: from.name as string | undefined,
      isAuthenticated: authStore.isAuthenticated,
      role: userStore.profile?.role,
      onboardingCompleted: userStore.onboardingCompleted,
      isFreemium: isMagicLinkOnboardingBypass(authStore.user?.id),
      hasActiveBarAttempt: hasPersistedActiveAttempt(),
      caminoMode,
      caminoSplash,
    })
  })

  return Router
})
