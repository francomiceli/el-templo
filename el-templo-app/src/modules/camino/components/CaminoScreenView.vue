<template>
  <div class="camino-screen" @click="onTap">
    <CaminoApertura
      v-if="aperture"
      :screen="aperture"
      :still="still"
      :skip-label="skipVisible ? CAMINO_SKIP_LABEL : null"
      @next="emit('next')"
      @skip="emit('skip')"
    />

    <template v-else>
      <CaminoBackdrop />

      <div class="top">
        <div class="dots">
          <i v-for="(dot, i) in dots" :key="i" :class="dot"></i>
        </div>
        <button v-if="skipVisible" type="button" class="skip" @click.stop="emit('skip')">
          {{ CAMINO_SKIP_LABEL }}
        </button>
      </div>

      <!-- Bienvenida de un capítulo -->
      <div v-if="closing && screen.kind === 'bienvenida'" class="close-wrap welcome">
        <div class="romans">
          <i v-for="(roman, i) in closing.romans" :key="i" :class="romanClass(closing, i)">
            {{ roman }}
          </i>
        </div>
        <p v-if="screen.kicker !== null" class="frame-line">{{ screen.kicker }}</p>
        <h2 v-if="screen.title !== null" class="close-t">{{ screen.title }}</h2>
        <p
          v-for="(text, i) in screen.paragraphs"
          :key="i"
          class="body"
          :style="{ maxWidth: welcomeWidth }"
        >
          <CaminoRich :text="text" />
        </p>
      </div>

      <!-- Cierre de un capítulo -->
      <template v-else-if="closing && screen.kind === 'cierre'">
        <div class="close-wrap" :class="{ final: isFinal }">
          <div v-if="closing.romans.length > 0" class="romans">
            <i v-for="(roman, i) in closing.romans" :key="i" :class="romanClass(closing, i)">
              {{ roman }}
            </i>
          </div>
          <!-- La moneda lleva lo que el servidor acreditó de verdad (plan 30). Sin monto (todavía no llegó la
               respuesta, falló o no se acreditó nada) el lugar queda reservado y la moneda no se ve. -->
          <div
            v-if="closeCoin !== null"
            class="coin"
            :class="{ 'coin--hidden': closeCoin.amount === null }"
            :aria-hidden="closeCoin.amount === null ? 'true' : undefined"
          >
            <div v-if="closeCoin.amount !== null">
              <div class="num">
                {{ closeCoin.amount }}<sup>{{ closeCoin.symbol }}</sup>
              </div>
              <div class="lab">{{ closeCoin.label }}</div>
            </div>
          </div>
          <p v-if="screen.kicker !== null" class="frame-line">{{ screen.kicker }}</p>
          <h2 v-if="screen.title !== null" class="close-t">{{ screen.title }}</h2>
          <p v-for="(text, i) in screen.paragraphs" :key="i" class="body">
            <CaminoRich :text="text" />
          </p>
        </div>
        <div class="close-cta">
          <button
            v-if="screen.primary !== null"
            type="button"
            class="btn"
            @click.stop="emit('primary')"
          >
            {{ screen.primary }}
          </button>
          <button
            v-if="screen.secondary !== null"
            type="button"
            class="ghost"
            @click.stop="emit('secondary')"
          >
            {{ screen.secondary }}
          </button>
          <!-- Solo en El método (228-28): a dónde ir a ver lo que enseñó el capítulo. -->
          <div v-if="links.length > 0" class="close-links">
            <p v-if="linksTitle !== null" class="close-links-t">{{ linksTitle }}</p>
            <button
              v-for="link in links"
              :key="link.routeName + link.label"
              type="button"
              class="ghost"
              @click.stop="emit('link', link.routeName)"
            >
              {{ link.label }}
            </button>
          </div>
        </div>
      </template>

      <!-- Lámina, pregunta, objetivo y dolor: tarjeta de vidrio -->
      <div v-else :class="hasSteps ? 'col' : 'q-wrap'">
        <div class="frame">
          <div class="card">
            <p v-if="kicker !== null" class="frame-line">{{ kicker }}</p>
            <h2
              v-if="screen.title !== null"
              class="q-title"
              :style="visual.titleGap !== undefined ? { marginBottom: `${visual.titleGap}px` } : {}"
            >
              {{ screen.title }}
            </h2>

            <template v-if="lamina">
              <template v-for="(item, i) in flow" :key="i">
                <p v-if="item.kind === 'body'" class="body" :style="bodyStyle(item.index)">
                  <CaminoRich :text="lamina.paragraphs[item.index] ?? ''" />
                </p>
                <template v-else-if="lamina.figure !== null">
                  <div v-if="lamina.figure.kind === 'bloques'" class="blocks">
                    <div v-for="(blk, b) in lamina.figure.items" :key="b" class="blk">
                      <span class="n">{{ b + 1 }}</span>
                      <div>
                        <div class="role">{{ blk.label }}</div>
                        <div class="name">{{ blk.title }}</div>
                        <div class="desc">{{ blk.text }}</div>
                      </div>
                    </div>
                  </div>

                  <ul v-else-if="lamina.figure.kind === 'tipos'" class="types">
                    <li v-for="(t, b) in lamina.figure.items" :key="b" class="type">
                      <span class="mi">{{ t.icon }}</span
                      >{{ t.text }}
                    </li>
                  </ul>

                  <template v-else-if="lamina.figure.kind === 'semanas'">
                    <div class="weeks">
                      <i
                        v-for="(bar, b) in lamina.figure.bars"
                        :key="b"
                        :class="{ soft: bar.soft }"
                        :style="{ height: `${bar.height}%` }"
                      ></i>
                    </div>
                    <p class="weeks-cap">{{ lamina.figure.caption }}</p>
                  </template>

                  <template v-else-if="lamina.figure.kind === 'escalones'">
                    <div class="stairs" :class="{ labelled: stairsLabelled }">
                      <i
                        v-for="(bar, b) in lamina.figure.bars"
                        :key="b"
                        :class="{ on: bar.label !== null }"
                        :data-l="bar.label ?? undefined"
                        :style="{ height: `${bar.height}%` }"
                      ></i>
                    </div>
                    <div class="stairs-ends">
                      <span>{{ lamina.figure.ends[0] }}</span>
                      <span>{{ lamina.figure.ends[1] }}</span>
                    </div>
                  </template>

                  <div v-else-if="lamina.figure.kind === 'reglas'" class="rules">
                    <div v-for="(rule, b) in lamina.figure.items" :key="b" class="rule-i">
                      <span class="mi">{{ rule.icon }}</span
                      >{{ rule.text }}
                    </div>
                  </div>

                  <ul v-else-if="lamina.figure.kind === 'lista'" class="flist">
                    <li v-for="(row, b) in lamina.figure.items" :key="b">
                      <b>{{ row.title }}</b
                      ><span>{{ row.text }}</span>
                    </li>
                  </ul>

                  <ul v-else-if="lamina.figure.kind === 'aura'" class="earn">
                    <li v-for="(row, b) in lamina.figure.items" :key="b">
                      <span class="amt">{{ row.amount }}</span>
                      <div>
                        <b>{{ row.title }}</b
                        ><span class="d">{{ row.text }}</span>
                      </div>
                    </li>
                  </ul>

                  <div v-else-if="lamina.figure.kind === 'regalo'" class="gift">
                    <div v-for="(row, b) in lamina.figure.items" :key="b">
                      <span class="amt">{{ row.amount }}</span
                      >{{ row.text }}
                    </div>
                  </div>
                </template>
              </template>
            </template>

            <!-- Pregunta -->
            <template v-else-if="question">
              <div class="opts">
                <button
                  v-for="option in question.options"
                  :key="option"
                  type="button"
                  class="opt"
                  :class="optionView(question, option).cls"
                  @click.stop="emit('answer', option)"
                >
                  {{ option }}<span class="mi">{{ optionView(question, option).icon }}</span>
                </button>
              </div>
              <p
                v-if="state.feedback !== null"
                class="feedback show"
                :class="state.feedback.correct ? 'ok' : 'bad'"
              >
                <b>{{ state.feedback.correct ? CAMINO_FEEDBACK.ok : CAMINO_FEEDBACK.bad }}</b>
                {{ state.feedback.text }}
              </p>
            </template>

            <!-- Objetivo y dolor -->
            <template v-else-if="choice">
              <div class="opts" :class="{ tight: choice.kind === 'dolor' }">
                <button
                  v-for="option in choice.options"
                  :key="option.key"
                  type="button"
                  class="opt"
                  :class="optionView(choice, option.key).cls"
                  @click.stop="emit('answer', option.key)"
                >
                  {{ option.label
                  }}<span class="mi">{{ optionView(choice, option.key).icon }}</span>
                </button>
              </div>
              <p v-if="choice.kind === 'dolor' && canAdvance" class="reflect">
                {{ choice.answer }}
              </p>
            </template>

            <button
              v-if="(question || choice) && canAdvance && screen.primary !== null"
              type="button"
              class="btn"
              @click.stop="emit('primary')"
            >
              {{ screen.primary }}
            </button>
          </div>
        </div>

        <!-- Pasos con capturas (solo láminas con pasos) -->
        <template v-if="lamina && hasSteps">
          <template v-for="(step, i) in lamina.steps" :key="i">
            <div class="step">
              <span class="n">{{ step.n }}</span>
              <span class="step-text"><CaminoRich :text="step.text" /></span>
            </div>
            <div
              v-if="step.image !== null && imageUrl(step.image.src) !== null"
              class="shot"
              :class="step.image.size === 'full' ? '' : step.image.size"
            >
              <div class="in">
                <img :src="imageUrl(step.image.src) ?? undefined" :alt="step.image.alt" />
                <div
                  v-if="step.image.ring !== null"
                  class="ring"
                  :style="{
                    left: `${step.image.ring.left}%`,
                    top: `${step.image.ring.top}%`,
                    width: `${step.image.ring.width}%`,
                    height: `${step.image.ring.height}%`,
                  }"
                ></div>
              </div>
            </div>
          </template>
        </template>
      </div>

      <div v-if="screen.hint !== null" class="hint">{{ screen.hint }}</div>
    </template>
  </div>
