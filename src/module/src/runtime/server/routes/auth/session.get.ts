import { eventHandler, useSession, deleteCookie } from 'h3'
import { useRuntimeConfig } from '#imports'
import { studioSessionConfig } from '../../utils/session'

export default eventHandler(async (event) => {
  const session = await useSession(event, studioSessionConfig(event))

  if (!session.data || Object.keys(session.data).length === 0) {
    // Delete the cookie to indicate that the session is inactive
    deleteCookie(event, 'studio-session-check', { path: '/' })
  }

  // Elkedai fork: with `serverGit` the answer never carries a token, also for sessions sealed before the switch.
  const serverGit = Boolean((useRuntimeConfig(event).public.studio as { elkedai?: { serverGit?: boolean } }).elkedai?.serverGit)
  if (serverGit && session.data?.user) {
    const { accessToken: _token, ...user } = session.data.user as Record<string, unknown>
    return { ...session.data, user, id: session.id! }
  }

  return {
    ...session.data,
    id: session.id!,
  }
})
