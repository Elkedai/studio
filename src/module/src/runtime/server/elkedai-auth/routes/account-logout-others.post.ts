import { defineEventHandler } from 'h3'
import { assertSameOrigin, authStorage, requireStudioUser, startSession } from '../utils'
import { saveUser } from '../../../auth/store'
import { logoutOtherSessions } from '../../../auth/account'

/** Studio → Mijn account: end every other session of this user; this one stays (re-sealed). */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user } = await requireStudioUser(event)
  const updated = logoutOtherSessions(user)
  await saveUser(authStorage(), updated)
  await startSession(event, updated)
  return null
})
