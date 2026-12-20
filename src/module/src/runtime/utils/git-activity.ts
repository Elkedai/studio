/**
 * Elkedai fork: Studio → Activiteit. Who published what and when, from the repository's commits. Studio commits as the
 * bot (see `noreplyAuthor`); the editor is only in the `Co-authored-by:` trailer that `commitMessage` adds.
 */
export interface ActivityFile {
  /** Repository path without `rootDir`, e.g. `content/blog/x.md`. */
  path: string
  status: 'created' | 'updated' | 'deleted'
}

export interface ActivityItem {
  sha: string
  url: string
  date: string
  /** First line of the commit message. */
  message: string
  /** Name of the Studio editor, null for commits made outside Studio. */
  editor: string | null
  /** Git author name (the bot for Studio commits). */
  author: string
  /** Changed content and media files only. */
  files: ActivityFile[]
}

/** The GitHub commit fields used here (GET /repos/{owner}/{repo}/commits/{sha}). */
export interface GitHubCommitDetail {
  sha: string
  html_url: string
  commit: { message: string, author?: { name?: string, date?: string } | null }
  files?: { filename: string, status: string }[]
}

const STUDIO_EMAIL = 'noreply@nuxt.studio'
const TRAILER = /^Co-authored-by:([^<\n]+)<([^>\n]*)>/gim

export function parseEditor(message: string): string | null {
  for (const [, name, email] of message.matchAll(TRAILER)) {
    if (email.trim().toLowerCase() !== STUDIO_EMAIL) return name.trim()
  }
  return null
}

const STATUS: Record<string, ActivityFile['status']> = { added: 'created', removed: 'deleted' }

export function toActivity(detail: GitHubCommitDetail, rootDir: string): ActivityItem {
  const prefix = rootDir ? `${rootDir.replace(/^\/+|\/+$/g, '')}/` : ''
  const files: ActivityFile[] = []
  for (const file of detail.files ?? []) {
    if (!file.filename.startsWith(prefix)) continue
    const path = file.filename.slice(prefix.length)
    if (!path.startsWith('content/') && !path.startsWith('public/')) continue
    files.push({ path, status: STATUS[file.status] ?? 'updated' })
  }
  return {
    sha: detail.sha,
    url: detail.html_url,
    date: detail.commit.author?.date ?? '',
    message: detail.commit.message.split('\n')[0] ?? '',
    editor: parseEditor(detail.commit.message),
    author: detail.commit.author?.name ?? '',
    files,
  }
}
