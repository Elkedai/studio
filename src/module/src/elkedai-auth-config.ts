/**
 * Elkedai fork: pure config for the built-in login (`studio.elkedai.auth`), kept apart from `@nuxt/kit` so it is
 * testable without a Nuxt instance.
 */
export interface ElkedaiAuthOptions {
  /** Register the login pages (`<route>/inloggen`, `/wachtwoord-vergeten`, `/wachtwoord-instellen`). @default true */
  pages?: boolean
  /** Fixed site name for mails and pages when no `studio:auth:site-name` hook sets one. @default 'Website' */
  siteName?: string
  /** Cloudflare Turnstile on "wachtwoord vergeten" (NUXT_TURNSTILE_SECRET_KEY, NUXT_PUBLIC_TURNSTILE_SITE_KEY). @default true */
  turnstile?: boolean
}

export type ResolvedAuthOptions = Required<ElkedaiAuthOptions>

export function resolveAuthOptions(auth: boolean | ElkedaiAuthOptions | undefined): ResolvedAuthOptions | null {
  if (!auth) return null
  const options = auth === true ? {} : auth
  return {
    pages: options.pages !== false,
    turnstile: options.turnstile !== false,
    siteName: options.siteName ?? '',
  }
}

type HeaderRule = { headers: Record<string, string> }

/** Login pages and auth APIs: never cached (they carry sessions), login pages never indexed or leaking a Referer. */
export function authRouteRules(route: string): Record<string, HeaderRule> {
  const base = route.replace(/\/+$/, '')
  return {
    [`${base}/**`]: { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' } },
    '/api/auth/**': { headers: { 'Cache-Control': 'no-store' } },
    '/api/studio/**': { headers: { 'Cache-Control': 'no-store' } },
  }
}

/** Runtime config the login needs; a site's own values win (NUXT_SMTP_*, NUXT_TURNSTILE_*, shared with its forms). */
export function authRuntimeDefaults(dev: boolean) {
  return {
    smtp: dev
      ? { host: 'localhost', port: 1025, secure: false, user: '', pass: '', from: 'Website <noreply@example.test>' }
      : { host: '', port: 587, secure: false, user: '', pass: '', from: '' },
    // Cloudflare's always-passing test keys in development.
    turnstile: { secretKey: dev ? '1x0000000000000000000000000000000AA' : '' },
    public: { turnstile: { siteKey: dev ? '1x00000000000000000000AA' : '' } },
  }
}

/**
 * The login pages are Nuxt pages. Nuxt switches its pages system off (before modules run) when the project has
 * no `app/pages/` folder, and the pages would then 404 behind the `/cms` redirect. Fail loudly instead.
 */
export function assertAuthPagesAvailable(pagesOption: unknown, authPages: boolean): void {
  if (!authPages) return
  const enabled = typeof pagesOption === 'boolean' ? pagesOption : (pagesOption as { enabled?: boolean } | undefined)?.enabled
  if (enabled === false) {
    throw new Error('[nuxt-studio] elkedai.auth needs Nuxt pages for its login pages: add an app/pages/ folder (or `pages: true` in nuxt.config) and render <NuxtPage /> in app.vue. Or set elkedai.auth.pages to false and bring your own login pages.')
  }
}
