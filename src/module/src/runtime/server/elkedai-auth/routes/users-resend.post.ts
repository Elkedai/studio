import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import { assertInviteLimit, assertSameOrigin, authError, authStorage, requireAdmin, sendAuthMail, superadmins } from '../utils'
import { createToken, getUser, normalizeEmail, roleOf, userStatus } from '../../../auth/store'

/** New invite link for a user who has not set a password yet (the old link stops working). Admins only. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user: me } = await requireAdmin(event)
  const body = await readBody<{ email?: unknown }>(event)
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''

  assertInviteLimit(me.email)
  const storage = authStorage()
  const user = await getUser(storage, email)
  if (!user || roleOf(user, superadmins(event)) === 'superadmin') throw authError(404, 'Deze gebruiker bestaat niet (meer).')
  if (userStatus(user) === 'active') throw authError(409, 'Deze gebruiker heeft al een wachtwoord.')

  try {
    const token = await createToken(storage, user.email, 'invite')
    await sendAuthMail(event, { to: user.email, purpose: 'invite', token, invitedBy: me.name || me.email })
  }
  catch (error) {
    console.error('[auth] Invite mail failed.', error)
    throw authError(502, 'Uitnodiging kon niet worden verstuurd.')
  }
  setResponseStatus(event, 204)
  return null
})
