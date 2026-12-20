import type { AuthUser } from './store'
import { hashPassword, passwordProblem, verifyPassword } from './password'

/**
 * Studio → Mijn account: a logged-in user changes their own name or password, or logs out their other devices.
 * Pure (no storage, no session): the account routes save the result and re-seal the session.
 */
const MAX_NAME_LENGTH = 100

export function renameUser(user: AuthUser, name: unknown): { user: AuthUser } | { problem: string } {
  const trimmed = typeof name === 'string' ? name.trim().slice(0, MAX_NAME_LENGTH) : ''
  if (!trimmed) return { problem: 'Vul je naam in.' }
  return { user: { ...user, name: trimmed } }
}

export type PasswordChange = { user: AuthUser } | { problem: string, field: 'current' | 'password' }

/** New hash and a raised session version: every other session of this user stops working. */
export async function changePassword(user: AuthUser, current: unknown, next: unknown): Promise<PasswordChange> {
  const currentPassword = typeof current === 'string' ? current : ''
  const password = typeof next === 'string' ? next : ''
  if (!await verifyPassword(currentPassword, user.passwordHash)) {
    return { problem: 'Je huidige wachtwoord klopt niet.', field: 'current' }
  }
  const problem = passwordProblem(password)
  if (problem) return { problem, field: 'password' }
  if (password === currentPassword) return { problem: 'Kies een ander wachtwoord dan je huidige.', field: 'password' }
  return { user: { ...user, passwordHash: await hashPassword(password), sessionVersion: user.sessionVersion + 1 } }
}

/** Raised session version: all sessions of this user end; the route re-seals the current one. */
export function logoutOtherSessions(user: AuthUser): AuthUser {
  return { ...user, sessionVersion: user.sessionVersion + 1 }
}
