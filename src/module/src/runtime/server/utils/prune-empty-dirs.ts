import { rmdir } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'

/**
 * Remove empty parent directories of a deleted file, walking up and stopping
 * at (never removing) `baseDir`. Paths outside `baseDir` are ignored.
 */
export async function pruneEmptyParents(baseDir: string, filePath: string): Promise<void> {
  const base = resolve(baseDir)
  let dir = dirname(resolve(filePath))

  while (dir !== base && dir.startsWith(base + sep)) {
    try {
      await rmdir(dir)
    }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOTEMPTY' || code === 'EEXIST' || code === 'ENOENT') return
      throw error
    }
    dir = dirname(dir)
  }
}

interface MountLookup {
  getMount: (key: string) => { driver: unknown }
}

/**
 * Resolve the fs base dir of a mounted storage. Must be called on the ROOT
 * storage (`useStorage()`): prefixed storages do not prefix `getMount`.
 */
export function resolveFsBase(rootStorage: MountLookup, mountName: string): string | undefined {
  const driver = rootStorage.getMount(`${mountName}:`).driver as { options?: { base?: string } } | undefined
  return driver?.options?.base || undefined
}
