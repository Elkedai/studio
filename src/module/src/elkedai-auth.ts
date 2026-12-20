import type { Nuxt } from '@nuxt/schema'
import { defu } from 'defu'
import type { ModuleOptions } from './module'
import { authRouteRules, authRuntimeDefaults, type ResolvedAuthOptions } from './elkedai-auth-config'

/**
 * Elkedai fork: the built-in login (`studio.elkedai.auth`): e-mail + password, e-mail code, users, Mijn account.
 * Registered before Studio's own server middleware, so an invalid session is gone before any Studio route reads it.
 */
export function setupElkedaiAuth(options: ModuleOptions, auth: ResolvedAuthOptions, nuxt: Nuxt, _runtime: (...args: string[]) => string): void {
  const route = options.route!
  const config = nuxt.options.runtimeConfig as Record<string, unknown> & { public: Record<string, unknown> }
  const defaults = authRuntimeDefaults(nuxt.options.dev)

  config.smtp = defu(config.smtp as object, defaults.smtp)
  config.turnstile = defu(config.turnstile as object, defaults.turnstile)
  config.public.turnstile = defu(config.public.turnstile as object, defaults.public.turnstile)
  // NUXT_STUDIO_SUPERADMINS: comma-separated e-mails that are always admin.
  const studio = config.studio as Record<string, unknown>
  studio.superadmins = (studio.superadmins as string | undefined) ?? ''
  const elkedai = (config.public.studio as { elkedai: Record<string, unknown> }).elkedai
  elkedai.auth = auth

  nuxt.options.routeRules = defu(nuxt.options.routeRules, authRouteRules(route))
}
