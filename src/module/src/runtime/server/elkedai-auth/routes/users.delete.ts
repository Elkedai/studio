import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import { assertSameOrigin, authError, authStorage, requireAdmin, superadmins } from '../utils'
import { deleteUser, getUser, normalizeEmail, roleOf } from '../../../auth/store'

/** Remove a user; their session ends at the next request (the auth middleware). Admins only. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user: me } = await requireAdmin(event)
  const body = await readBody<{ email?: unknown }>(event)
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''

  const storage = authStorage()
  const user = email ? await getUser(storage, email) : null
  if (!user) throw authError(404, 'Deze gebruiker bestaat niet (meer).')
  if (user.email === me.email) throw authError(403, 'Je kunt jezelf niet verwijderen.')
  if (roleOf(user, superadmins(event)) === 'superadmin') throw authError(403, 'Deze gebruiker kan niet worden verwijderd.')

  await deleteUser(storage, email)
  setResponseStatus(event, 204)
  return null
})
