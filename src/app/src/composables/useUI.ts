import { createSharedComposable } from './createSharedComposable'
import { getCurrentInstance, ref, watch } from 'vue'
import { usePreferredDark } from '@vueuse/core'
import type { StudioHost } from '../types'
import { useSidebar } from './useSidebar'
import { useStudioState } from './useStudioState'
import { normalizeTheme, resolveColorMode } from '../utils/theme'
import { isElkedai } from '../utils/elkedai-meta'

export const useUI = createSharedComposable((host: StudioHost) => {
  const sidebar = useSidebar()
  const isOpen = ref(false)
  const colorMode = ref<'light' | 'dark'>(host.ui.colorMode)

  if (isElkedai(host.meta.elkedai)) {
    // Elkedai fork: the editor's Licht / Donker / Systeem choice decides; Systeem follows the device live.
    const { preferences } = useStudioState()
    const prefersDark = usePreferredDark()
    watch(
      [() => preferences.value.theme, prefersDark],
      ([theme, dark]) => {
        colorMode.value = resolveColorMode(normalizeTheme(theme), dark)
      },
      { immediate: true },
    )
  }
  else {
    host.on.colorModeChange((newColorMode) => {
      colorMode.value = newColorMode
    })
  }

  watch(isOpen, (value) => {
    if (value) {
      host.ui.expandSidebar()
    }
    else {
      host.ui.collapseSidebar()
    }
  })

  function setLocale(locale: string) {
    const currentVueInstance = getCurrentInstance()
    if (currentVueInstance) {
      import(`../locales/${locale}.json`).then((locales) => {
        const i18n = currentVueInstance.appContext.provides.i18n.global
        i18n.locale.value = locale
        i18n.setLocaleMessage(locale, locales.default)
      })
    }
  }

  return {
    colorMode,
    sidebar,
    isOpen,
    open() {
      isOpen.value = true
    },
    toggle: () => isOpen.value = !isOpen.value,
    close: () => isOpen.value = false,
    setLocale,
  }
})
