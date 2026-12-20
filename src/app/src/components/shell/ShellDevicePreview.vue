<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { useShell } from '../../composables/useShell'
import { useSidebar } from '../../composables/useSidebar'
import { useStudio } from '../../composables/useStudio'
import { deviceLayout, SHELL_DEVICES, SHELL_TOPBAR_HEIGHT } from '../../utils/shell'

// Elkedai shell: device preview. Covers the site area with the current page in an iframe at the device's viewport
// (real breakpoints; scaled as a whole when it does not fit), in an Apple-style frame: a phone with Dynamic Island
// and status bar, a tablet, or a Safari-like browser window. In dev mode content edits reach the iframe through
// Nuxt Content's live reload; Studio itself does not start inside the iframe (see utils/frame.ts in the module).
// Click-to-edit listeners bind when the framed page reports its labels are on (nuxt-studio-frame-labels, before
// images finish loading) and again on load; the host binds a document only once.

const { device, orientation, previewPath, navWidth, panelOpen } = useShell()
const { sidebarWidth } = useSidebar()
const { host } = useStudio()

// Closing the preview puts the site back in view: outline the section there again.
watch(device, async (next) => {
  if (next !== 'off') return
  await nextTick()
  host.ui.refreshSectionHighlight()
})
const { width: windowWidth, height: windowHeight } = useWindowSize()

/** iPhone status bar (time, signal, battery) above the page, in the phone's own CSS pixels. */
const STATUS_BAR = 54

const areaLeft = computed(() => navWidth.value + (panelOpen.value ? sidebarWidth.value : 0))
const area = computed(() => ({
  width: Math.max(0, windowWidth.value - areaLeft.value),
  height: Math.max(0, windowHeight.value - SHELL_TOPBAR_HEIGHT),
}))
const layout = computed(() => deviceLayout(area.value, device.value, orientation.value))
const landscape = computed(() => orientation.value === 'landscape' && device.value !== 'desktop')
const spec = computed(() => device.value === 'off' ? null : SHELL_DEVICES[device.value])
const label = computed(() => ({ off: '', desktop: 'desktop', tablet: 'tablet', mobile: 'mobiel' })[device.value])
// Like on an iPhone, the status bar is gone in landscape.
const statusBar = computed(() => device.value === 'mobile' && !landscape.value ? STATUS_BAR : 0)
// In landscape Safari keeps the strip with the Dynamic Island free, on both sides.
const sideInset = computed(() => device.value === 'mobile' && landscape.value ? STATUS_BAR - 6 : 0)
const address = computed(() => `${window.location.host}${previewPath.value === '/' ? '' : previewPath.value}`)

/** Edge buttons: portrait position along an edge, mapped to the turned edge in landscape. */
type Edge = 'left' | 'right' | 'top' | 'bottom'
const TURNED: Record<Edge, Edge> = { left: 'bottom', right: 'top', top: 'left', bottom: 'right' }
const EDGE_CLASS: Record<Edge, string> = {
  left: '-left-[3px] w-[3px] rounded-l-sm bg-gradient-to-l',
  right: '-right-[3px] w-[3px] rounded-r-sm bg-gradient-to-r',
  top: '-top-[3px] h-[3px] rounded-t-sm bg-gradient-to-t',
  bottom: '-bottom-[3px] h-[3px] rounded-b-sm bg-gradient-to-b',
}
const buttons = computed(() => {
  const portrait: { edge: Edge, at: number, size: number }[] = device.value === 'mobile'
    ? [{ edge: 'left', at: 17, size: 4 }, { edge: 'left', at: 24, size: 8 }, { edge: 'left', at: 34, size: 8 }, { edge: 'right', at: 27, size: 11 }]
    : [{ edge: 'top', at: 84, size: 7 }, { edge: 'right', at: 8, size: 5 }, { edge: 'right', at: 14, size: 5 }]
  return portrait.map(({ edge, at, size }) => {
    // Turning anticlockwise: a point along the top edge (from the left) ends up on the left edge, from the bottom.
    const side = landscape.value ? TURNED[edge] : edge
    const along = landscape.value && edge === 'top' ? 100 - at - size : at
    const vertical = side === 'left' || side === 'right'
    return {
      class: EDGE_CLASS[side],
      style: vertical ? { top: `${along}%`, height: `${size}%` } : { left: `${along}%`, width: `${size}%` },
    }
  })
})

