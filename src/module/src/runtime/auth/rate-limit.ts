/**
 * Small in-memory sliding-window limiter (one server process; resets on restart).
 * Enough to blunt floods on a single-instance site; Turnstile does the real bot filtering.
 * Keys are short (callers validate e-mail first); at most MAX_KEYS are kept, oldest dropped first.
 */
const MAX_KEYS = 10_000
const MAX_WINDOW = 60 * 60_000
const hits = new Map<string, number[]>()

function recent(key: string, windowMs: number, now: number): number[] {
  return (hits.get(key) ?? []).filter(t => now - t < windowMs)
}

function store(key: string, times: number[]): void {
  hits.delete(key) // re-insert: Map order is then "least recently hit first"
  hits.set(key, times)
  if (hits.size <= MAX_KEYS) return
  const now = Date.now()
  for (const [k, list] of hits) {
    if (list.every(t => now - t >= MAX_WINDOW)) hits.delete(k)
  }
  for (const k of hits.keys()) {
    if (hits.size <= MAX_KEYS) break
    hits.delete(k)
  }
}

/** Counts this request first, then tells whether the key went over `limit` within `windowMs`. */
export function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const times = recent(key, windowMs, now)
  times.push(now)
  store(key, times)
  return times.length > limit
}

/** Whether the key already has `limit` hits within `windowMs`, without counting this request. */
export function isOverLimit(key: string, limit: number, windowMs: number): boolean {
  return recent(key, windowMs, Date.now()).length >= limit
}

/** Counts one hit (e.g. a failed login). */
export function recordHit(key: string): void {
  const now = Date.now()
  store(key, [...recent(key, MAX_WINDOW, now), now])
}

/** Forgets a key (e.g. after a successful login). */
export function clearHits(key: string): void {
  hits.delete(key)
}

/** Number of keys held (tests). */
export function trackedKeys(): number {
  return hits.size
}
