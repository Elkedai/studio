import { defineEventHandler, readBody } from 'h3'
import { isRateLimited } from '../../../auth/rate-limit'
import { assertSameOrigin, authError, authStorage, clientIp, pendingLogin, startSession } from '../utils'
import { getUser } from '../../../auth/store'
import { verifyLoginCode } from '../../../auth/mfa'
import { safeRedirect } from '../../../auth/origin'

const EXPIRED = 'Je inlogpoging is verlopen. Log opnieuw in.'

/** Step 2 of the login: the code from the e-mail. Only for the browser that entered the password. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  if (isRateLimited(`login-code:${clientIp(event)}`, 20, 15 * 60_000)) {
    throw authError(429, 'Te veel pogingen. Probeer het over een kwartier opnieuw.')
  }

  const pending = await pendingLogin(event)
  const { email, challengeId, redirect } = pending.data
  if (!email || !challengeId) throw authError(400, EXPIRED)

  const body = await readBody<{ code?: unknown }>(event)
  const code = typeof body?.code === 'string' ? body.code.replace(/\s/g, '') : ''
  const result = /^\d{6}$/.test(code) ? await verifyLoginCode(authStorage(), email, challengeId, code) : 'wrong'

  if (result === 'wrong') throw authError(401, 'Deze code klopt niet. Controleer de code in de e-mail.')
  if (result !== 'ok') {
    await pending.clear()
    throw authError(400, result === 'locked' ? 'Te vaak een verkeerde code. Log opnieuw in voor een nieuwe code.' : EXPIRED)
  }

  await pending.clear()
  const user = await getUser(authStorage(), email)
  if (!user) throw authError(400, EXPIRED)
  await startSession(event, user)
  return { redirect: safeRedirect(redirect) }
})
