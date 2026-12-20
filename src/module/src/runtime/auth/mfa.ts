import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { Storage } from 'unstorage'
import { normalizeEmail } from './store'

/**
 * Second login step: a 6-digit code by e-mail, valid for 10 minutes, 5 tries. One pending code per user (a new
 * login replaces it), bound to the browser that entered the password by a random challenge id.
 * Key: `mfa:<email>`; only hashes are stored.
 */
export const CODE_LIFETIME = 10 * 60_000
export const CODE_ATTEMPTS = 5

interface StoredChallenge {
  challengeHash: string
  codeHash: string
  expiresAt: number
  attempts: number
}

export type CodeResult = 'ok' | 'wrong' | 'locked' | 'expired'

const key = (email: string) => `mfa:${normalizeEmail(email)}`
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const codeHash = (challengeId: string, code: string) => sha256(`${challengeId}:${code}`)

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** New code for `email`; the previous one stops working. `fixedCode`: local development only (always 123456). */
export async function createLoginChallenge(
  storage: Storage,
  email: string,
  options: { now?: number, fixedCode?: string } = {},
): Promise<{ challengeId: string, code: string }> {
  const challengeId = randomBytes(32).toString('base64url')
  const code = options.fixedCode ?? String(randomInt(0, 1_000_000)).padStart(6, '0')
  await storage.setItem<StoredChallenge>(key(email), {
    challengeHash: sha256(challengeId),
    codeHash: codeHash(challengeId, code),
    expiresAt: (options.now ?? Date.now()) + CODE_LIFETIME,
    attempts: 0,
  })
  return { challengeId, code }
}

/** Checks a code. `ok` uses it up; the 5th wrong try (`locked`) and expiry remove it. */
export async function verifyLoginCode(storage: Storage, email: string, challengeId: string, code: string, now = Date.now()): Promise<CodeResult> {
  const stored = await storage.getItem<StoredChallenge>(key(email))
  if (!stored || typeof stored !== 'object' || !sameHash(stored.challengeHash, sha256(challengeId))) return 'expired'
  if (now > stored.expiresAt) {
    await storage.removeItem(key(email))
    return 'expired'
  }
  if (sameHash(stored.codeHash, codeHash(challengeId, code.trim()))) {
    await storage.removeItem(key(email))
    return 'ok'
  }
  const attempts = stored.attempts + 1
  if (attempts >= CODE_ATTEMPTS) {
    await storage.removeItem(key(email))
    return 'locked'
  }
  await storage.setItem<StoredChallenge>(key(email), { ...stored, attempts })
  return 'wrong'
}
