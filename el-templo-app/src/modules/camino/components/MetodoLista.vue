<template>
  <q-page class="metodo-lista">
    <!-- Fondo de las pantallas del camino, fijo: la lista puede ser larga y la foto no se estira con ella. -->
    <div class="metodo-lista__bg" aria-hidden="true"><CaminoBackdrop /></div>

    <div class="metodo-lista__in">
      <button type="button" class="metodo-lista__back" @click="emit('back')">
        <q-icon name="arrow_back" size="20px" aria-hidden="true" />
        <span>{{ METODO_COPY.volver }}</span>
      </button>

      <p class="metodo-lista__kicker">{{ kicker }}</p>
      <h1 class="metodo-lista__title">{{ title }}</h1>
      <p class="metodo-lista__lead">{{ lead }}</p>

      <div v-if="view === null" class="metodo-lista__state" role="status">
        <q-spinner size="28px" aria-hidden="true" />
        <span class="metodo-lista__sr">{{ METODO_COPY.listaCargando }}</span>
      </div>

      <div v-else-if="view.state === 'error'" class="metodo-lista__state" role="alert">
        <p class="metodo-lista__msg">{{ METODO_COPY.listaError }}</p>
        <button type="button" class="metodo-lista__retry" @click="emit('retry')">
          {{ METODO_COPY.listaReintentar }}
        </button>
      </div>

      <p v-else-if="view.state === 'vacio'" class="metodo-lista__state metodo-lista__msg">
        {{ METODO_COPY.listaVacia }}
      </p>

      <ul v-else class="metodo-lista__list">
        <li v-for="row in view.rows" :key="row.key" class="metodo-lista__row">
          <span class="metodo-lista__name">{{ row.name }}</span>
          <span v-if="row.line !== null" class="metodo-lista__line">{{ row.line }}</span>
        </li>
      </ul>
    </div>
  </q-page>
</template>

<script setup lang="ts">
// Pantalla de una lista de El método (rutas o formatos, 228-28). Solo dibuja: el pedido y el armado de la vista
// viven en `metodo-lista-loader.ts` y `metodo-listas.ts`; todo texto llega de `camino-content.ts` (los de la
// lista por props, los de los estados de `METODO_COPY`). Filas sin cajas (regla de los sketches 065, 067 y 069).
// Sin medir el layout desde JS: todo lo resuelve el CSS. Los textos del catálogo se interpolan con `{{ }}`
// (Vue los escapa) y nunca con `v-html`.
import { METODO_COPY } from '../camino-content'
import type { MetodoListaView } from '../metodo-listas'
import CaminoBackdrop from './CaminoBackdrop.vue'

defineProps<{
  kicker: string
  title: string
  lead: string
  /** `null` mientras carga. */
  view: MetodoListaView | null
}>()

const emit = defineEmits<{
  back: []
  retry: []
}>()
</script>

<style lang="scss" scoped>
// Tokens de los siete HTML (sketches 063 a 069); las fuentes son las que ya carga la app (sin CDN).
.metodo-lista {
  --charcoal: #2e2a26;
  --terra: #96593a;
  --btn-a: #a35f3c;
  --btn-b: #7e4529;
  --cream: #f0e6d6;
  --cream-2: #e3c9a8;
  --cream-3: #c9bba6;
  --bronze: #d4b896;

  position: relative;
  background: transparent;
  color: var(--cream);
}

.metodo-lista__bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.metodo-lista__in {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  padding: 8px 24px 32px;
}

.metodo-lista__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
  margin: 0 0 8px -12px;
  padding: 0 12px 0 8px;
  border: 0;
  background: none;
  cursor: pointer;
  font:
    500 14px 'Geologica',
    sans-serif;
  color: rgba(240, 230, 214, 0.85);
}

.metodo-lista__kicker {
  margin: 0;
  font:
    italic 500 18px/1.35 'Cormorant Garamond',
    serif;
  color: var(--bronze);
}

// Quasar le pone tamaño, interlineado y espaciado de letras a los h1: se pisan todos.
.metodo-lista__title {
  margin: 4px 0 10px;
  padding: 0;
  font:
    800 26px/1.15 'Montserrat',
    sans-serif;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--cream);
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}

.metodo-lista__lead {
  margin: 0 0 18px;
  font:
    300 15px/1.55 'Geologica',
    sans-serif;
  color: var(--cream-3);
}

.metodo-lista__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

// Filas sin cajas: ni fondo ni borde por fila, solo una línea suave entre una y otra.
.metodo-lista__row {
  padding: 12px 2px;
}

.metodo-lista__row + .metodo-lista__row {
  border-top: 1px solid rgba(240, 230, 214, 0.12);
}

.metodo-lista__name {
  display: block;
  font:
    700 16px/1.25 'Montserrat',
    sans-serif;
  letter-spacing: 0.02em;
  color: var(--cream);
}

.metodo-lista__line {
  display: block;
  margin-top: 3px;
  font:
    300 14px/1.45 'Geologica',
    sans-serif;
  color: var(--cream-2);
}

.metodo-lista__state {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  margin: 8px 0 0;
  color: var(--cream-2);
}

.metodo-lista__msg {
  margin: 0;
  font:
    300 15px/1.5 'Geologica',
    sans-serif;
  color: var(--cream-2);
}

.metodo-lista__retry {
  min-height: 46px;
  padding: 0 24px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  box-shadow: 0 6px 18px rgba(126, 69, 41, 0.45);
  cursor: pointer;
  font:
    500 16px 'Geologica',
    sans-serif;
  color: #fff;
}

.metodo-lista__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
