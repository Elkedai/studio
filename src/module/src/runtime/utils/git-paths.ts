/**
 * Elkedai fork: the only repository paths Studio may read or change through the server (`content/…`, `public/…`).
 * Strict on purpose: no normalising, no decoding — a path that needs either is refused, so `..`, encoded dots,
 * backslashes or a different casing can never reach code, config or workflows.
 */
const ROOTS = new Set(['content', 'public'])

/**
 * Files under `public/` are served as-is on the site origin, before any route: HTML, scripts or `index.html` there
 * would let an editor replace pages (the login) or run script as whoever opens it. Only the media types Studio
 * uploads (src/app/src/utils/file.ts MEDIA_EXTENSIONS), plus the empty `.gitkeep` Studio writes for new folders.
 */
const PUBLIC_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'svg', 'webp', 'avif', 'ico', 'gif',
  'mp4', 'mov', 'avi', 'mkv', 'webm',
  'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
])

function isAllowedPublicFile(segments: string[]): boolean {
  const name = segments.at(-1)!
  if (segments.slice(0, -1).some(segment => segment.startsWith('.'))) return false
  if (name === '.gitkeep') return true
  if (name.startsWith('.')) return false
  const dot = name.lastIndexOf('.')
  return dot > 0 && PUBLIC_EXTENSIONS.has(name.slice(dot + 1).toLowerCase())
}

/** The path unchanged when Studio may use it, otherwise null. */
export function checkRepoPath(path: string): string | null {
  if (typeof path !== 'string' || !path) return null
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1F\x7F\\%?#]/.test(path) || path.startsWith('/')) return null
  const segments = path.split('/')
  if (segments.length < 2 || !ROOTS.has(segments[0]!)) return null
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) return null
  if (segments[0] === 'public' && !isAllowedPublicFile(segments)) return null
  return path
}

/** `rootDir` (monorepos; set in the server config, never by the browser) joined with an allowed path. */
export function repoPath(rootDir: string, path: string): string {
  const root = rootDir.replace(/^\/+|\/+$/g, '')
  return root ? `${root}/${path}` : path
}
