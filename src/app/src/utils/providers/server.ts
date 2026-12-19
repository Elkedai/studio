import { ofetch } from 'ofetch'
import { joinURL, withoutTrailingSlash } from 'ufo'
import type { GitOptions, GitProviderAPI, GitFile, RawFile, CommitResult } from '../../types'
import { StudioFeature } from '../../types'
import { DraftStatus } from '../../types/draft'

/**
 * Elkedai fork (`studio.elkedai.serverGit`): reads and commits through the site's server routes. The repository
 * token stays on the server; the server decides author, allowed paths and repository.
 */
export function createServerProvider(options: GitOptions): GitProviderAPI {
  const { owner, repo, branch, rootDir } = options
  const instanceUrl = withoutTrailingSlash(options.instanceUrl || 'https://github.com')
  const gitFiles: Record<string, GitFile> = {}

  async function fetchFile(path: string, { cached = false }: { cached?: boolean } = {}): Promise<GitFile | null> {
    if (cached && gitFiles[path]) {
      return gitFiles[path]
    }

    try {
      const file = await ofetch<GitFile | null>('/__nuxt_studio/git/file', { query: { path }, credentials: 'same-origin' })
      if (file && cached) {
        gitFiles[path] = file
      }
      return file
    }
    catch (error) {
      // No session: stop here. Treating the file as new would make a draft without its remote version,
      // so the conflict check and the review diff would silently compare against nothing.
      if ((error as { status?: number }).status === 401) {
        throw Object.assign(new Error('Je sessie is verlopen. Log opnieuw in.'), { cause: error })
      }
      // Anything else (GitHub down, odd file name): keep editing possible, as the GitHub provider does.
      console.warn(`[Studio] Could not read ${path} from the repository`, error)
      return null
    }
  }

  async function commitFiles(files: RawFile[], message: string): Promise<CommitResult | null> {
    const changed = files.filter(file => file.status !== DraftStatus.Pristine)
    try {
      return await ofetch<CommitResult>('/__nuxt_studio/git/commit', {
        method: 'POST',
        body: { message, files: changed },
        credentials: 'same-origin',
      })
    }
    catch (error) {
      const serverMessage = (error as { data?: { message?: string } }).data?.message
      throw serverMessage ? Object.assign(new Error(serverMessage), { cause: error }) : error
    }
  }

  function getFileUrl(feature: StudioFeature, fsPath: string) {
    const featureDir = feature === StudioFeature.Content ? 'content' : 'public'
    return `${instanceUrl}/${owner}/${repo}/blob/${branch}/${joinURL(rootDir, featureDir, fsPath)}`
  }

  return {
    fetchFile,
    commitFiles,
    getRepositoryUrl: () => `${instanceUrl}/${owner}/${repo}`,
    getBranchUrl: () => `${instanceUrl}/${owner}/${repo}/tree/${branch}`,
    getCommitUrl: (sha: string) => `${instanceUrl}/${owner}/${repo}/commit/${sha}`,
    getFileUrl,
    getRepositoryInfo: () => ({ owner, repo, branch, provider: 'github' as const }),
  }
}
