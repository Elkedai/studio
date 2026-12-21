import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStudio } from './useStudio'
import { useStudioState } from './useStudioState'
import { useRouter } from 'vue-router'
import { normalizeTheme, type Theme } from '../utils/theme'
import { isElkedai } from '../utils/elkedai-meta'
import type { DropdownMenuItem } from '@nuxt/ui/runtime/components/DropdownMenu.vue.d.ts'

/** The account menu (repository link, debug switch, sign out) and closing Studio: footer and Elkedai shell. */
export function useUserMenu() {
  const { ui, host, gitProvider } = useStudio()
  const { unsetActiveLocation, preferences, updatePreference } = useStudioState()
  const user = host.user.get()
  const { t } = useI18n()
  const router = useRouter()
  // Elkedai fork: "Mijn account" in this menu too, when the site's nav has that screen.
  const hasAccount = (host.meta.elkedai?.nav ?? []).some(group => group.items.some(item => item.action?.type === 'account'))

  // Elkedai fork: Licht / Donker / Systeem as native checkbox items (keyboard operable, menu stays open).
  const themeOptions: { value: Theme, label: string, icon: string }[] = [
    { value: 'light', label: 'Licht', icon: 'i-lucide-sun' },
    { value: 'dark', label: 'Donker', icon: 'i-lucide-moon' },
    { value: 'system', label: 'Systeem', icon: 'i-lucide-monitor' },
  ]

  const repositoryUrl = computed(() => gitProvider.api.getBranchUrl())
  const userMenuItems = computed(() => [
    repositoryUrl.value
      ? [
          {
            label: `${host.repository.owner}/${host.repository.repo}#${host.repository.branch}`,
            icon: gitProvider.icon,
            to: repositoryUrl.value,
            target: '_blank',
          },
        ]
      : undefined,
    isElkedai(host.meta.elkedai)
      ? [
          { type: 'label' as const, label: 'Thema' },
          ...themeOptions.map(option => ({
            type: 'checkbox' as const,
            label: option.label,
            icon: option.icon,
            checked: normalizeTheme(preferences.value.theme) === option.value,
            onSelect: (e: Event) => e.preventDefault(),
            onUpdateChecked: () => updatePreference('theme', option.value),
          })),
        ]
      : undefined,
    [{
      slot: 'debug-mode' as const,
    }],
    hasAccount
      ? [{ label: 'Mijn account', icon: 'i-lucide-circle-user', onClick: () => router.push({ name: 'account' }) }]
      : undefined,
    [{
      label: t('studio.buttons.signOut'),
      icon: 'i-lucide-log-out',
      onClick: () => {
        fetch('/__nuxt_studio/auth/session', { method: 'delete' }).then(() => {
          host.app.unregisterServiceWorker()
          window.location.reload()
        })
      },
    }],
  ].filter(Boolean) as DropdownMenuItem[][])

  function closeStudio() {
    unsetActiveLocation()
    ui.close()
  }

  return { user, userMenuItems, closeStudio }
}
