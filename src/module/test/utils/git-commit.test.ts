import { describe, it, expect } from 'vitest'
import { validateCommitRequest, noreplyAuthor, commitMessage, GitRequestError, COMMIT_LIMITS, originMatchesHost } from '../../src/runtime/utils/git-commit'

const file = (over: Record<string, unknown> = {}) => ({ path: 'content/a.md', status: 'updated', content: 'x', encoding: 'utf-8', ...over })

function statusOf(body: unknown): number | undefined {
  try {
    validateCommitRequest(body)
  }
  catch (error) {
    expect(error).toBeInstanceOf(GitRequestError)
    return (error as GitRequestError).status
  }
  return undefined
}

describe('validateCommitRequest (Elkedai fork: server-side commits)', () => {
  it('passes a valid request through and drops pristine files', () => {
    const result = validateCommitRequest({
      message: 'Update',
      files: [file(), file({ path: 'public/x.png', status: 'created', encoding: 'base64' }), file({ path: 'content/b.md', status: 'deleted', content: null }), file({ path: 'content/c.md', status: 'pristine' })],
    })
    expect(result.message).toBe('Update')
    expect(result.files.map(f => f.path)).toEqual(['content/a.md', 'public/x.png', 'content/b.md'])
  })

  it.each([
    ['no body', null],
    ['empty message', { message: '', files: [file()] }],
    ['message not a string', { message: 1, files: [file()] }],
    ['message too long', { message: 'x'.repeat(COMMIT_LIMITS.messageLength + 1), files: [file()] }],
    ['files not an array', { message: 'm', files: 'x' }],
    ['too many files', { message: 'm', files: Array.from({ length: COMMIT_LIMITS.files + 1 }, (_, i) => file({ path: `content/${i}.md` })) }],
    ['refused path', { message: 'm', files: [file(), file({ path: 'server/api/x.ts' })] }],
    ['unknown status', { message: 'm', files: [file({ status: 'renamed' })] }],
    ['unknown encoding', { message: 'm', files: [file({ encoding: 'latin1' })] }],
    ['update without content', { message: 'm', files: [file({ content: null })] }],
    ['only pristine files', { message: 'm', files: [file({ status: 'pristine' })] }],
  ])('refuses %s with 422', (_, body) => {
    expect(statusOf(body)).toBe(422)
  })

  it('names the refused path', () => {
    expect(() => validateCommitRequest({ message: 'm', files: [file({ path: 'package.json' })] })).toThrow(/package\.json/)
  })
})

describe('commit author', () => {
  it('uses the token owner noreply address', () => {
    expect(noreplyAuthor({ id: 42, login: 'elkedai-bot', name: null })).toEqual({ name: 'elkedai-bot', email: '42+elkedai-bot@users.noreply.github.com' })
    expect(noreplyAuthor({ id: 7, login: 'bot', name: 'Elkedai Bot' }).name).toBe('Elkedai Bot')
  })

  it('adds the editor and Studio as co-authors', () => {
    expect(commitMessage('Update', { name: 'Jan', email: 'jan@klant.nl' }))
      .toBe('Update\n\nCo-authored-by: Jan <jan@klant.nl>\nCo-authored-by: Studio <noreply@nuxt.studio>')
  })
})

describe('originMatchesHost (same-origin check behind TLS proxies)', () => {
  it('matches on host only, whatever protocol the proxy reports', () => {
    expect(originMatchesHost('https://www.klant.nl', 'www.klant.nl')).toBe(true)
    expect(originMatchesHost('http://127.0.0.1:3999', '127.0.0.1:3999')).toBe(true)
  })

  it.each([
    ['https://evil.test', 'www.klant.nl'],
    ['https://www.klant.nl.evil.test', 'www.klant.nl'],
    ['null', 'www.klant.nl'],
    [undefined, 'www.klant.nl'],
    ['https://www.klant.nl', ''],
  ])('refuses origin %j for host %j', (origin, host) => {
    expect(originMatchesHost(origin, host)).toBe(false)
  })
})