</template>

<script setup lang="ts">
// Las pantallas del reproductor de Tu camino (47 pantallas, sketches 063 a 069). Solo dibuja: todo texto
// llega de `camino-content.ts`, toda decisión sale de `player.ts` y `screen-view.ts`, y los toques se
// avisan por eventos. Sin medir el layout desde JS: todo lo resuelve el CSS.
import { computed } from 'vue'
import {
  CAMINO_FEEDBACK,
  CAMINO_SKIP_LABEL,
  type CaminoChapter,
  type CaminoScreen,
} from '../camino-content'
import { caminoImageUrl } from '../camino-images'
import {
  caminoCanAdvance,
  caminoCloseCoin,
  caminoSkipAvailable,
  caminoTapAdvances,
  type CaminoPlayerMode,
  type CaminoPlayerState,
} from '../player'
import {
  caminoDots,
  caminoFlow,
  caminoIsFinalClose,
  caminoKicker,
  caminoOptionView,
  caminoRomanClass,
} from '../screen-view'
import { caminoVisualFor } from '../camino-visuals'
import CaminoApertura from './CaminoApertura.vue'
import CaminoBackdrop from './CaminoBackdrop.vue'
import CaminoRich from './CaminoRich.vue'

type Kind<K extends CaminoScreen['kind']> = Extract<CaminoScreen, { kind: K }>

