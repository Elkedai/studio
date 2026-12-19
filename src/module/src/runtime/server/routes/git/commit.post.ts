import { eventHandler, readBody, setHeader } from 'h3'
import { commitMessage, validateCommitRequest } from '../../../utils/git-commit'
import { assertCommitBodySize, assertCommitRate, assertSameOrigin, gitClient, requireGitUser, toHttpError } from '../../utils/git-session'

/**
 * Elkedai fork: publish drafts with the server's token. Only `content/**` and `public/**` may change; the author is
 * the token owner's noreply address and the editor (from the session, never the request) a co-author.
 */
export default eventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  assertSameOrigin(event)
  assertCommitBodySize(event)
  const user = await requireGitUser(event)
  assertCommitRate(user.email)

  try {
    const { message, files } = validateCommitRequest(await readBody(event))
    const result = await gitClient(event).commit({ files, message: commitMessage(message, user) })
    console.info('[studio] commit', user.email, files.length, result.commitSha)
    return result
  }
  catch (error) {
    throw toHttpError(error)
  }
})
