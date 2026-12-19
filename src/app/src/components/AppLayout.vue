<script setup lang="ts">
import AppHeader from './AppHeader.vue'
import AppFooter from './AppFooter.vue'
import AppError from './AppError.vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useSidebar } from '../composables/useSidebar'
import { useShell } from '../composables/useShell'
import ShellMainNav from './shell/ShellMainNav.vue'
import ShellTopbar from './shell/ShellTopbar.vue'
import ShellDevicePreview from './shell/ShellDevicePreview.vue'
import { SHELL_TOPBAR_HEIGHT } from '../utils/shell'

defineProps<{
  title?: string
  open: boolean
}>()

const { sidebarStyle } = useSidebar()

// Elkedai shell (studio.elkedai.shell): main nav + top bar; this panel sits right of the nav, below the bar.
const shell = useShell()
const route = useRoute()
// The review/publish flow keeps its own header (back, publish) inside the panel.
const showHeader = computed(() => !shell.enabled.value || ['review', 'success', 'error'].includes(route.name as string))
const panelStyle = computed(() => shell.enabled.value
  ? { ...sidebarStyle.value, left: `${shell.navWidth.value}px`, top: `${SHELL_TOPBAR_HEIGHT}px` }
  : sidebarStyle.value)

function onBeforeEnter(el: Element) {
  const element = el as HTMLElement
  element.style.transform = 'translateX(-100%)'
  element.style.opacity = '0'
}

function onEnter(el: Element, done: () => void) {
  const element = el as HTMLElement

  element.style.transition = 'transform 0.3s ease'

  // Small delay for the browser to render the initial state (else transition is not applied on enter)
  setTimeout(() => {
    element.style.transform = 'translateX(0)'
    element.style.opacity = '1'
  }, 10)

  setTimeout(() => {
    // Elkedai: drop the inline transition so the shell's class transition (left) applies afterwards, and the
    // transform: any transform makes the panel the containing block of position:fixed children, which puts the
    // editor's drag handle (positioned for the viewport) off by the panel's offset.
    element.style.transition = ''
    element.style.transform = ''
    done()
  }, 300)
}

function onLeave(el: Element, done: () => void) {
  const element = el as HTMLElement

  element.style.transition = 'transform 0.3s ease'
  element.style.transform = 'translateX(-100%)'

  setTimeout(done, 300)
}
</script>

<template>
  <template v-if="open && shell.enabled.value">
    <ShellMainNav />
    <ShellTopbar />
    <ShellDevicePreview />
  </template>
  <Transition
    :css="false"
    @before-enter="onBeforeEnter"
    @enter="onEnter"
    @leave="onLeave"
  >
    <div
      v-if="open"
      v-show="!shell.enabled.value || shell.panelOpen.value"
      class="fixed top-0 bottom-0 left-0 border-r border-default flex flex-col max-w-full bg-default z-[-1]"
      :class="{ 'motion-safe:transition-[left] motion-safe:duration-200 motion-safe:ease-[ease]': shell.enabled.value && !shell.isResizingNav.value }"
      :style="panelStyle"
    >
      <!-- This is needed for the Monaco editor to be able to position the portal correctly -->
      <div class="monaco-editor">
        <div id="monaco-portal" />
      </div>

      <AppHeader v-if="showHeader" />

      <div class="flex-1 overflow-y-auto relative">
        <slot />
      </div>

      <AppBanner />
      <AppError />
      <AppFooter v-if="!shell.enabled.value" />

      <AppResizeHandle />
    </div>
  </Transition>
</template>
