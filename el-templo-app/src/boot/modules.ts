import { boot } from 'quasar/wrappers'
import {
  manifest as trainingManifest,
  registerModule as registerTraining,
} from 'src/modules/training'
import {
  manifest as progressionManifest,
  registerModule as registerProgression,
} from 'src/modules/progression'
import {
  manifest as goalPlanManifest,
  registerModule as registerGoalPlan,
} from 'src/modules/goal-plan'
import { manifest as planManifest, registerModule as registerPlan } from 'src/modules/plan'
import { registerModule as registerOnboarding } from 'src/modules/onboarding'
import { registerModule as registerCamino } from 'src/modules/camino'
import { manifest as agoraManifest, registerModule as registerAgora } from 'src/modules/agora'

// Handle Vite chunk load failures (e.g., after deployment with cleared old chunks)
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    // Reload page to get fresh chunks
    window.location.reload()
  })
}

// Export manifests for MainLayout navigation
export const modules = [
  trainingManifest,
  progressionManifest,
  goalPlanManifest,
  planManifest,
  agoraManifest,
  // Future modules added here:
  // academyManifest,
]

export default boot(({ router }) => {
  // Register all module routes
  registerTraining(router)
  registerProgression(router)
  registerGoalPlan(router)
  registerPlan(router)
  registerOnboarding(router)
  registerCamino(router)
  registerAgora(router)

  // Future modules:
  // registerAcademy(router)
})
