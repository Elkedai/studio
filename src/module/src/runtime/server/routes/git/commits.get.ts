import { eventHandler, setHeader } from 'h3'
import type { ActivityItem } from '../../../utils/git-activity'
import { gitClient, requireGitUser, toHttpError } from '../../utils/git-session'

/**
 * Elkedai fork: Studio → Activiteit, the latest publications on the branch. Any logged-in Studio user. The list is
 * kept for a minute, so opening the screen often does not use up the token's GitHub rate limit.
 */
const LIMIT = 20
const LIST_TTL = 60_000
let cached: { at: number, commits: ActivityItem[] } | null = null

export default eventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  await requireGitUser(event)

  if (cached && Date.now() - cached.at < LIST_TTL) return { commits: cached.commits }
  try {
    const commits = await gitClient(event).listCommits(LIMIT)
    cached = { at: Date.now(), commits }
    return { commits }
  }
  catch (error) {
    throw toHttpError(error)
  }
})
