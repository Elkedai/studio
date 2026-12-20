import { defineEventHandler, readBody } from 'h3'
import { assertSameOrigin, authError, authStorage, requireStudioUser, startSession } from '../utils'
import { saveUser } from '../../../auth/store'
import { renameUser } from '../../../auth/account'

/** Studio → Mijn account: change your own name. The session is re-sealed, so the next commit carries the new name. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user, role } = await requireStudioUser(event)
  const body = await readBody<{ name?: unknown }>(event)
  const result = renameUser(user, body?.name)
  if ('problem' in result) throw authError(422, result.problem)

  await saveUser(authStorage(), result.user)
  await startSession(event, result.user)
  return { email: result.user.email, name: result.user.name, role }
})
