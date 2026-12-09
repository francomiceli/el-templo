<!-- Fase 223 (plan 13): entrada de DESARROLLO a la pantalla Compartir con piezas de ejemplo (datos de
     mentira). La ruta `compartir-demo` solo existe con `import.meta.env.DEV` (ver router/routes.ts):
     en el build de producción ni la ruta ni esta página existen. -->
<template>
  <q-page class="share-demo">
    <h1 class="share-demo__title">Piezas de ejemplo</h1>
    <p class="share-demo__lead">Solo en desarrollo. Los datos son de mentira.</p>
    <button type="button" class="share-demo__btn" @click="openPiece(demoWeekPiece())">
      Pieza de semana de ejemplo
    </button>
    <button type="button" class="share-demo__btn" @click="openPiece(demoLongPiece())">
      Pieza con rutas largas
    </button>
  </q-page>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { demoWeekPiece, demoLongPiece } from 'src/modules/share/demo-piece'
import type { PendingPiece } from 'src/modules/share/piece-spec'

const router = useRouter()
const sharePieceStore = useSharePieceStore()

function openPiece(piece: PendingPiece): void {
  sharePieceStore.open(piece)
  void router.push({ name: 'compartir' })
}
</script>

<style scoped lang="scss">
.share-demo {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 600px;
  margin: 0 auto;
  padding: 24px 16px;

  &__title {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
  }

  &__lead {
    margin: 0;
    opacity: 0.7;
  }

  &__btn {
    min-height: 48px;
    padding: 0 16px;
    border: 1px solid currentcolor;
    border-radius: 12px;
    background: transparent;
    color: inherit;
    font-size: 16px;
    cursor: pointer;
  }
}
</style>