const props = withDefaults(
  defineProps<{
    chapter: CaminoChapter
    screen: CaminoScreen
    /** Posición 0-based de la pantalla dentro de las que muestra el modo. */
    index: number
    total: number
    state: CaminoPlayerState
    mode: CaminoPlayerMode
    /** Solo la apertura: cuadros quietos para las capturas de desarrollo. */
    still: 'fa1' | 'fa2' | 'final' | null
    /** Links del cierre (solo El método, 228-28): botones debajo del botón principal. */
    links?: readonly { label: string; routeName: string }[]
    /** Título de esos links. */
    linksTitle?: string | null
    /** Aura que acreditó el servidor al completar este capítulo (la moneda del cierre); null = no se sabe. */
    awarded?: number | null
  }>(),
  { links: () => [], linksTitle: null, awarded: null },
)

const emit = defineEmits<{
  next: []
  skip: []
  answer: [choice: string]
  primary: []
  secondary: []
  link: [routeName: string]
}>()

const aperture = computed<Kind<'apertura'> | null>(() =>
  props.screen.kind === 'apertura' ? props.screen : null,
)
const closing = computed<Kind<'bienvenida' | 'cierre'> | null>(() =>
  props.screen.kind === 'bienvenida' || props.screen.kind === 'cierre' ? props.screen : null,
)
const lamina = computed<Kind<'lamina'> | null>(() =>
  props.screen.kind === 'lamina' ? props.screen : null,
)
const question = computed<Kind<'pregunta'> | null>(() =>
  props.screen.kind === 'pregunta' ? props.screen : null,
)
const choice = computed<Kind<'objetivo'> | Kind<'dolor'> | null>(() =>
  props.screen.kind === 'objetivo' || props.screen.kind === 'dolor' ? props.screen : null,
)

