import { defineEventHandler, readBody, createError } from 'h3'
import { isOverLimit, recordHit, clearHits } from '../../../auth/rate-limit'
import { assertSameOrigin, authError, authStorage, requireStudioUser, sendPasswordChangedMail, startSession } from '../utils'
import { saveUser } from '../../../auth/store'
import { changePassword } from '../../../auth/account'

/**
 * Studio → Mijn account: change your own password with the current one. Other devices are logged out, this one is
 * re-sealed with the new session version. A failing notification mail does not undo the change.
 */
export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const { user } = await requireStudioUser(event)
  // Like login: guessing the current password from a stolen session must stay slow (5 wrong ones per 15 minutes).
  const key = `account-password:${user.email}`
  if (isOverLimit(key, 5, 15 * 60_000)) {
    throw authError(429, 'Te veel pogingen. Probeer het over een kwartier opnieuw.')
  }

  const body = await readBody<{ current?: unknown, password?: unknown }>(event)
  const result = await changePassword(user, body?.current, body?.password)
  if ('problem' in result) {
    if (result.field === 'current') recordHit(key)
    throw createError({ statusCode: 422, statusMessage: result.problem, data: { message: result.problem, field: result.field } })
  }

  clearHits(key)
  await saveUser(authStorage(), result.user)
  await startSession(event, result.user)
  try {
    await sendPasswordChangedMail(event, result.user.email)
  }
  catch (error) {
    console.error('[auth] password-changed mail failed', error)
  }
  return null
})
