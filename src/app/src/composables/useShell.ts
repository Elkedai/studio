import { computed, ref, watch } from 'vue'
import { useLocalStorage, useMediaQuery } from '@vueuse/core'
import { createSharedComposable } from './createSharedComposable'
import { useStudio } from './useStudio'
import { useSidebar } from './useSidebar'
import { shellOffsets, SHELL_NAV_WIDTH, SHELL_RAIL_WIDTH } from '../utils/shell'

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
  const navWidth = computed(() => navCollapsed.value ? SHELL_RAIL_WIDTH : SHELL_NAV_WIDTH)

  /** Where pages put their breadcrumb row: the top bar (teleport target), when the shell is on. */
  const crumbTarget = ref<HTMLElement>()

  watch([enabled, navCollapsed, panelOpen, sidebarWidth], () => {
    host.ui.setShellOffsets(enabled.value
      ? shellOffsets({ navCollapsed: navCollapsed.value, panelOpen: panelOpen.value, panelWidth: sidebarWidth.value })
      : null)
  }, { immediate: true })

  return {
    enabled,
    navCollapsed,
    canExpandNav: isLarge,
    navWidth,
    panelOpen,
    crumbTarget,
    toggleNav: () => { navCollapsedPreference.value = !navCollapsedPreference.value },
    togglePanel: () => { panelOpen.value = !panelOpen.value },
  }
})