const dots = computed(() => caminoDots(props.total, props.index))
const skipVisible = computed(() => caminoSkipAvailable(props.screen, props.mode))
const canAdvance = computed(() => caminoCanAdvance(props.screen, props.state))
const visual = computed(() => caminoVisualFor(props.chapter.sketch, props.screen.n))
const kicker = computed(() => caminoKicker(props.screen))
const isFinal = computed(() => caminoIsFinalClose(props.screen))
const closeCoin = computed(() => caminoCloseCoin(props.screen, props.awarded))
const hasSteps = computed(() => (lamina.value?.steps.length ?? 0) > 0)

const flow = computed(() =>
  lamina.value
    ? caminoFlow(
        lamina.value.paragraphs.length,
        lamina.value.figure !== null,
        lamina.value.figureAt,
      )
    : [],
)

/** Los escalones con etiqueta («tu versión») dejan lugar arriba, como en el HTML. */
const stairsLabelled = computed(() => {
  const figure = lamina.value?.figure
  return figure?.kind === 'escalones' && figure.bars.some((bar) => bar.label !== null)
})

const welcomeWidth = computed(() =>
  visual.value.welcomeBodyWidth !== undefined ? `${visual.value.welcomeBodyWidth}px` : undefined,
)

function bodyStyle(index: number): Record<string, string> {
  const gap = visual.value.bodyGaps?.[index]
  const style: Record<string, string> = {}
  if (gap?.top !== undefined) style.marginTop = `${gap.top}px`
  if (gap?.bottom !== undefined) style.marginBottom = `${gap.bottom}px`
  return style
}

function romanClass(screen: Kind<'bienvenida' | 'cierre'>, i: number): string {
  return caminoRomanClass(screen.romanStates[i])
}

function optionView(screen: CaminoScreen, option: string): ReturnType<typeof caminoOptionView> {
  return caminoOptionView(screen, props.state.answers, option)
}

function imageUrl(src: string): string | null {
  return caminoImageUrl(src)
}

/** Un toque en cualquier parte avanza solo en las pantallas con «toque para seguir» (la apertura lo maneja sola). */
function onTap(): void {
  if (props.screen.kind === 'apertura') return
  if (caminoTapAdvances(props.screen)) emit('next')
}
</script>

<style lang="scss" scoped>
// Tokens, tipografías y medidas copiados de los sketches 063 a 069 (mismo nombre de clase).
.camino-screen {
  --charcoal: #2e2a26;
  --terra: #96593a;
  --btn-a: #a35f3c;
  --btn-b: #7e4529;
  --cream: #f0e6d6;
  --cream-2: #e3c9a8;
  --cream-3: #c9bba6;
  --bronze: #d4b896;
  --glass: rgba(44, 35, 24, 0.78);
  --sage: #8fc79a;
  --neg: #ff9b94;
  --gold-bright: #f0d58f;

  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--charcoal);
  font-family: 'Geologica', sans-serif;
  box-sizing: border-box;
}

