import { describe, it, expect } from 'vitest'
import { parseEditor, toActivity } from '../../src/runtime/utils/git-activity'
import { createGitHubServerClient } from '../../src/runtime/server/utils/git-github'
import type { GitHubFetch } from '../../src/runtime/server/utils/git-github'

const studioCommit = 'Pagina Diensten bijgewerkt\n\nCo-authored-by: Anna de Vries <anna@example.nl>\nCo-authored-by: Studio <noreply@nuxt.studio>'

describe('parseEditor (Elkedai fork: who published, from the commit trailer)', () => {
  it('reads the editor name from the Co-authored-by trailer, not the Studio one', () => {
    expect(parseEditor(studioCommit)).toBe('Anna de Vries')
  })

  it('is null for a commit without an editor trailer (a developer push)', () => {
    expect(parseEditor('Fix header\n\nCo-authored-by: Studio <noreply@nuxt.studio>')).toBeNull()
    expect(parseEditor('Fix header')).toBeNull()
  })
})

describe('toActivity', () => {
  const detail = {
    sha: 'abc123',
    html_url: 'https://github.com/acme/site/commit/abc123',
    commit: { message: studioCommit, author: { name: 'elkedai-bot', date: '2026-12-19T13:02:00Z' } },
    files: [
      { filename: 'web/content/collections/diensten/nl/web.md', status: 'modified' },
      { filename: 'web/public/img/new.png', status: 'added' },
      { filename: 'web/content/old.md', status: 'removed' },
      { filename: 'web/app/pages/index.vue', status: 'modified' },
      { filename: 'other/content/x.md', status: 'modified' },
    ],
  }

  it('keeps the first message line, editor, date and the content/public files without rootDir', () => {
    expect(toActivity(detail, 'web')).toEqual({
      sha: 'abc123',
      url: 'https://github.com/acme/site/commit/abc123',
      date: '2026-12-19T13:02:00Z',
      message: 'Pagina Diensten bijgewerkt',
      editor: 'Anna de Vries',
      author: 'elkedai-bot',
      files: [
        { path: 'content/collections/diensten/nl/web.md', status: 'updated' },
        { path: 'public/img/new.png', status: 'created' },
        { path: 'content/old.md', status: 'deleted' },
      ],
    })
  })

  it('works without rootDir and without a files list', () => {
    const activity = toActivity({ ...detail, files: undefined }, '')
    expect(activity.files).toEqual([])
    expect(toActivity({ ...detail, files: [{ filename: 'content/a.md', status: 'renamed' }] }, '').files)
      .toEqual([{ path: 'content/a.md', status: 'updated' }])
  })
})

describe('createGitHubServerClient.listCommits', () => {
  function fake() {
    const calls: string[] = []
    const fetch: GitHubFetch = async (url) => {
      calls.push(url)
      if (url.startsWith('/repos/acme/log/commits?')) return [{ sha: 's1' }, { sha: 's2' }]
      const sha = url.split('/').pop()
      return { sha, html_url: `u/${sha}`, commit: { message: `m ${sha}`, author: { name: 'bot', date: '2026-12-19T10:00:00Z' } }, files: [] }
    }
    return { calls, fetch }
  }

  it('lists the branch commits newest first with their details', async () => {
    const gh = fake()
    const client = createGitHubServerClient({ token: 't', owner: 'acme', repo: 'log', branch: 'main', rootDir: '', fetch: gh.fetch })
    const commits = await client.listCommits(2)
    expect(gh.calls[0]).toBe('/repos/acme/log/commits?sha=main&per_page=2')
    expect(commits.map(c => c.sha)).toEqual(['s1', 's2'])
    expect(commits[0].message).toBe('m s1')
  })

  it('fetches each commit\'s details once (a commit never changes)', async () => {
    const gh = fake()
    const client = createGitHubServerClient({ token: 't', owner: 'acme', repo: 'log', branch: 'main', rootDir: '', fetch: gh.fetch })
    await client.listCommits(2)
    gh.calls.length = 0
    await client.listCommits(2)
    expect(gh.calls).toEqual(['/repos/acme/log/commits?sha=main&per_page=2'])
  })

  it('fails with a Dutch message when GitHub does not answer', async () => {
    const client = createGitHubServerClient({ token: 't', owner: 'acme', repo: 'down', branch: 'main', rootDir: '', fetch: async () => {
      throw Object.assign(new Error('boom'), { status: 500 })
    } })
    await expect(client.listCommits(5)).rejects.toMatchObject({ status: 502, message: 'Ophalen van de activiteit bij GitHub is mislukt.' })
  })
})
