import { describe, it, expect } from 'vitest'
import { createGitHubServerClient } from '../../src/runtime/server/utils/git-github'
import type { GitHubFetch } from '../../src/runtime/server/utils/git-github'

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status })
}

function fail(message: string, status: number): never {
  throw httpError(message, status)
}

type Call = { url: string, method: string, body?: Record<string, unknown> }

function fakeGitHub(overrides: Record<string, (call: Call) => unknown> = {}) {
  const calls: Call[] = []
  let blob = 0
  const routes: Record<string, (call: Call) => unknown> = {
    'GET /user': () => ({ id: 42, login: 'elkedai-bot', name: null }),
    'GET /repos/acme/site/git/refs/heads/main': () => ({ object: { sha: 'head1' } }),
    'GET /repos/acme/site/git/commits/head1': () => ({ tree: { sha: 'tree1' } }),
    'POST /repos/acme/site/git/blobs': () => ({ sha: `blob${++blob}` }),
    'POST /repos/acme/site/git/trees': () => ({ sha: 'tree2' }),
    'POST /repos/acme/site/git/commits': () => ({ sha: 'commit2' }),
    'PATCH /repos/acme/site/git/refs/heads/main': () => ({}),
    ...overrides,
  }
  const fetch: GitHubFetch = async (url, options = {}) => {
    const call = { url, method: options.method ?? 'GET', body: options.body as Record<string, unknown> | undefined }
    calls.push(call)
    const route = routes[`${call.method} ${url.split('?')[0]}`]
    if (!route) {
      throw httpError(`Unexpected ${call.method} ${url}`, 500)
    }
    return route(call)
  }
  return { calls, fetch }
}

const options = { token: 'github_pat_test', owner: 'acme', repo: 'site', branch: 'main', rootDir: 'web' }
const files = [
  { path: 'content/a.md', status: 'updated' as const, content: 'hello', encoding: 'utf-8' as const },
  { path: 'public/x.png', status: 'created' as const, content: 'aGk=', encoding: 'base64' as const },
  { path: 'content/old.md', status: 'deleted' as const, content: null },
]

describe('createGitHubServerClient (Elkedai fork: commits stay on the server)', () => {
  it('commits blobs, tree and commit as the bot noreply address', async () => {
    const gh = fakeGitHub()
    const result = await createGitHubServerClient({ ...options, fetch: gh.fetch }).commit({ files, message: 'Update' })

    expect(gh.calls.filter(c => c.url.endsWith('/git/blobs'))).toHaveLength(2)
    const tree = gh.calls.find(c => c.url.endsWith('/git/trees'))!.body!
    expect(tree.base_tree).toBe('tree1')
    expect(tree.tree).toEqual([
      { path: 'web/content/a.md', mode: '100644', type: 'blob', sha: 'blob1' },
      { path: 'web/public/x.png', mode: '100644', type: 'blob', sha: 'blob2' },
      { path: 'web/content/old.md', mode: '100644', type: 'blob', sha: null },
    ])
    const commit = gh.calls.find(c => c.method === 'POST' && c.url.endsWith('/git/commits'))!.body!
    expect(commit.message).toBe('Update')
    expect(commit.parents).toEqual(['head1'])
    expect(commit.author).toMatchObject({ name: 'elkedai-bot', email: '42+elkedai-bot@users.noreply.github.com' })
    expect(gh.calls.at(-1)).toMatchObject({ method: 'PATCH', body: { sha: 'commit2' } })
    expect(result).toEqual({ success: true, commitSha: 'commit2', url: 'https://github.com/acme/site/commit/commit2' })
  })

  it('refuses with 502 when the token owner cannot be read, before touching the repo', async () => {
    const gh = fakeGitHub({ 'GET /user': () => fail('Bad credentials', 401) })
    await expect(createGitHubServerClient({ ...options, fetch: gh.fetch }).commit({ files, message: 'm' })).rejects.toMatchObject({ status: 502 })
    expect(gh.calls).toHaveLength(1)
  })

  it('answers 409 when the branch moved during the commit', async () => {
    const gh = fakeGitHub({ 'PATCH /repos/acme/site/git/refs/heads/main': () => fail('not fast forward', 422) })
    await expect(createGitHubServerClient({ ...options, fetch: gh.fetch }).commit({ files, message: 'm' })).rejects.toMatchObject({ status: 409 })
  })

  it('hides GitHub error bodies behind a 502', async () => {
    const gh = fakeGitHub({ 'POST /repos/acme/site/git/trees': () => fail('secret detail', 500) })
    const error = await createGitHubServerClient({ ...options, fetch: gh.fetch }).commit({ files, message: 'm' }).catch(e => e)
    expect(error.status).toBe(502)
    expect(error.message).not.toContain('secret detail')
  })

  it('fetches a file relative to rootDir and maps it', async () => {
    const gh = fakeGitHub({
      'GET /repos/acme/site/contents/web/content/a.md': () => ({ name: 'a.md', path: 'web/content/a.md', sha: 's', size: 5, url: 'u', content: 'aGVsbG8=', encoding: 'base64', _links: {} }),
    })
    const file = await createGitHubServerClient({ ...options, fetch: gh.fetch }).fetchFile('content/a.md')
    expect(gh.calls[0]!.url).toBe('/repos/acme/site/contents/web/content/a.md?ref=main')
    expect(file).toEqual({ provider: 'github', name: 'a.md', path: 'web/content/a.md', sha: 's', size: 5, url: 'u', content: 'aGVsbG8=', encoding: 'base64' })
  })

  it('refuses to run without owner and repository instead of asking GitHub for nonsense', async () => {
    const gh = fakeGitHub()
    expect(() => createGitHubServerClient({ ...options, owner: '', fetch: gh.fetch })).toThrow(expect.objectContaining({ status: 500 }))
    expect(() => createGitHubServerClient({ ...options, repo: undefined as unknown as string, fetch: gh.fetch })).toThrow(expect.objectContaining({ status: 500 }))
    expect(gh.calls).toHaveLength(0)
  })

  it('returns null for a file GitHub does not have', async () => {
    const gh = fakeGitHub({ 'GET /repos/acme/site/contents/web/content/nope.md': () => fail('Not Found', 404) })
    expect(await createGitHubServerClient({ ...options, fetch: gh.fetch }).fetchFile('content/nope.md')).toBeNull()
  })
})