.camino-screen *,
.camino-screen *::before,
.camino-screen *::after {
  box-sizing: border-box;
}

.mi {
  font-family: 'Material Icons';
  font-weight: normal;
  font-style: normal;
  font-size: 20px;
  line-height: 1;
  display: inline-block;
  font-feature-settings: 'liga';
}

// Arriba: puntos de avance + saltear (siempre encima de todo, con zona de toque amplia)
.top {
  position: absolute;
  left: 0;
  right: 0;
  top: var(--camino-safe-top, env(safe-area-inset-top, 0px));
  height: 52px;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dots {
  display: flex;
  gap: 8px;
}

.dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid rgba(240, 230, 214, 0.45);
}

.dots i.done {
  background: var(--terra);
  border-color: var(--terra);
}

.dots i.now {
  background: var(--terra);
  border-color: var(--terra);
  transform: scale(1.35);
}

.skip {
  position: absolute;
  right: 14px;
  top: 13px;
  padding: 4px 8px;
  border: 0;
  background: none;
  cursor: pointer;
  font:
    500 14px 'Geologica',
    sans-serif;
  color: rgba(240, 230, 214, 0.75);
}

.skip::after {
  content: '';
  position: absolute;
  inset: -10px;
}

.hint {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(22px + var(--camino-safe-bottom, env(safe-area-inset-bottom, 0px)));
  text-align: center;
  font:
    500 11px 'Geologica',
    sans-serif;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: rgba(240, 230, 214, 0.5);
  z-index: 5;
}

// Tarjeta de vidrio con borde cobrizo
.frame {
  position: relative;
  border-radius: 21px;
  padding: 1.5px;
  background: linear-gradient(
    115deg,
    #4a3a2b 0%,
    #a35f3c 30%,
    #f0d2b4 45%,
    #a35f3c 60%,
    #4a3a2b 100%
  );
  background-size: 250% 250%;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.4);
}

.card {
  position: relative;
  overflow: hidden;
  border-radius: 20px;
  background: var(--glass);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--cream);
  padding: 20px 18px 18px;
}

.card::after {
  content: '';
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, #a35f3c, #e9bf9b, #a35f3c, transparent);
  opacity: 0.9;
}

.frame-line {
  font:
    italic 500 16px/1.35 'Cormorant Garamond',
    serif;
  color: var(--cream-3);
  margin: 0 0 6px;
  text-align: center;
}

.q-title {
  font:
    700 20px/1.3 'Montserrat',
    sans-serif;
  color: var(--cream);
  // Quasar le pone letter-spacing a los h2: el sketch (sin Quasar) no lo tiene.
  letter-spacing: normal;
  margin: 0 0 16px;
  text-align: center;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.5);
}

.body {
  font:
    400 15px/1.55 'Geologica',
    sans-serif;
  color: var(--cream-3);
  margin: 0;
  text-align: center;
}

.btn {
  display: block;
  width: 100%;
  border: 0;
  cursor: pointer;
  text-align: center;
  margin-top: 16px;
  padding: 14px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  color: #fff;
  font:
    500 16px 'Geologica',
    sans-serif;
  box-shadow: 0 6px 18px rgba(126, 69, 41, 0.45);
}

// Pasos con capturas
.col {
  position: absolute;
  left: 20px;
  right: 20px;
  top: calc(52px + var(--camino-safe-top, env(safe-area-inset-top, 0px)));
  bottom: 44px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  z-index: 4;
}

.step {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--cream);
  font:
    700 16px 'Montserrat',
    sans-serif;
  margin-bottom: -4px;
}

.step .n {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font:
    700 14px 'Montserrat',
    sans-serif;
  color: #fff;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  box-shadow: 0 3px 10px rgba(126, 69, 41, 0.5);
}

.shot {
  position: relative;
  border-radius: 14px;
  padding: 1.5px;
  background: linear-gradient(
    115deg,
    #4a3a2b 0%,
    #a35f3c 30%,
    #f0d2b4 45%,
    #a35f3c 60%,
    #4a3a2b 100%
  );
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
}

