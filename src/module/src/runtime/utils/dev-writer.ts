/**
 * Elkedai fork: debounced writes for the dev filesystem, one debounce per path.
 *
 * Every caller's promise settles with the write that carried its value (or a
 * later value for the same path): it rejects when that write fails, so a lost
 * save is never silent. Writes to one path run in order, never concurrently.
 */
interface Waiter {
  resolve: () => void
  reject: (error: unknown) => void
}

interface Pending<T> {
  timer: ReturnType<typeof setTimeout> | undefined
  value: T
  waiters: Waiter[]
}

export function createPathDebouncedWriter<T>(
  write: (fsPath: string, value: T) => Promise<void>,
  wait: number,
) {
  const pending = new Map<string, Pending<T>>()
  const inFlight = new Map<string, Promise<void>>()

  function run(fsPath: string, entry: Pending<T>) {
    pending.delete(fsPath)
    const previous = inFlight.get(fsPath) ?? Promise.resolve()
    const current = previous.catch(() => {}).then(() => write(fsPath, entry.value))
    inFlight.set(fsPath, current)
    current
      .then(
        () => entry.waiters.forEach(waiter => waiter.resolve()),
        error => entry.waiters.forEach(waiter => waiter.reject(error)),
      )
      .finally(() => {
        if (inFlight.get(fsPath) === current) inFlight.delete(fsPath)
      })
  }

  return {
    write(fsPath: string, value: T): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        const entry = pending.get(fsPath) ?? { timer: undefined, value, waiters: [] }
        clearTimeout(entry.timer)
        entry.value = value
        entry.waiters.push({ resolve, reject })
        entry.timer = setTimeout(() => run(fsPath, entry), wait)
        pending.set(fsPath, entry)
      })
    },

    /**
     * Drop a not-yet-started write for `fsPath` (its callers resolve: the file
     * is going away) and wait for a write already in flight, so a delete can
     * never be followed by a late write that brings the file back.
     */
    async discard(fsPath: string): Promise<void> {
      const entry = pending.get(fsPath)
      if (entry) {
        clearTimeout(entry.timer)
        pending.delete(fsPath)
        entry.waiters.forEach(waiter => waiter.resolve())
      }
      await inFlight.get(fsPath)?.catch(() => {})
    },
  }
}
