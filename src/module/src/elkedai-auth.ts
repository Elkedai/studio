import type { Nuxt } from '@nuxt/schema'
import { addServerHandler, addServerPlugin, extendPages, hasNuxtModule } from '@nuxt/kit'
import { defu } from 'defu'
import type { ModuleOptions } from './module'
import { authPaths } from './runtime/auth/paths'
import { assertAuthPagesAvailable, authRouteRules, authRuntimeDefaults, type ResolvedAuthOptions } from './elkedai-auth-config'

/**
 * Elkedai fork: the built-in login (`studio.elkedai.auth`): e-mail + password, e-mail code, users, Mijn account.
 * Registered before Studio's own server middleware, so an invalid session is gone before any Studio route reads it.
 */
export function setupElkedaiAuth(options: ModuleOptions, auth: ResolvedAuthOptions, nuxt: Nuxt, runtime: (...args: string[]) => string): void {
  assertAuthPagesAvailable(nuxt.options.pages, auth.pages)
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

  // Links in mails use nuxt-site-config's url when the site has it (comes with @nuxtjs/sitemap and robots).
  // A Nitro virtual module: server code may not import `#build/*` templates.
  nuxt.hook('nitro:config', (nitroConfig) => {
    nitroConfig.virtual ||= {}
    nitroConfig.virtual['#studio-elkedai/site-config'] = hasNuxtModule('nuxt-site-config', nuxt)
      ? `export { getSiteConfig } from '#site-config/server/composables/getSiteConfig'`
      : `export const getSiteConfig = () => ({})`
  })

  const server = (path: string) => runtime(`./server/elkedai-auth/${path}`)
  addServerPlugin(server('plugins/storage'))
  addServerPlugin(server('plugins/guard'))
  addServerPlugin(server('plugins/svg-sandbox'))
  addServerHandler({ middleware: true, handler: server('middleware') })

  const routes: Array<[method: 'get' | 'post' | 'patch' | 'delete', route: string, file: string]> = [
    ['post', '/api/auth/login', 'login.post'],
    ['post', '/api/auth/code', 'code.post'],
    ['post', '/api/auth/forgot', 'forgot.post'],
    ['post', '/api/auth/password', 'password.post'],
    ['get', '/api/auth/site', 'site.get'],
    ['get', '/api/studio/users', 'users.get'],
    ['post', '/api/studio/users', 'users.post'],
    ['delete', '/api/studio/users', 'users.delete'],
    ['post', '/api/studio/users/resend', 'users-resend.post'],
    ['get', '/api/studio/account', 'account.get'],
    ['patch', '/api/studio/account', 'account.patch'],
    ['post', '/api/studio/account/password', 'account-password.post'],
    ['post', '/api/studio/account/logout-others', 'account-logout-others.post'],
  ]
  for (const [method, path, file] of routes) {
    addServerHandler({ method, route: path, handler: server(`routes/${file}`) })
  }

  if (auth.pages) {
    const paths = authPaths(route)
    const pages = [
      { name: 'studio-auth-login', path: paths.login, file: 'inloggen' },
      { name: 'studio-auth-forgot', path: paths.forgot, file: 'wachtwoord-vergeten' },
      { name: 'studio-auth-set-password', path: paths.setPassword, file: 'wachtwoord-instellen' },
    ]
    extendPages((list) => {
      for (const page of pages) {
        // No site layout (AuthLayout is the whole page); `sitemap: false`: @nuxtjs/sitemap leaves them out.
        list.push({ name: page.name, path: page.path, file: runtime(`./pages/elkedai-auth/${page.file}.vue`), meta: { layout: false, sitemap: false } })
      }
    })
  }
}
