import { defineEventHandler, readBody } from 'h3'
import { isRateLimited } from '../../../auth/rate-limit'
import { assertSameOrigin, authError, authStorage, clientIp, sendAuthMail, turnstileEnabled, verifyAuthTurnstile } from '../utils'
import { createToken, getUser, normalizeEmail } from '../../../auth/store'
import { isValidEmail } from '../../../auth/email'

const SENT = 'Als dit adres bij ons bekend is, ontvang je binnen enkele minuten een e-mail.'

/** "Wachtwoord vergeten": always the same answer, so nobody can find out which addresses have an account. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const ip = clientIp(event)
  if (isRateLimited(`forgot:${ip}`, 5, 15 * 60_000)) {
    throw authError(429, 'Te veel aanvragen. Probeer het over een kwartier opnieuw.')
  }

  const body = await readBody<{ email?: unknown, turnstileToken?: unknown }>(event)
  const token = typeof body?.turnstileToken === 'string' ? body.turnstileToken : undefined
  // Turnstile unless the site turned it off (`elkedai.auth.turnstile: false`): then only the rate limits apply.
  if (turnstileEnabled(event) && !(await verifyAuthTurnstile(token, ip))) throw authError(400, 'De spamcontrole is mislukt. Probeer het opnieuw.')

  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''
  // 3 mails per address per hour: nobody can bury a user in reset mails (or keep replacing their real link).
  // Silent like the rest: the answer must not differ for known addresses.
  const mayMail = isValidEmail(email) && !isRateLimited(`forgot-email:${email}`, 3, 60 * 60_000)
  const user = mayMail ? await getUser(authStorage(), email) : null
  if (user) {
    // In the background: waiting for SMTP would make known addresses answer measurably slower than unknown ones.
    // Errors are not shown to the visitor (that would reveal the address exists); the log tells the admin.
    const work = (async () => {
      const resetToken = await createToken(authStorage(), user.email, 'reset')
      await sendAuthMail(event, { to: user.email, purpose: 'reset', token: resetToken })
    })().catch(error => console.error('[auth] Reset mail failed for a Studio user.', error))
    event.waitUntil(work)
  }
  return { message: SENT }
})