.shot .in {
  position: relative;
  border-radius: 12.5px;
  overflow: hidden;
}

.shot img {
  display: block;
  width: 100%;
}

.shot.tall {
  width: 84%;
  align-self: center;
}

.shot.mid {
  width: 62%;
  align-self: center;
}

.ring {
  position: absolute;
  border: 2.5px solid #f0d2b4;
  border-radius: 999px;
  box-shadow:
    0 0 0 3px rgba(150, 89, 58, 0.85),
    0 0 22px rgba(240, 210, 180, 0.65);
  animation: pulse 1.8s ease-in-out infinite;
  pointer-events: none;
}

@keyframes pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.06);
  }
}

// Preguntas, objetivo y dolor
.q-wrap {
  position: absolute;
  left: 20px;
  right: 20px;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  z-index: 4;
}

.opts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  border-radius: 10px;
  background: rgba(46, 42, 38, 0.5);
  border: 1px solid rgba(240, 230, 214, 0.22);
  color: var(--cream);
  font:
    500 15px/1.4 'Geologica',
    sans-serif;
  text-align: left;
  cursor: pointer;
}

.opt .mi {
  font-size: 20px;
  opacity: 0;
  margin-left: 8px;
}

.opt.pick {
  border-color: transparent;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  color: #fff;
  box-shadow: 0 4px 14px rgba(126, 69, 41, 0.35);
}

.opt.pick .mi {
  opacity: 1;
  color: #fff;
}

.opt.ok {
  border-color: var(--sage);
  background: rgba(143, 199, 154, 0.14);
  color: #d9f0dd;
}

.opt.ok .mi {
  opacity: 1;
  color: var(--sage);
}

.opt.bad {
  border-color: rgba(255, 155, 148, 0.55);
  background: rgba(255, 155, 148, 0.08);
  color: var(--neg);
  text-decoration: line-through;
}

.opt.bad .mi {
  opacity: 1;
  color: var(--neg);
}

.opt.dim {
  opacity: 0.4;
}

.opts.tight .opt {
  min-height: 44px;
  font-size: 14.5px;
}

.feedback {
  display: block;
  margin: 14px 2px 0;
  font:
    400 14px/1.5 'Geologica',
    sans-serif;
  color: var(--cream-3);
  text-align: center;
}

.feedback b {
  font-weight: 500;
}

.feedback.ok b {
  color: var(--sage);
}

.feedback.bad b {
  color: var(--neg);
}

.reflect {
  display: block;
  margin: 14px 4px 0;
  font:
    italic 500 18px/1.35 'Cormorant Garamond',
    serif;
  color: var(--cream-2);
  text-align: center;
}

// Bienvenida y cierre
.close-wrap {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0 30px 80px;
  z-index: 4;
}

.coin {
  width: 148px;
  height: 148px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 35% 30%, #f8e7b4 0%, #e3c278 45%, #b8913f 100%);
  box-shadow:
    0 0 0 6px rgba(240, 213, 143, 0.18),
    0 0 60px rgba(240, 213, 143, 0.4),
    inset 0 -6px 14px rgba(120, 84, 20, 0.35);
  color: #5a3d12;
  transition: opacity 0.35s ease;
}

.coin--hidden {
  // Sin monto: el lugar queda (el cierre no salta cuando llega la respuesta) pero no se ve nada.
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .coin {
    transition: none;
  }
}

.coin .num {
  font:
    800 52px/1 'Montserrat',
    sans-serif;
  letter-spacing: -0.02em;
}

.coin .num sup {
  font-size: 24px;
  margin-left: 2px;
}

.coin .lab {
  font:
    700 11px 'Montserrat',
    sans-serif;
  letter-spacing: 0.3em;
  margin-top: 4px;
}

.close-wrap .frame-line {
  margin-top: 0;
  font-size: 18px;
}

.close-wrap .coin + .frame-line {
  margin-top: 30px;
}

