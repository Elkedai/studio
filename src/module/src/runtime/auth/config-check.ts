/**
 * What a production server needs before it may run the Studio login. Missing pieces are not warnings: without a
 * strong secret anyone who guesses it can forge sessions, without the public address the links in mails go nowhere
 * (or to the build machine).
 */
export function authConfigProblems(config: { sessionSecret?: string, siteUrl?: string }): string[] {
  const problems: string[] = []
  if ((config.sessionSecret ?? '').length < 32) {
    problems.push('NUXT_STUDIO_AUTH_SESSION_SECRET must be at least 32 random characters (openssl rand -hex 32).')
  }
  let url: URL | undefined
  try {
    url = config.siteUrl ? new URL(config.siteUrl) : undefined
  }
  catch {
    url = undefined
  }
  if (!url || url.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    problems.push('NUXT_SITE_URL must be the public https address of the site (e.g. https://www.example.nl).')
  }
  return problems
}
