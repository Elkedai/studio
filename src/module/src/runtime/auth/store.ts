import { createHash, randomBytes } from 'node:crypto'
import type { Storage } from 'unstorage'
import { isValidEmail } from './email'

/**
 * Studio users, password hashes and invite/reset tokens. Lives in server storage (`.data/auth`, the production
 * shared folder), never in git. Shared by the server routes and `scripts/user-invite.mjs`.
 * Keys: `user:<email>` and `token:<sha256 of the token>`; the token itself only exists in the e-mail.
 */
export type Role = 'superadmin' | 'admin' | 'editor'
export type TokenPurpose = 'invite' | 'reset'

export interface AuthUser {
  email: string
  name: string
  /** Stored role; superadmins come from NUXT_STUDIO_SUPERADMINS instead (see `roleOf`). */
  role: 'admin' | 'editor'
  /** No hash yet: invited, has not set a password. */
  passwordHash?: string
  /** Raised on password change: sessions with an older version are logged out. */
  sessionVersion: number
  createdAt: string
  invitedBy?: string
  /** Hash of the only token that is still valid for this user. */
  tokenHash?: string
}

interface StoredToken {
  email: string
  purpose: TokenPurpose
  expiresAt: number
}

const TOKEN_LIFETIME: Record<TokenPurpose, number> = {
  invite: 7 * 24 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function parseEmailList(list: string | undefined): string[] {
  const emails = (list ?? '').split(/[,;\s]+/).map(normalizeEmail).filter(Boolean)
  return [...new Set(emails)]
}

export function roleOf(user: AuthUser, superadmins: string[]): Role {
  return superadmins.includes(normalizeEmail(user.email)) ? 'superadmin' : user.role
}

export function userStatus(user: AuthUser): 'invited' | 'active' {
  return user.passwordHash ? 'active' : 'invited'
}

const userKey = (email: string) => `user:${normalizeEmail(email)}`
const tokenKey = (hash: string) => `token:${hash}`
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

/** Null for anything that is not a valid address: storage keys fold `?`, `:` and `/`, so `a@b.nl?1` would find `a@b.nl`. */
export async function getUser(storage: Storage, email: string): Promise<AuthUser | null> {
  if (!isValidEmail(normalizeEmail(email))) return null
  const user = await storage.getItem<AuthUser>(userKey(email))
  return user && typeof user === 'object' && 'email' in user ? user : null
}

export async function saveUser(storage: Storage, user: AuthUser): Promise<void> {
  const email = normalizeEmail(user.email)
  if (!isValidEmail(email)) throw new Error('Invalid e-mail address for a Studio user')
  await storage.setItem(userKey(email), { ...user, email })
}

export async function deleteUser(storage: Storage, email: string): Promise<void> {
  const user = await getUser(storage, email)
  if (user?.tokenHash) await storage.removeItem(tokenKey(user.tokenHash))
  await storage.removeItem(userKey(email))
}

export async function listUsers(storage: Storage): Promise<AuthUser[]> {
  const keys = await storage.getKeys('user')
  const users = await Promise.all(keys.map(key => storage.getItem<AuthUser>(key)))
  return users.filter((user): user is AuthUser => Boolean(user))
}

/** New single-use token for an existing user; the previous one stops working. Returns the token for the link. */
export async function createToken(storage: Storage, email: string, purpose: TokenPurpose, now = Date.now()): Promise<string> {
  const user = await getUser(storage, email)
  if (!user) throw new Error(`No Studio user ${normalizeEmail(email)}`)
  if (user.tokenHash) await storage.removeItem(tokenKey(user.tokenHash))

  const token = randomBytes(32).toString('base64url')
  const hash = sha256(token)
  await storage.setItem<StoredToken>(tokenKey(hash), { email: user.email, purpose, expiresAt: now + TOKEN_LIFETIME[purpose] })
  await saveUser(storage, { ...user, tokenHash: hash })
  return token
}

/** E-mail and purpose of a valid token, which is then used up; null when unknown, expired, replaced or used. */
export async function consumeToken(storage: Storage, token: string, now = Date.now()): Promise<{ email: string, purpose: TokenPurpose } | null> {
  if (!token) return null
  const hash = sha256(token)
  const stored = await storage.getItem<StoredToken>(tokenKey(hash))
  if (!stored) return null
  await storage.removeItem(tokenKey(hash))

  const user = await getUser(storage, stored.email)
  if (!user || user.tokenHash !== hash || now > stored.expiresAt) return null
  await saveUser(storage, { ...user, tokenHash: undefined })
  return { email: user.email, purpose: stored.purpose }
}