.close-t {
  font:
    800 26px/1.15 'Montserrat',
    sans-serif;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #f2ede5;
  margin: 0 0 10px;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}

.welcome .close-t {
  font-size: 30px;
}

.close-cta {
  position: absolute;
  left: 24px;
  right: 24px;
  bottom: calc(36px + var(--camino-safe-bottom, env(safe-area-inset-bottom, 0px)));
  z-index: 5;
}

.close-cta .btn {
  margin: 0;
}

// Links del cierre de El método (228-28): un título chico y un botón fantasma por pantalla, debajo del principal.
.close-links {
  margin-top: 6px;
}

.close-links-t {
  margin: 8px 0 0;
  text-align: center;
  font:
    italic 500 16px/1.3 'Cormorant Garamond',
    serif;
  color: var(--bronze);
}

.close-links .ghost {
  margin-top: 0;
  padding: 9px 12px;
}

.ghost {
  display: block;
  width: 100%;
  border: 0;
  background: none;
  cursor: pointer;
  text-align: center;
  margin-top: 10px;
  padding: 12px;
  font:
    500 15px 'Geologica',
    sans-serif;
  color: rgba(240, 230, 214, 0.75);
}

.romans {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-bottom: 26px;
}

.romans i {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font:
    700 12px 'Montserrat',
    sans-serif;
  font-style: normal;
  color: rgba(240, 230, 214, 0.55);
  border: 1.5px solid rgba(240, 230, 214, 0.3);
}

.romans i.done {
  color: #fff;
  border-color: transparent;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  box-shadow: 0 3px 10px rgba(126, 69, 41, 0.5);
}

.romans i.now {
  box-shadow:
    0 0 0 3px rgba(240, 210, 180, 0.35),
    0 0 22px rgba(240, 210, 180, 0.45);
}

.romans i.next {
  color: var(--cream);
  border-color: rgba(240, 210, 180, 0.8);
  box-shadow:
    0 0 0 3px rgba(150, 89, 58, 0.6),
    0 0 22px rgba(240, 210, 180, 0.45);
}

// El último cierre (VII): romanos y moneda juntos
.final .romans {
  margin-bottom: 22px;
}

.final .coin {
  margin-bottom: 4px;
}

.final .coin + .frame-line {
  // Más específico que `.close-wrap .coin + .frame-line` (30px): en el sketch 069 el último cierre usa 24px.
  margin-top: 24px;
}

