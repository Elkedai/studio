import { describe, it, expect } from 'vitest'
import { checkRepoPath, repoPath } from '../../src/runtime/utils/git-paths'

describe('checkRepoPath (Elkedai fork: Studio may only change content and media)', () => {
  it.each(['content/pages/index.md', 'content/settings.yml', 'public/images/a b.jpg', 'public/x.svg'])('allows %s', (p) => {
    expect(checkRepoPath(p)).toBe(p)
  })

  it.each([
    '', 'content', 'content/', 'public', '/content/a.md', './content/a.md', 'content/../server/x.ts', 'content/./a.md',
    'content//a.md', 'content\\a.md', 'content/%2e%2e/x', 'content/a.md?x', 'content/a.md#x', 'Content/a.md',
    'server/api/x.ts', 'nuxt.config.ts', '.github/workflows/x.yml', 'package.json', 'content/a\u0000.md',
  ])('refuses %j', (p) => {
    expect(checkRepoPath(p)).toBeNull()
  })

  it.each(['public/images/A.JPG', 'public/video/clip.webm', 'public/audio/x.mp3', 'public/images/.gitkeep', 'public/favicon.ico'])('allows media file %s in public/', (p) => {
    expect(checkRepoPath(p)).toBe(p)
  })

  it.each([
    'public/evil.html', 'public/cms/inloggen/index.html', 'public/x.js', 'public/x.mjs', 'public/x.css', 'public/x.json',
    'public/x.xml', 'public/robots.txt', 'public/a.svg.gz', 'public/a.png.br', 'public/.well-known/x.png',
    'public/.htaccess', 'public/images/.gitkeep/x.png', 'public/noextension',
  ])('refuses non-media file %j in public/ (it would be served on the site origin)', (p) => {
    expect(checkRepoPath(p)).toBeNull()
  })

  it('refuses anything that is not a string', () => {
    expect(checkRepoPath(undefined as unknown as string)).toBeNull()
    expect(checkRepoPath(['content/a.md'] as unknown as string)).toBeNull()
  })

  it('joins rootDir on the server side', () => {
    expect(repoPath('', 'content/a.md')).toBe('content/a.md')
    expect(repoPath('/site/', 'content/a.md')).toBe('site/content/a.md')
    expect(repoPath('apps/web', 'public/x.png')).toBe('apps/web/public/x.png')
  })
})
