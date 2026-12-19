import { computed, ref, watch } from 'vue'
import { useLocalStorage, useMediaQuery } from '@vueuse/core'
import { createSharedComposable } from './createSharedComposable'
import { useStudio } from './useStudio'
import { useSidebar } from './useSidebar'
import { clampNavWidth, shellOffsets, SHELL_NAV_WIDTH, SHELL_RAIL_WIDTH, type ShellDevice, type ShellOrientation } from '../utils/shell'

// Elkedai: app shell (studio.elkedai.shell). Main sidebar + top bar + the editor panel, from 768px wide.

export const useShell = createSharedComposable(() => {
  const { host } = useStudio()
  const { sidebarWidth } = useSidebar()

  const isWide = useMediaQuery('(min-width: 768px)')
  const isLarge = useMediaQuery('(min-width: 1024px)')
  const enabled = computed(() => Boolean(host.meta.elkedai?.shell) && isWide.value)

  const navCollapsedPreference = useLocalStorage('studio-elkedai-nav-collapsed', false)
  /** Icon rail instead of the full main nav: the editor's choice, and always below 1024px. */
  const navCollapsed = computed(() => navCollapsedPreference.value || !isLarge.value)
  const panelOpen = useLocalStorage('studio-elkedai-panel-open', true)
  const navWidthPreference = useLocalStorage('studio-elkedai-nav-width', SHELL_NAV_WIDTH)
  const navWidth = computed(() => navCollapsed.value ? SHELL_RAIL_WIDTH : clampNavWidth(navWidthPreference.value))
  const isResizingNav = ref(false)

  /** Drag the main nav's right edge (mouse, pen or touch); the pointer stays captured by the handle. */
  function startNavResize(event: PointerEvent) {
    if (navCollapsed.value) return
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    const startX = event.clientX
    const startWidth = navWidth.value
    handle.setPointerCapture(event.pointerId)
    isResizingNav.value = true
    // The site follows the edge at once instead of easing behind it.
    document.body.style.transition = 'none'
    const move = (e: PointerEvent) => {
      navWidthPreference.value = clampNavWidth(startWidth + e.clientX - startX)
    }
    const stop = () => {
      isResizingNav.value = false
      document.body.style.transition = ''
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', stop)
      handle.removeEventListener('pointercancel', stop)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', stop)
    handle.addEventListener('pointercancel', stop)
  }

  /** Device preview: the current page in an iframe at a device width (off: the site as is). */
  const device = ref<ShellDevice>('off')
  const orientation = ref<ShellOrientation>('portrait')
  /** Path of the page the site shows, followed into the preview iframe. */
  const previewPath = ref(window.location.pathname + window.location.search)
  host.on.routeChange((to) => {
    previewPath.value = to.fullPath
  })

  /** Where pages put their breadcrumb row: the top bar (teleport target), when the shell is on. */
  const crumbTarget = ref<HTMLElement>()

  watch([enabled, navWidth, panelOpen, sidebarWidth], () => {
    host.ui.setShellOffsets(enabled.value
      ? shellOffsets({ navWidth: navWidth.value, panelOpen: panelOpen.value, panelWidth: sidebarWidth.value })
      : null)
  }, { immediate: true })

  return {
    enabled,
    navCollapsed,
    canExpandNav: isLarge,
    navWidth,
    isResizingNav,
    startNavResize,
    /** Keyboard / double-click: set the width directly (clamped). */
    setNavWidth: (width: number) => { navWidthPreference.value = clampNavWidth(width) },
    panelOpen,
    crumbTarget,
    device,
    orientation,
    previewPath,
    toggleNav: () => { navCollapsedPreference.value = !navCollapsedPreference.value },
    togglePanel: () => { panelOpen.value = !panelOpen.value },
  }
})
