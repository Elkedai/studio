import { defineEventHandler } from 'h3'
import { requireStudioUser } from '../utils'
/** Studio → Mijn account: the logged-in user's own details. Any role. */
export default defineEventHandler(async (event) => {
  const { user, role } = await requireStudioUser(event)
  return { email: user.email, name: user.name, role }
})
