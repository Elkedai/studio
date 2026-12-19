<script setup lang="ts">
/**
 * Elkedai fork: full-screen focus point picker dialog, opened by the "Focuspunt kiezen" button under a
 * `<name>Focus` field (FormInput.vue, enabled with `studio.elkedai.focusPoint`). Styles: assets/css/focus-picker.css.
 */
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import type { FocusPoint } from '../../utils/image-focus'
import { FOCUS_DEFAULT, FOCUS_ZOOM_MAX, formatImageFocus, imageFocusStyle, normalizeFocus, parseImageFocus } from '../../utils/image-focus'

const props = defineProps<{ image: string, focus?: string }>()
const emit = defineEmits<{ done: [value: string], cancel: [] }>()

/** Circle diameter at zoom 1, as a fraction of the thumbnail height. */
const CIRCLE_BASE = 0.75
/** Handle position on the circle edge (radians, clockwise from 3 o'clock). */
const HANDLE_ANGLE = Math.PI / 6

// Background mosaic: crops in different aspect ratios.
const TILES = ['hero', 'tall', 'portrait', 'wide', 'square', 'square-sm', 'wide-2', 'square-2', 'square-sm-2']

const imageError = ref(false)
const initial = parseImageFocus(props.focus)
const point = ref<FocusPoint>({ ...initial })
const output = computed(() => formatImageFocus(point.value))
const status = ref('')

function setPoint(next: Partial<FocusPoint>) {
  point.value = normalizeFocus({ ...point.value, ...next })
  status.value = ''
}

// --- Thumbnail interaction ---
const area = ref<HTMLElement | null>(null)
let drag: 'point' | 'zoom' | null = null

function relative(event: PointerEvent) {
  const rect = area.value!.getBoundingClientRect()
  return { rect, x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function startDrag(event: PointerEvent, mode: 'point' | 'zoom') {
  drag = mode
  area.value?.setPointerCapture(event.pointerId)
  onPointerMove(event)
}

function onPointerMove(event: PointerEvent) {
  if (!drag) return
  const { rect, x, y } = relative(event)
  if (drag === 'point') {
    setPoint({ x: (x / rect.width) * 100, y: (y / rect.height) * 100 })
    return
  }
  // Zoom: dragging the handle closer to the centre shrinks the circle = zoom in.
  const cx = (point.value.x / 100) * rect.width
  const cy = (point.value.y / 100) * rect.height
  const distance = Math.max(1, Math.hypot(x - cx, y - cy))
  setPoint({ zoom: (CIRCLE_BASE * rect.height / 2) / distance })
}

function stopDrag() {
  drag = null
}

// Keyboard: arrows move 1%, Shift+arrows 10%; +/- zoom.
function onKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 10 : 1
  const { x, y, zoom } = point.value
  const actions: Record<string, Partial<FocusPoint>> = {
    'ArrowLeft': { x: x - step },
    'ArrowRight': { x: x + step },
    'ArrowUp': { y: y - step },
    'ArrowDown': { y: y + step },
    '+': { zoom: zoom + 0.1 },
    '=': { zoom: zoom + 0.1 },
    '-': { zoom: zoom - 0.1 },
  }
  const action = actions[event.key]
  if (!action) return
  event.preventDefault()
  setPoint(action)
}

const circleStyle = computed(() => ({
  left: `${point.value.x}%`,
  top: `${point.value.y}%`,
  height: `${(CIRCLE_BASE / point.value.zoom) * 100}%`,
}))

const handleStyle = computed(() => {
  // Radius as % of thumbnail height; converted to an offset from the centre.
  const radius = (CIRCLE_BASE / point.value.zoom) * 50
  return {
    'left': `${point.value.x}%`,
    'top': `${point.value.y}%`,
    'transform': `translate(-50%, -50%) rotate(${HANDLE_ANGLE}rad) translateX(var(--r)) rotate(${-HANDLE_ANGLE}rad)`,
    '--r': `calc(${radius / 100} * var(--area-h))`,
  }
})

// --- Actions ---
function cancel() {
  emit('cancel')
}

function reset() {
  point.value = { ...FOCUS_DEFAULT }
  status.value = 'Teruggezet naar het midden.'
}

function finish() {
  emit('done', output.value)
}

// Thumbnail height drives the handle offset (CSS var), kept in sync on resize.
const areaHeight = ref(0)
let observer: ResizeObserver | undefined
// Dialog keyboard handling: Escape closes, Tab stays inside the dialog.
const dialog = ref<HTMLElement | null>(null)
function onDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation() // don't also close the Studio popover
    cancel()
    return
  }
  if (event.key !== 'Tab' || !dialog.value) return
  const focusable = [...dialog.value.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  }
  else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

