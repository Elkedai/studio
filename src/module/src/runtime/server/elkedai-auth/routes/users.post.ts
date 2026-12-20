import { defineEventHandler, readBody, setResponseStatus } from 'h3'
import { assertInviteLimit, assertSameOrigin, authError, authStorage, requireAdmin, sendAuthMail, superadmins } from '../utils'
import { createToken, deleteUser, getUser, normalizeEmail, saveUser, userStatus, type AuthUser } from '../../../auth/store'
import { isValidEmail } from '../../../auth/email'

/** Invite a user: stored without password, gets a mail with a 7-day link. Admins only. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user: me } = await requireAdmin(event)
  const body = await readBody<{ email?: unknown, name?: unknown, role?: unknown }>(event)
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : ''
  const role = body?.role

  if (!isValidEmail(email)) throw authError(422, 'Vul een geldig e-mailadres in.')
  if (role !== 'admin' && role !== 'editor') throw authError(422, 'Kies een rol.')
  assertInviteLimit(me.email)

  const storage = authStorage()
  if (await getUser(storage, email) || superadmins(event).includes(email)) {
    throw authError(409, 'Dit e-mailadres heeft al een account.')
  }

  const user: AuthUser = { email, name, role, sessionVersion: 0, createdAt: new Date().toISOString(), invitedBy: me.email }
  await saveUser(storage, user)
  try {
    const token = await createToken(storage, email, 'invite')
    await sendAuthMail(event, { to: email, purpose: 'invite', token, invitedBy: me.name || me.email })
  }
  catch (error) {
    // No half-made account: the admin can simply try again.
    await deleteUser(storage, email)
    console.error('[auth] Invite mail failed.', error)
    throw authError(502, 'Uitnodiging kon niet worden verstuurd.')
  }

  setResponseStatus(event, 201)
  return { user: { email, name, role, status: userStatus(user) } }
})
