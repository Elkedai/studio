import { defineEventHandler, deleteCookie, getCookie, getQuery, sendRedirect } from 'h3'
import { safeRedirect } from '../../auth/origin'
import { withoutCookie } from '../../auth/cookie'
import { authPaths } from '../../auth/paths'
import { currentStudioUser, studioRoute } from './utils'

/**
 * `<route>` (Studio's login route): to `<route>/inloggen` without a valid session, back to the site with one (Studio
 * opens there as a side panel); `<route>/inloggen` with a valid session goes straight on.
 * Any other request with a Studio session that is no longer valid (expired, logged out, user removed, password
 * changed): the cookie is taken out of this request before Studio's own routes read it (so they see no session and
 * hand out nothing, the git token included) and deleted in the browser.
 */
export default defineEventHandler(async (event) => {
  const hasSession = Boolean(getCookie(event, 'studio-session'))
  const paths = authPaths(studioRoute(event))

  const path = event.path.split('?')[0]
  // Already logged in on the login page: straight on (checked here, not via Studio's client cookie, which Studio
  // also sets in dev mode without any login).
  if (event.method === 'GET' && path === paths.login && hasSession && await currentStudioUser(event)) {
    return sendRedirect(event, safeRedirect(getQuery(event).redirect))
  }

  if (event.method === 'GET' && path === paths.base) {
    const redirect = safeRedirect(getQuery(event).redirect)
    const current = hasSession ? await currentStudioUser(event) : null
    return sendRedirect(event, current ? redirect : `${paths.login}?redirect=${encodeURIComponent(redirect)}`)
  }

  if (hasSession && !event.path.startsWith('/_nuxt/') && !(await currentStudioUser(event))) {
    event.node.req.headers.cookie = withoutCookie(event.node.req.headers.cookie, 'studio-session')
    delete event.context.sessions?.['studio-session']
    deleteCookie(event, 'studio-session', { path: '/' })
    deleteCookie(event, 'studio-session-check', { path: '/' })
  }
})
