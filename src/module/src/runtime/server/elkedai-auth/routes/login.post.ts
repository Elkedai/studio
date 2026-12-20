import { defineEventHandler, readBody } from 'h3'
import { isRateLimited, clearHits } from '../../../auth/rate-limit'
import { DEV_LOGIN_CODE, assertSameOrigin, authError, authStorage, clientIp, pendingLogin, sendCodeMail } from '../utils'
import { getUser, normalizeEmail } from '../../../auth/store'
import { isValidEmail } from '../../../auth/email'
import { verifyPassword } from '../../../auth/password'
import { safeRedirect } from '../../../auth/origin'
import { createLoginChallenge } from '../../../auth/mfa'

const WINDOW = 15 * 60_000
const WRONG = 'E-mailadres of wachtwoord klopt niet.'

/**
 * Studio login. Same message and response time for an unknown address and a wrong password.
 * Every attempt counts before the (slow) password check, so parallel requests cannot slip past the limit:
 * 20 per IP, 5 per address from one IP. A successful login clears its address+IP counter (no lockout of the real
 * user by their own logins). No global per-address cap: a script elsewhere could use it to lock anyone out, and
 * the e-mail code (2FA) stops a guessed password anyway.
 * A correct password does not log in yet: it mails a 6-digit code (step 2, /api/auth/code).
 */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const body = await readBody<{ email?: unknown, password?: unknown, redirect?: unknown }>(event)
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  const ip = clientIp(event)
  const emailOk = isValidEmail(email)
  const emailKey = `login-email-ip:${email}|${ip}`
  // Both counters always count (no short-circuit), so an attacker cannot spare one by tripping the other.
  const overIp = isRateLimited(`login-ip:${ip}`, 20, WINDOW)
  const overEmail = emailOk && isRateLimited(emailKey, 5, WINDOW)
  if (overIp || overEmail) {
    throw authError(429, 'Te veel inlogpogingen. Probeer het over een kwartier opnieuw.')
  }

  const user = emailOk ? await getUser(authStorage(), email) : null
  // No real password is longer than 128 characters: don't spend scrypt on it.
  const valid = password.length <= 128 && await verifyPassword(password, user?.passwordHash)
  if (!user || !valid) throw authError(401, WRONG)

  clearHits(emailKey)
  const { challengeId, code } = await createLoginChallenge(authStorage(), user.email, { fixedCode: DEV_LOGIN_CODE })
  try {
    await sendCodeMail(event, user.email, code)
  }
  catch (error) {
    console.error('[auth] Login code mail failed.', error)
    throw authError(502, 'De inlogcode kon niet worden verstuurd. Probeer het later opnieuw.')
  }
  const pending = await pendingLogin(event)
  await pending.update({ email: user.email, challengeId, redirect: safeRedirect(body?.redirect) })
  return { step: 'code' }
})
