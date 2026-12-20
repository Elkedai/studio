import { defineEventHandler, readBody } from 'h3'
import { isRateLimited } from '../../../auth/rate-limit'
import { assertSameOrigin, authError, authStorage, clientIp, startSession } from '../utils'
import { consumeToken, getUser, saveUser } from '../../../auth/store'
import { hashPassword, passwordProblem } from '../../../auth/password'

/** Sets the password from an invite or reset link, logs out other sessions and logs this one in. */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  if (isRateLimited(`password:${clientIp(event)}`, 10, 15 * 60_000)) {
    throw authError(429, 'Te veel pogingen. Probeer het over een kwartier opnieuw.')
  }

  const body = await readBody<{ token?: unknown, password?: unknown }>(event)
  const password = typeof body?.password === 'string' ? body.password : ''
  const problem = passwordProblem(password)
  if (problem) throw authError(422, problem)

  const storage = authStorage()
  const used = await consumeToken(storage, typeof body?.token === 'string' ? body.token : '')
  const user = used ? await getUser(storage, used.email) : null
  if (!user) throw authError(400, 'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan via "Wachtwoord vergeten".')

  const updated = { ...user, passwordHash: await hashPassword(password), sessionVersion: user.sessionVersion + 1 }
  await saveUser(storage, updated)
  await startSession(event, updated)
  return { redirect: '/' }
})
