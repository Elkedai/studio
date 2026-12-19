import { eventHandler, useSession, deleteCookie } from 'h3'
import { studioSessionConfig } from '../../utils/session'

export default eventHandler(async (event) => {
  const session = await useSession(event, studioSessionConfig(event))

  if (!session.data || Object.keys(session.data).length === 0) {
    // Delete the cookie to indicate that the session is inactive
    deleteCookie(event, 'studio-session-check', { path: '/' })
  }

  return {
    ...session.data,
    id: session.id!,
  }
})
