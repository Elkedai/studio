import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStudio } from './useStudio'
import { useStudioState } from './useStudioState'
import type { DropdownMenuItem } from '@nuxt/ui/runtime/components/DropdownMenu.vue.d.ts'

/** The account menu (repository link, debug switch, sign out) and closing Studio: footer and Elkedai shell. */
export function useUserMenu() {
  const { ui, host, gitProvider } = useStudio()
  const { unsetActiveLocation } = useStudioState()
  const user = host.user.get()
  const { t } = useI18n()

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
    [{
      slot: 'debug-mode' as const,
    }],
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
