import { ofetch } from 'ofetch'
import { GitRequestError, noreplyAuthor } from '../../utils/git-commit'
import type { CommitFile } from '../../utils/git-commit'
import { repoPath } from '../../utils/git-paths'
import { toActivity } from '../../utils/git-activity'
import type { ActivityItem, GitHubCommitDetail } from '../../utils/git-activity'

/**
 * Elkedai fork: the GitHub side of server-side commits (`studio.elkedai.serverGit`). The repository token is used
 * only here; the browser talks to `/__nuxt_studio/git/*` and never sees it. Same API sequence as the app's GitHub
 * provider (src/app/src/utils/providers/github.ts), with the bot's noreply address as author.
 */
// GitHub answers are untyped JSON here; each use reads only the fields it needs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GitHubFetch = (url: string, options?: { method?: string, body?: unknown }) => Promise<any>

export interface GitHubServerOptions {
  token: string
  owner: string
  repo: string
  branch: string
  rootDir: string
  instanceUrl?: string
  fetch?: GitHubFetch
}

export interface ServerGitFile {
  provider: 'github'
  name: string
  path: string
  sha: string
  size: number
  url: string
  content?: string
  encoding?: 'utf-8' | 'base64'
}

function statusOf(error: unknown): number | undefined {
  const e = error as { status?: number, statusCode?: number, response?: { status?: number } }
  return e?.status ?? e?.statusCode ?? e?.response?.status
}

/** Commit details by repository and sha: a commit never changes, so each is fetched once per server process. */
const commitDetails = new Map<string, GitHubCommitDetail>()
const MAX_CACHED_COMMITS = 500

export function createGitHubServerClient(options: GitHubServerOptions) {
  const { token, owner, repo, branch, rootDir } = options
  // Fail loudly: without these GitHub answers 404 for everything and Studio would treat every file as new.
  if (!owner || !repo || !branch) {
    throw new GitRequestError(500, 'Studio repository is not configured (owner, repo, branch).')
  }
  const instanceUrl = (options.instanceUrl || 'https://github.com').replace(/\/+$/, '')
  const isEnterprise = new URL(instanceUrl).hostname !== 'github.com'

  const fetch: GitHubFetch = options.fetch ?? ofetch.create({
    baseURL: isEnterprise ? `${instanceUrl}/api/v3` : 'https://api.github.com',
    headers: {
      Authorization: token.startsWith('github_pat_') ? `token ${token}` : `Bearer ${token}`,
      Accept: 'application/vnd.github.v3+json',
    },
  }) as GitHubFetch

  const repoApi = `/repos/${owner}/${repo}`
  let author: { name: string, email: string } | null = null

  async function commitAuthor() {
    if (author) return author
    try {
      author = noreplyAuthor(await fetch('/user'))
      return author
    }
    catch {
      throw new GitRequestError(502, 'De GitHub-koppeling werkt niet. Neem contact op met de beheerder.')
    }
  }

  async function fetchFile(path: string): Promise<ServerGitFile | null> {
    try {
      const file = await fetch(`${repoApi}/contents/${repoPath(rootDir, path)}?ref=${encodeURIComponent(branch)}`)
      const { name, path: filePath, sha, size, url, content, encoding } = file
      return { provider: 'github', name, path: filePath, sha, size, url, content, encoding }
    }
    catch (error) {
      if (statusOf(error) === 404) return null
      throw new GitRequestError(502, 'Ophalen bij GitHub is mislukt.')
    }
  }

  async function commit({ files, message }: { files: CommitFile[], message: string }) {
    const { name, email } = await commitAuthor()
    let step = 'prepare'
    try {
      const ref = await fetch(`${repoApi}/git/refs/heads/${branch}`)
      const head = ref.object.sha
      const base = await fetch(`${repoApi}/git/commits/${head}`)

      const tree = []
      for (const file of files) {
        const path = repoPath(rootDir, file.path)
        if (file.status === 'deleted') {
          tree.push({ path, mode: '100644', type: 'blob', sha: null })
          continue
        }
        const blob = await fetch(`${repoApi}/git/blobs`, { method: 'POST', body: { content: file.content, encoding: file.encoding ?? 'utf-8' } })
        tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha })
      }

      const newTree = await fetch(`${repoApi}/git/trees`, { method: 'POST', body: { base_tree: base.tree.sha, tree } })
      const newCommit = await fetch(`${repoApi}/git/commits`, {
        method: 'POST',
        body: { message, tree: newTree.sha, parents: [head], author: { name, email, date: new Date().toISOString() } },
      })
      step = 'ref'
      await fetch(`${repoApi}/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: newCommit.sha } })

      return { success: true as const, commitSha: newCommit.sha as string, url: `${instanceUrl}/${owner}/${repo}/commit/${newCommit.sha}` }
    }
    catch (error) {
      if (step === 'ref' && statusOf(error) === 422) {
        throw new GitRequestError(409, 'Iemand anders heeft net gepubliceerd. Probeer opnieuw.')
      }
      throw new GitRequestError(502, 'Publiceren bij GitHub is mislukt.')
    }
  }

  /** The branch's latest commits, newest first (Studio → Activiteit). */
  async function listCommits(limit: number): Promise<ActivityItem[]> {
    try {
      const list: { sha: string }[] = await fetch(`${repoApi}/commits?sha=${encodeURIComponent(branch)}&per_page=${limit}`)
      const details = await Promise.all(list.map(async ({ sha }) => {
        const key = `${instanceUrl}${repoApi}@${sha}`
        let detail = commitDetails.get(key)
        if (!detail) {
          detail = await fetch(`${repoApi}/commits/${sha}`) as GitHubCommitDetail
          if (commitDetails.size >= MAX_CACHED_COMMITS) commitDetails.delete(commitDetails.keys().next().value!)
          commitDetails.set(key, detail)
        }
        return detail
      }))
      return details.map(detail => toActivity(detail, rootDir))
    }
    catch {
      throw new GitRequestError(502, 'Ophalen van de activiteit bij GitHub is mislukt.')
    }
  }

  return { fetchFile, commit, listCommits }
}