// Los cuatro bloques
.blocks {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.blk {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 12px;
  background: rgba(46, 42, 38, 0.5);
  border: 1px solid rgba(240, 230, 214, 0.22);
  text-align: left;
}

.blk .n {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font:
    700 14px 'Montserrat',
    sans-serif;
  color: #fff;
  background: linear-gradient(135deg, var(--btn-a), var(--btn-b));
  box-shadow: 0 3px 10px rgba(126, 69, 41, 0.5);
}

.blk .role {
  font:
    700 11px 'Montserrat',
    sans-serif;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #d9a27f;
}

.blk .name {
  font:
    700 17px/1.25 'Montserrat',
    sans-serif;
  color: var(--cream);
  margin-top: 1px;
}

.blk .desc {
  font:
    400 13.5px/1.4 'Geologica',
    sans-serif;
  color: var(--cream-3);
  margin-top: 2px;
}

// Tipos de día
.types {
  list-style: none;
  margin: 2px 0 0;
  padding: 0;
}

.type {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 11px 0;
  font:
    700 16px 'Montserrat',
    sans-serif;
  color: var(--cream);
}

.type + .type {
  border-top: 1px solid rgba(240, 230, 214, 0.12);
}

.type .mi {
  font-size: 19px;
  color: #d9a27f;
}

// Ninguna semana es igual
.weeks {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 9px;
  height: 96px;
  margin: 18px 0 6px;
}

.weeks i {
  width: 22px;
  border-radius: 6px 6px 3px 3px;
  background: linear-gradient(180deg, #c98a63, var(--btn-b));
  box-shadow: 0 3px 10px rgba(126, 69, 41, 0.35);
}

.weeks i.soft {
  background: linear-gradient(180deg, rgba(240, 230, 214, 0.35), rgba(240, 230, 214, 0.12));
  box-shadow: none;
}

.weeks-cap {
  font:
    italic 500 15px 'Cormorant Garamond',
    serif;
  color: var(--cream-3);
  text-align: center;
  margin: 0 0 14px;
}

// Escalones de la ruta
.stairs {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
  height: 110px;
  margin: 16px 0 4px;
}

.stairs.labelled {
  margin-top: 30px;
}

.stairs i {
  position: relative;
  width: 44px;
  border-radius: 8px 8px 3px 3px;
  background: linear-gradient(180deg, rgba(240, 230, 214, 0.32), rgba(240, 230, 214, 0.1));
  border: 1px solid rgba(240, 230, 214, 0.18);
}

.stairs i.on {
  background: linear-gradient(180deg, #c98a63, var(--btn-b));
  border-color: transparent;
  box-shadow:
    0 0 0 3px rgba(150, 89, 58, 0.55),
    0 0 20px rgba(240, 210, 180, 0.45);
}

.stairs i.on::after {
  content: attr(data-l);
  position: absolute;
  left: 50%;
  top: -24px;
  transform: translateX(-50%);
  white-space: nowrap;
  font:
    700 10.5px 'Montserrat',
    sans-serif;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #f0d2b4;
}

.stairs-ends {
  display: flex;
  justify-content: space-between;
  width: 252px;
  margin: 0 auto 16px;
  font:
    italic 500 15px 'Cormorant Garamond',
    serif;
  color: var(--cream-3);
}

// Las reglas
.rules {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px 8px;
  margin: 18px 0 16px;
}

.rule-i {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  font:
    500 13.5px 'Geologica',
    sans-serif;
  color: var(--cream-2);
}

.rule-i .mi {
  font-size: 26px;
  color: #d9a27f;
}

// La lista
.flist {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  text-align: left;
}

.flist li {
  padding: 10px 2px;
}

.flist li + li {
  border-top: 1px solid rgba(240, 230, 214, 0.12);
}

.flist b {
  display: block;
  font:
    700 16px 'Montserrat',
    sans-serif;
  color: var(--cream);
  letter-spacing: 0.02em;
}

.flist span {
  display: block;
  font:
    400 13.5px/1.4 'Geologica',
    sans-serif;
  color: var(--cream-3);
  margin-top: 2px;
}

// Cómo se suma el Aura y regalar Aura
.earn {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
  text-align: left;
}

.earn li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 2px;
}

.earn li + li {
  border-top: 1px solid rgba(240, 230, 214, 0.12);
}

.earn .amt {
  flex: none;
  min-width: 58px;
  text-align: center;
  padding: 6px 8px;
  border-radius: 999px;
  font:
    800 15px 'Montserrat',
    sans-serif;
  color: #5a3d12;
  background: radial-gradient(circle at 35% 30%, #f8e7b4 0%, #e3c278 55%, #b8913f 100%);
  box-shadow: 0 0 14px rgba(240, 213, 143, 0.3);
}

.earn b {
  display: block;
  font:
    700 16px 'Montserrat',
    sans-serif;
  color: var(--cream);
}

.earn span.d {
  display: block;
  font:
    400 13.5px/1.4 'Geologica',
    sans-serif;
  color: var(--cream-3);
  margin-top: 2px;
}

.gift {
  display: flex;
  justify-content: center;
  gap: 22px;
  margin: 14px 0 16px;
}

.gift div {
  text-align: center;
  font:
    500 13px 'Geologica',
    sans-serif;
  color: var(--cream-3);
}

.gift .amt {
  display: block;
  margin: 0 auto 6px;
  width: 58px;
  padding: 6px 0;
  border-radius: 999px;
  font:
    800 15px 'Montserrat',
    sans-serif;
  color: #5a3d12;
  background: radial-gradient(circle at 35% 30%, #f8e7b4 0%, #e3c278 55%, #b8913f 100%);
  box-shadow: 0 0 14px rgba(240, 213, 143, 0.3);
}
</style>
