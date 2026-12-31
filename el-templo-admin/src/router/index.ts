import { defineRouter } from '#q-app/wrappers';
import { createRouter, createWebHistory } from 'vue-router';
import routes, { landingForRole } from './routes';
import { useAuthStore } from 'stores/useAuthStore';
import type { AdminRole } from 'src/types/admin';
import { canAccessTraining, canReviewExercises3d } from 'src/utils/trainingAccess';

export default defineRouter(function () {
  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history: createWebHistory(),
  });

  Router.onError((error, to) => {
    const chunkErrors = [
      'Failed to fetch dynamically imported module',
      'Importing a module script failed',
    ];
    if (chunkErrors.some((msg) => error.message.includes(msg))) {
      window.location.href = to.fullPath;
    }
  });

  Router.beforeEach(async (to) => {
    // Public routes don't require authentication
    if (to.meta.public) {
      return true;
    }

    const authStore = useAuthStore();

    // Check authentication. Se preserva el destino (`?redirect=`) para que un
    // acceso directo a una ruta protegida — p. ej. un TV que abre
    // '/pantalla-tv' sin sesión abierta todavía — vuelva ahí después de
    // loguearse en vez de caer siempre en la landing por rol (LoginPage.vue
    // lo consume con un allowlist de paths internos).
    const isValid = await authStore.checkAuth();
    if (!isValid) {
      return { path: '/login', query: { redirect: to.fullPath } };
    }

    // D-14 landing por rol: cuando la navegación nace en la raíz (login →
    // router.push('/') o carga fría/refresh de '/'), resolver el destino AHORA
    // que checkAuth ya cargó authStore.user. Esto corrige CR-02 (login) y WR-01
    // (carga fría, donde el redirect estático del índice caía en /pagos para
    // todos). El guard `dest !== to.path` evita el loop infinito cuando el
    // destino ya coincide con la ubicación actual.
    if (to.path === '/' || to.redirectedFrom?.path === '/') {
      const dest = landingForRole();
      if (dest !== to.path) {
        return dest;
      }
    }

    // Role-based access: if route specifies allowedRoles, check user's role
    const allowedRoles = to.meta.allowedRoles;
    if (allowedRoles && !allowedRoles.includes(authStore.user?.role as AdminRole)) {
      // WR-05 / D-14 landing por rol: delegar en la única fuente de verdad
      // (dueño owner/admin → /alumnos; empleado coach/gestion/recepcion →
      // /cobros). El bounce trainingOnly (abajo) se conserva para el coach
      // exclusivo que sí entra a Entrenamiento.
      return landingForRole();
    }

    // Entrenamiento surface: even when allowedRoles lets a coach through, only
    // the owner or the exclusive training coach may enter. Non-training staff
    // (including other coaches) land on /alumnos — a page every staff role can
    // access — to avoid a redirect loop (a plain coach's default is /sessions,
    // which is itself trainingOnly).
    if (to.meta.trainingOnly && !canAccessTraining(authStore.user)) {
      return '/alumnos';
    }

    // Revisión de ejercicios 3D: allowedRoles deja pasar a cualquier coach, pero solo revisan
    // el dueño, los admin y los profes planificadores. El resto vuelve a /alumnos.
    if (to.meta.exercises3dReview && !canReviewExercises3d(authStore.user)) {
      return '/alumnos';
    }

    return true;
  });

  return Router;
});