const px = (value: number) => `${value}px`
/** Body radius shrinks with the device so a small preview keeps its shape. */
const radius = (value: number) => px(Math.round(value * Math.max(0.6, layout.value?.scale ?? 1)))
</script>

<template>
  <div
    v-if="layout && spec"
    class="fixed right-0 bottom-0 z-[5] overflow-hidden bg-[radial-gradient(ellipse_at_top,var(--ui-bg-elevated),var(--ui-bg-muted))]"
    :style="{ left: px(areaLeft), top: px(SHELL_TOPBAR_HEIGHT) }"
  >
    <!-- Desktop: Safari-like window. -->
    <div
      v-if="device === 'desktop'"
      class="absolute flex flex-col overflow-hidden bg-white ring-1 ring-black/10 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.25),0_8px_20px_-8px_rgb(0_0_0/0.15)]"
      :style="{ left: px(layout.frame.left), top: px(layout.frame.top), width: px(layout.frame.width), height: px(layout.frame.height), borderRadius: px(spec.radius) }"
    >
      <div
        class="relative flex shrink-0 items-center border-b border-black/10 bg-[#f6f6f6] px-4"
        :style="{ height: px(spec.bar) }"
        aria-hidden="true"
      >
        <div class="flex gap-2">
          <span class="size-3 rounded-full bg-[#ff5f57] ring-1 ring-black/10" />
          <span class="size-3 rounded-full bg-[#febc2e] ring-1 ring-black/10" />
          <span class="size-3 rounded-full bg-[#28c840] ring-1 ring-black/10" />
        </div>
        <div class="absolute left-1/2 flex h-[26px] w-[45%] max-w-[440px] -translate-x-1/2 items-center justify-center gap-1.5 rounded-lg bg-black/[0.06] px-3 text-[11px] text-[#6e6e73]">
          <UIcon
            name="i-lucide-lock"
            class="size-3 shrink-0"
          />
          <span class="truncate">{{ address }}</span>
        </div>
      </div>
      <div class="relative flex-1 overflow-hidden">
        <iframe
          :src="previewPath"
          data-studio-preview
          :title="`Voorbeeld van de pagina op ${label}`"
          class="absolute top-0 left-0 block border-0 origin-top-left"
          :style="{ width: px(layout.viewport.width), height: px(layout.viewport.height), transform: `scale(${layout.scale})` }"
          @load="host.ui.refreshSectionHighlight()"
          @nuxt-studio-frame-labels="host.ui.refreshSectionHighlight()"
        />
      </div>
    </div>

    <!-- Phone and tablet: titanium band, black bezel, rounded screen. -->
    <div
      v-else
      class="absolute p-[3px] bg-[linear-gradient(145deg,#5b5b60,#2c2c2e_35%,#1c1c1e_65%,#48484c)] shadow-[0_30px_70px_-20px_rgb(0_0_0/0.45),0_10px_24px_-10px_rgb(0_0_0/0.3)]"
      :style="{ left: px(layout.frame.left), top: px(layout.frame.top), width: px(layout.frame.width), height: px(layout.frame.height), borderRadius: radius(spec.radius) }"
    >
      <!-- Side buttons (decorative); in landscape the device is turned a quarter anticlockwise. -->
      <span
        v-for="(button, i) in buttons"
        :key="i"
        class="absolute from-[#5b5b60] to-[#3a3a3c]"
        :class="button.class"
        :style="button.style"
        aria-hidden="true"
      />

      <div
        class="relative size-full bg-black"
        :style="{ borderRadius: radius(spec.radius - 3), padding: px(spec.bezel - 3) }"
      >
        <!-- Tablet: front camera in the top bezel. -->
        <span
          v-if="device === 'tablet'"
          class="absolute size-1.5 rounded-full bg-[#1c1c2a] ring-1 ring-white/10"
          :class="landscape ? 'top-1/2 -translate-y-1/2' : 'left-1/2 -translate-x-1/2'"
          :style="landscape ? { left: px((spec.bezel - 3) / 2 - 3) } : { top: px((spec.bezel - 3) / 2 - 3) }"
          aria-hidden="true"
        />
        <div
          class="relative size-full overflow-hidden bg-white"
          :style="{ borderRadius: radius(spec.screenRadius) }"
        >
          <!-- Phone in landscape: Dynamic Island on the left, over the page. -->
          <span
            v-if="device === 'mobile' && landscape"
            class="absolute top-1/2 z-10 -translate-y-1/2 rounded-full bg-black"
            :style="{ left: px(11 * layout.scale), width: px(35 * layout.scale), height: px(124 * layout.scale) }"
            aria-hidden="true"
          />
          <!-- Phone: status bar with Dynamic Island, the page starts below it. -->
          <div
            v-if="statusBar"
            class="absolute inset-x-0 top-0 z-10 origin-top-left text-black"
            :style="{ width: px(layout.viewport.width), height: px(statusBar), transform: `scale(${layout.scale})` }"
            aria-hidden="true"
          >
            <span class="absolute left-[34px] top-[17px] text-[16px] font-semibold tracking-tight">9:41</span>
            <span class="absolute left-1/2 top-[11px] h-[35px] w-[124px] -translate-x-1/2 rounded-full bg-black" />
            <span class="absolute right-[30px] top-[19px] flex items-center gap-[6px]">
              <svg
                width="18"
                height="12"
                viewBox="0 0 18 12"
              ><rect
                x="0"
                y="8"
                width="3"
                height="4"
                rx="1"
              /><rect
                x="5"
                y="5.5"
                width="3"
                height="6.5"
                rx="1"
              /><rect
                x="10"
                y="3"
                width="3"
                height="9"
                rx="1"
              /><rect
                x="15"
                y="0"
                width="3"
                height="12"
                rx="1"
              /></svg>
              <svg
                width="16"
                height="12"
                viewBox="0 0 16 12"
              ><path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.7 10.7 0 0 0 8 .4C5.2.4 2.5 1.5.5 3.4l1.2 1.3A9 9 0 0 1 8 2.2Zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3A7.3 7.3 0 0 0 8 4C6.2 4 4.4 4.7 3.1 5.9l1.2 1.3c1-.9 2.3-1.4 3.7-1.4Zm0 3.5c-.6 0-1.2.2-1.6.6L8 11.6l1.6-1.7c-.4-.4-1-.6-1.6-.6Z" /></svg>
              <span class="relative flex h-[12px] w-[25px] items-center rounded-[4px] border border-black/40 p-[1.5px]">
                <span class="h-full w-[80%] rounded-[2px] bg-black" />
                <span class="absolute -right-[3.5px] h-[4px] w-[1.5px] rounded-r-sm bg-black/40" />
              </span>
            </span>
          </div>
          <iframe
            :src="previewPath"
            data-studio-preview
            :title="`Voorbeeld van de pagina op ${label}`"
            class="absolute block border-0 origin-top-left"
            :style="{
              top: px(statusBar * layout.scale),
              left: px(sideInset * layout.scale),
              width: px(layout.viewport.width - 2 * sideInset),
              height: px(layout.viewport.height - statusBar),
              transform: `scale(${layout.scale})`,
            }"
            @load="host.ui.refreshSectionHighlight()"
            @nuxt-studio-frame-labels="host.ui.refreshSectionHighlight()"
          />
        </div>
      </div>
    </div>
  </div>
</template>
