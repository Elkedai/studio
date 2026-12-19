import type { H3Event } from 'h3'
import { createError, getHeader, getRequestHost, useSession } from 'h3'
import { useRuntimeConfig } from '#imports'
import { studioSessionConfig } from './session'
import { createGitHubServerClient } from './git-github'
import { COMMIT_LIMITS, GitRequestError, originMatchesHost } from '../../utils/git-commit'

/**
 * Elkedai fork: request checks for `/__nuxt_studio/git/*` (`studio.elkedai.serverGit`).
 * Unlike `requireStudioAuth`, the session check also applies in dev builds: a local production-mode test runs under
 * `nuxt dev` with a real repository token.
 */
export async function requireGitUser(event: H3Event): Promise<{ name: string, email: string }> {
  const session = await useSession(event, studioSessionConfig(event))
  const user = session.data?.user as { name?: string, email?: string } | undefined
  // 401 (not Studio's usual 404): the browser provider must tell "log in again" apart from "file not found".
  if (!user?.email) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', data: { message: 'Je sessie is verlopen. Log opnieuw in.' } })
  }
  return { name: user.name || user.email, email: user.email }
}

/** Same-origin POSTs only: the session cookie is SameSite=Lax, this closes the rest. */
export function assertSameOrigin(event: H3Event) {
  if (!originMatchesHost(getHeader(event, 'origin'), getRequestHost(event, { xForwardedHost: true }))) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }
}

/** Refuse a body without a known, acceptable size before reading it. */
export function assertCommitBodySize(event: H3Event) {
  const length = getHeader(event, 'content-length')
  if (getHeader(event, 'transfer-encoding') || !length || !/^\d+$/.test(length)) {
    throw createError({ statusCode: 411, statusMessage: 'Length Required' })
  }
  if (Number(length) > COMMIT_LIMITS.bodyBytes) {
    throw createError({ statusCode: 413, statusMessage: 'Payload Too Large' })
  }
}

const COMMIT_WINDOW = 10 * 60 * 1000
const COMMITS_PER_WINDOW = 30
const commitsByUser = new Map<string, number[]>()

/** 30 commits per user per 10 minutes (in memory, per server process). */
export function assertCommitRate(email: string, now = Date.now()) {
  for (const [key, hits] of commitsByUser) {
    if (!hits.some(time => now - time < COMMIT_WINDOW)) commitsByUser.delete(key)
  }
  const recent = (commitsByUser.get(email) ?? []).filter(time => now - time < COMMIT_WINDOW)
  if (recent.length >= COMMITS_PER_WINDOW) {
    throw createError({ statusCode: 429, statusMessage: 'Te veel publicaties. Probeer het over een paar minuten opnieuw.' })
  }
  recent.push(now)
  commitsByUser.set(email, recent)
}

export function gitClient(event: H3Event) {
  const config = useRuntimeConfig(event)
  const repository = config.public.studio.repository as { owner: string, repo: string, branch: string, rootDir?: string, instanceUrl?: string }
  const token = config.studio?.git?.githubToken as string | undefined
  if (!token) {
    throw createError({ statusCode: 500, statusMessage: 'Missing access token for github Git provider' })
  }
  return createGitHubServerClient({
    token,
    owner: repository.owner,
    repo: repository.repo,
    branch: repository.branch,
    rootDir: repository.rootDir ?? '',
    instanceUrl: repository.instanceUrl,
  })
}

/** GitRequestError → h3 error with a message Studio can show. */
export function toHttpError(error: unknown) {
  if (error instanceof GitRequestError) {
    return createError({ statusCode: error.status, statusMessage: error.message, data: { message: error.message } })
  }
  return error
}
