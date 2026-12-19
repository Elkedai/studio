import { createError, eventHandler, getQuery, setHeader } from 'h3'
import { checkRepoPath } from '../../../utils/git-paths'
import { gitClient, requireGitUser, toHttpError } from '../../utils/git-session'

/** Elkedai fork: the remote version of a content or media file, read with the server's token. */
export default eventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  await requireGitUser(event)

  const { path } = getQuery(event)
  if (typeof path !== 'string' || !checkRepoPath(path)) {
    throw createError({ statusCode: 422, statusMessage: 'Path not allowed' })
  }

  try {
    return await gitClient(event).fetchFile(path)
  }
  catch (error) {
    throw toHttpError(error)
  }
})
