/**
 * Public site address for links in mails, never the request Host in production (a client can forge it).
 * Order: nuxt-site-config's url → NUXT_SITE_URL → (dev only) DDEV_PRIMARY_URL → (dev only) the request origin.
 */
export function resolveSiteUrl(input: {
  siteConfigUrl?: string
  envSiteUrl?: string
  ddevUrl?: string
  requestOrigin?: string
  dev: boolean
}): string | undefined {
  const candidates = input.dev
    ? [input.siteConfigUrl, input.envSiteUrl, input.ddevUrl, input.requestOrigin]
    : [input.siteConfigUrl, input.envSiteUrl]
  return candidates.find(url => Boolean(url))
}
