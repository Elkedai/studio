import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DraftStatus } from '../../../../src/types/draft'
import { StudioFeature } from '../../../../src/types'
import { createServerProvider } from '../../../../src/utils/providers/server'
import { createGitHubProvider } from '../../../../src/utils/providers/github'

const mock$fetch = vi.fn()

vi.mock('ofetch', () => ({
  ofetch: Object.assign((...args: unknown[]) => mock$fetch(...args), { create: vi.fn(() => mock$fetch) }),
}))

const options = {
  provider: 'github' as const,
  owner: 'acme',
  repo: 'site',
  branch: 'main',
  rootDir: 'web',
  authorName: 'Jan',
  authorEmail: 'jan@klant.nl',
}

describe('createServerProvider (Elkedai fork: git through the server, no token in the browser)', () => {
  beforeEach(() => {
    mock$fetch.mockReset()
  })

  it('reads a file through the server route and caches it', async () => {
    mock$fetch.mockResolvedValue({ provider: 'github', name: 'a.md', path: 'web/content/a.md', sha: 's', size: 1, url: 'u' })
    const provider = createServerProvider(options)

    const file = await provider.fetchFile('content/a.md', { cached: true })
    await provider.fetchFile('content/a.md', { cached: true })

    expect(mock$fetch).toHaveBeenCalledTimes(1)
    expect(mock$fetch).toHaveBeenCalledWith('/__nuxt_studio/git/file', expect.objectContaining({ query: { path: 'content/a.md' } }))
    expect(file?.sha).toBe('s')
  })

  it('returns null when the server finds no file', async () => {
    mock$fetch.mockResolvedValue(null)
    expect(await createServerProvider(options).fetchFile('content/nope.md')).toBeNull()
  })

  it('stops with a log-in message when the session has expired, instead of treating the file as new', async () => {
    mock$fetch.mockRejectedValue(Object.assign(new Error('x'), { status: 401 }))
    await expect(createServerProvider(options).fetchFile('content/a.md')).rejects.toThrow('Je sessie is verlopen')
  })

  it.each([502, 500, 422])('keeps editing possible when reading fails with %i (logs, returns null like the GitHub provider)', async (status) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mock$fetch.mockRejectedValue(Object.assign(new Error('x'), { status }))
    expect(await createServerProvider(options).fetchFile('content/a.md')).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('posts the message and only changed files', async () => {
    mock$fetch.mockResolvedValue({ success: true, commitSha: 'c1', url: 'https://github.com/acme/site/commit/c1' })
    const result = await createServerProvider(options).commitFiles([
      { path: 'content/a.md', content: 'x', status: DraftStatus.Updated, encoding: 'utf-8' },
      { path: 'content/b.md', content: 'y', status: DraftStatus.Pristine },
    ], 'Update')

    expect(mock$fetch).toHaveBeenCalledWith('/__nuxt_studio/git/commit', expect.objectContaining({
      method: 'POST',
      body: { message: 'Update', files: [{ path: 'content/a.md', content: 'x', status: DraftStatus.Updated, encoding: 'utf-8' }] },
    }))
    expect(result).toEqual({ success: true, commitSha: 'c1', url: 'https://github.com/acme/site/commit/c1' })
  })

  it('surfaces the server message when publishing fails', async () => {
    mock$fetch.mockRejectedValue(Object.assign(new Error('409'), { status: 409, data: { message: 'Iemand anders heeft net gepubliceerd. Probeer opnieuw.' } }))
    await expect(createServerProvider(options).commitFiles([{ path: 'content/a.md', content: 'x', status: DraftStatus.Updated }], 'm'))
      .rejects.toThrow('Iemand anders heeft net gepubliceerd')
  })

  it('builds the same GitHub links as the GitHub provider', () => {
    const server = createServerProvider(options)
    const github = createGitHubProvider({ ...options, token: 'unused' })
    expect(server.getFileUrl(StudioFeature.Content, 'pages/a.md')).toBe(github.getFileUrl(StudioFeature.Content, 'pages/a.md'))
    expect(server.getBranchUrl()).toBe(github.getBranchUrl())
    expect(server.getCommitUrl('c1')).toBe(github.getCommitUrl('c1'))
    expect(server.getRepositoryInfo()).toEqual(github.getRepositoryInfo())
  })
})
