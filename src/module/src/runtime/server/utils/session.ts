import type { H3Event, SessionConfig } from 'h3'
import { createError, deleteCookie, setCookie, useSession, getRequestProtocol } from 'h3'
import type { StudioUser, GitProviderType } from 'nuxt-studio/app'
import { useRuntimeConfig } from '#imports'
import { useNitroApp } from 'nitropack/runtime'

interface StudioUserSession {
  name: string
  email: string
  providerId?: string
  avatar?: string
  /** Elkedai fork: the site's own role for this user (e.g. `admin`), used to hide nav items. */
  role?: string
  /** Elkedai fork: lets the site log out sessions after a password change or removal. */
  sessionVersion?: number
}

const requiredUserFields: Array<keyof StudioUser> = ['name', 'email']

/** Elkedai fork: sessions end after 12 hours, whatever the browser does with the cookie. */
export const STUDIO_SESSION_MAX_AGE = 12 * 60 * 60

/**
 * Elkedai fork: the one session config every Studio route (and a site with its own login) must use.
 * `sessionHeader: false`: h3 would otherwise also accept the session from an `x-studio-session-session` header,
 * which a site check on the cookie does not see. `maxAge` is sealed into the cookie value, so an old copy expires too.
 */
export function studioSessionConfig(event: H3Event): SessionConfig {
  return {
    name: 'studio-session',
    password: useRuntimeConfig(event).studio?.auth?.sessionSecret as string,
    maxAge: STUDIO_SESSION_MAX_AGE,
    sessionHeader: false,
    cookie: {
      // Use secure cookies over HTTPS, required for locally testing purposes
      secure: getRequestProtocol(event) === 'https',
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
    },
  }
}

export async function setStudioUserSession(event: H3Event, userSession: StudioUserSession) {
  const config = useRuntimeConfig(event)
  const provider = config.public.studio.repository.provider as GitProviderType
  const accessToken
    = provider === 'github'
      ? config.studio?.git?.githubToken
      : provider === 'gitlab'
        ? config.studio?.git?.gitlabToken
        : null

  // Elkedai fork: in dev mode Studio writes local files, no git (and no token) involved.
  const studioDev = Boolean(config.public.studio.dev)
  if (!accessToken && !studioDev) {
    throw createError({
      statusCode: 500,
      statusMessage: `Missing access token for ${provider} Git provider`,
    })
  }

  // Elkedai fork: with `serverGit` the token stays on the server; the browser never gets it in the session.
  const serverGit = Boolean((config.public.studio as { elkedai?: { serverGit?: boolean } }).elkedai?.serverGit)

  await setInternalStudioUserSession(event, {
    ...userSession,
    provider,
    accessToken: serverGit || !accessToken ? '' : accessToken,
  })
}

export async function setInternalStudioUserSession(event: H3Event, user: StudioUser) {
  const missingFields = requiredUserFields.filter(key => !user[key])

  if (missingFields.length > 0) {
    throw createError({
      statusCode: 400,
      statusMessage: `Missing required Studio user fields: ${missingFields.join(', ')}`,
    })
  }

  const session = await useSession(event, studioSessionConfig(event))

  // Replace the user as a whole: merging would keep fields (role, avatar, …) of whoever was logged in before.
  const payload = { ...session.data, user: { ...user } }

  await session.update(payload)

  // Set a cookie to indicate that the session is active for the client runtime
  setCookie(event, 'studio-session-check', 'true', {
    httpOnly: false,
    path: '/',
    // Keep behavior consistent with the session cookie and OAuth cookies
    secure: getRequestProtocol(event) === 'https',
    sameSite: 'lax',
  })

  await useNitroApp().hooks.callHook('studio:auth:login', { user, event })

  return {
    ...payload,
    id: session.id!,
  }
}

export async function clearStudioUserSession(event: H3Event) {
  const session = await useSession(event, studioSessionConfig(event))

  const user = session.data.user as StudioUser | undefined

  await session.clear()

  // Delete the cookie to indicate that the session is inactive
  deleteCookie(event, 'studio-session-check', { path: '/' })

  if (user) {
    await useNitroApp().hooks.callHook('studio:auth:logout', { user, event })
  }

  return { loggedOut: true }
}