onMounted(() => {
  area.value?.focus()
  observer = new ResizeObserver(([entry]) => {
    areaHeight.value = entry?.contentRect.height ?? 0
  })
  watchEffect(() => {
    if (area.value) observer!.observe(area.value)
  })
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <!-- .stop on pointerdown/focusin: the open Studio popover would treat them as "outside" and close. -->
  <div
    ref="dialog"
    class="fp"
    role="dialog"
    aria-modal="true"
    aria-labelledby="fp-title"
    @keydown="onDialogKeydown"
    @pointerdown.stop
    @focusin.stop
  >
    <!-- Background: example crops -->
    <div
      class="fp__mosaic"
      aria-hidden="true"
    >
      <div
        v-for="tile in TILES"
        :key="tile"
        class="fp__tile"
        :class="`fp__tile--${tile}`"
      >
        <img
          v-if="!imageError"
          :src="image"
          alt=""
          :style="imageFocusStyle(point)"
        >
      </div>
    </div>

    <!-- Panel -->
    <div class="fp__panel">
      <div class="fp__body">
        <h2
          id="fp-title"
          class="fp__title"
        >
          Focuspunt
        </h2>
        <p class="fp__intro">
          Stel een focuspunt in zodat het onderwerp altijd in beeld blijft als de foto wordt bijgesneden.
        </p>

        <template v-if="imageError">
          <p
            class="fp__error"
            role="alert"
          >
            Afbeelding niet gevonden: {{ image }}
          </p>
          <div class="fp__actions">
            <button
              type="button"
              class="fp__btn"
              @click="cancel"
            >
              Sluiten
            </button>
          </div>
        </template>

        <template v-if="!imageError">
          <div
            ref="area"
            class="fp__thumb"
            :style="{ '--area-h': `${areaHeight}px` }"
            tabindex="0"
            role="group"
            :aria-label="`Focuspunt ${point.x}% horizontaal, ${point.y}% verticaal, zoom ${point.zoom.toFixed(1)}. Klik of sleep om te verplaatsen; pijltjestoetsen verplaatsen (Shift voor grotere stappen), plus en min zoomen.`"
            @pointerdown="startDrag($event, 'point')"
            @pointermove="onPointerMove"
            @pointerup="stopDrag"
            @pointercancel="stopDrag"
            @keydown="onKeydown"
          >
            <img
              :src="image"
              alt=""
              draggable="false"
              @error="imageError = true"
            >
            <span
              class="fp__circle"
              :style="circleStyle"
              aria-hidden="true"
            />
            <span
              class="fp__dot"
              :style="{ left: `${point.x}%`, top: `${point.y}%` }"
              aria-hidden="true"
            />
            <span
              class="fp__handle"
              :style="handleStyle"
              aria-hidden="true"
              @pointerdown.stop="startDrag($event, 'zoom')"
            />
          </div>

          <p
            class="fp__readout"
            aria-hidden="true"
          >
            <span>X {{ point.x }}%</span>
            <span>Y {{ point.y }}%</span>
            <span>Z {{ point.zoom.toFixed(1) }}</span>
          </p>

          <label
            for="fp-zoom"
            class="sr-only"
          >Zoom</label>
          <input
            id="fp-zoom"
            class="fp__slider"
            type="range"
            min="1"
            :max="FOCUS_ZOOM_MAX"
            step="0.1"
            :value="point.zoom"
            :aria-valuetext="`${point.zoom.toFixed(1)} keer`"
            @input="setPoint({ zoom: Number(($event.target as HTMLInputElement).value) })"
          >

          <div class="fp__actions">
            <button
              type="button"
              class="fp__btn"
              @click="cancel"
            >
              Annuleren
            </button>
            <button
              type="button"
              class="fp__btn"
              @click="reset"
            >
              Reset
            </button>
            <button
              type="button"
              class="fp__btn fp__btn--primary"
              @click="finish"
            >
              Klaar
            </button>
          </div>
          <p
            class="fp__status"
            role="status"
          >
            {{ status }}
          </p>
        </template>
      </div>
      <p class="fp__footer">
        Bijsnijvoorbeelden zijn ter indicatie
      </p>
    </div>
  </div>
</template>
