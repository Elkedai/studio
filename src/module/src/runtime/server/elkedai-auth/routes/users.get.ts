import { defineEventHandler } from 'h3'
import { authStorage, requireAdmin, superadmins } from '../utils'
import { listUsers, roleOf, userStatus } from '../../../auth/store'

/** Studio → Gebruikers: everyone except the Elkedai superadmins. Admins only. */
export default defineEventHandler(async (event) => {
  const { user: me } = await requireAdmin(event)
  const admins = superadmins(event)
  const users = (await listUsers(authStorage()))
    .filter(user => roleOf(user, admins) !== 'superadmin')
    .map(user => ({ email: user.email, name: user.name, role: user.role, status: userStatus(user) }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'nl'))
  return { users, me: me.email }
})
