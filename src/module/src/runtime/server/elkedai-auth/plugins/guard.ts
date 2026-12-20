import { defineNitroPlugin } from 'nitropack/runtime'
import { useRuntimeConfig } from '#imports'
import { authConfigProblems } from '../../../auth/config-check'
import { getUser, saveUser } from '../../../auth/store'
import { authStorage } from '../utils'

/**
 * 1. A production server refuses to start without a strong session secret and its public https address.
 * 2. Logging out ends the session everywhere: the user's sessionVersion goes up, so a copied cookie is worthless.
 *    Only for a session that is still valid (a stale one must not log out the user's newer sessions).
 */
export default defineNitroPlugin((nitroApp) => {
  if (!import.meta.dev && !import.meta.prerender) {
    const config = useRuntimeConfig() as { studio?: { auth?: { sessionSecret?: string } } }
    const problems = authConfigProblems({ sessionSecret: config.studio?.auth?.sessionSecret, siteUrl: process.env.NUXT_SITE_URL })
    if (problems.length) {
      throw new Error(`[auth] Studio login is not configured safely:\n- ${problems.join('\n- ')}`)
    }
  }

  nitroApp.hooks.hook('studio:auth:logout', async (payload) => {
    // The session user carries the built-in login's sessionVersion (see setStudioUserSession).
    const user = payload.user as { email?: string, sessionVersion?: number }
    if (!user.email) return
    const storage = authStorage()
    const stored = await getUser(storage, user.email)
    if (stored && stored.sessionVersion === user.sessionVersion) {
      await saveUser(storage, { ...stored, sessionVersion: stored.sessionVersion + 1 })
    }
  })
})
