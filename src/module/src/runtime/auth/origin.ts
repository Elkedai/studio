/** CSRF check for the auth and user routes: the browser's Origin header must be this site's host. */
export function isSameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  }
  catch {
    return false
  }
}

/**
 * Only paths on this site (`/…`). Refuses `//host`, backslashes (`/\\host`) and control characters: browsers drop
 * tabs and line breaks while parsing, so `/<tab>/evil.com` would become `//evil.com`. Resolved once more as a check.
 */
export function safeRedirect(value: unknown): string {
  // eslint-disable-next-line no-control-regex
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\x00-\x1F\x7F\\]/.test(value)) return '/'
  try {
    const url = new URL(value, 'http://site.invalid')
    return url.origin === 'http://site.invalid' ? `${url.pathname}${url.search}${url.hash}` : '/'
  }
  catch {
    return '/'
  }
}
