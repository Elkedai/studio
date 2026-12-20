import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'

/**
 * Studio passwords: scrypt (node:crypto, no dependency), stored as `scrypt$<salt b64>$<hash b64>`.
 * N=16384, r=8, p=1 is Node's default cost (~50 ms, 16 MiB) and OWASP's minimum for scrypt.
 */
const KEY_LENGTH = 64
const SALT_LENGTH = 16
const MIN_LENGTH = 12
const MAX_LENGTH = 128

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH)
  const key = await scrypt(password, salt)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

let dummyHash: Promise<string> | undefined

/**
 * False for a wrong password, a missing hash (unknown or invited user) or a malformed one. Without a hash it still
 * runs scrypt against a dummy, so the response time does not reveal whether the e-mail address has an account.
 */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  dummyHash ??= hashPassword(randomBytes(32).toString('hex'))
  const [scheme, salt, hash] = (stored ?? await dummyHash).split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  if (expected.length !== KEY_LENGTH) return false
  const actual = await scrypt(password, Buffer.from(salt, 'base64'))
  return timingSafeEqual(actual, expected) && stored !== undefined
}

/** Null when the password is acceptable; otherwise the Dutch message for the form. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_LENGTH) return `Kies een wachtwoord van minimaal ${MIN_LENGTH} tekens.`
  if (password.length > MAX_LENGTH) return `Kies een wachtwoord van maximaal ${MAX_LENGTH} tekens.`
  return null
}
