import { getAppManifest, useState, useRuntimeConfig, useCookie } from '#imports'
import type { StudioUser } from 'nuxt-studio/app'
import { isInsideFrame } from './frame'
import { studioNeedsLogin } from './studio-auth-mode'

export async function defineStudioActivationPlugin(onStudioActivation: (user: StudioUser) => Promise<void>) {
  // Elkedai: the device preview shows the site in an iframe; Studio only runs in the top window.
  if (isInsideFrame(window)) return

  const user = useState<StudioUser | null>('studio-session', () => null)
  const config = useRuntimeConfig().public.studio
  const cookie = useCookie('studio-session-check')

  // Elkedai fork: a site with its own login (`elkedai.customAuth`) needs it in dev mode too.
  const customAuth = Boolean((config as { elkedai?: { customAuth?: boolean } }).elkedai?.customAuth)
  if (!studioNeedsLogin({ studioDev: Boolean(config.dev), customAuth })) {
    return await onStudioActivation({
      provider: 'github',
      email: 'dev@nuxt.com',
      name: 'Dev',
      accessToken: '',
      providerId: '',
      avatar: '',
    })
  }

  user.value = String(cookie.value) === 'true'
    ? await $fetch<{ user: StudioUser }>('/__nuxt_studio/auth/session').then(session => session?.user ?? null)
    : null

  if (user.value?.email) {
    // Disable prerendering for Studio
    const manifest = await getAppManifest()
    manifest.prerendered = []

    await onStudioActivation(user.value!)
  }
  else {
    // Listen to CMD + . to toggle the studio or redirect to the login page
    document.addEventListener('keydown', (event) => {
      if (event.metaKey && event.key === '.') {
        setTimeout(() => {
          window.location.href = config.route + '?redirect=' + encodeURIComponent(window.location.pathname)
        })
      }
    })
  }
}
