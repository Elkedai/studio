import { chmodSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import fsDriver from 'unstorage/drivers/fs'
import { defineNitroPlugin } from 'nitropack/runtime'
// @ts-expect-error useStorage is not defined in .nuxt/imports.d.ts
import { useStorage } from '#imports'

/**
 * Studio users live in `.data/auth` next to the running server (production: symlink to a shared folder, so they
 * survive deploys). Mounted at runtime: `nitro.storage` would bake in the absolute path of the build machine.
 * Not in git: password hashes and tokens. The `studio-user-invite` CLI uses the same folder.
 * Replaces any `auth` mount of the site.
 */
export default defineNitroPlugin(() => {
  const base = resolve(process.cwd(), '.data/auth')
  // Only the server's own user may read the hashes and tokens.
  mkdirSync(base, { recursive: true, mode: 0o700 })
  try {
    chmodSync(base, 0o700)
  }
  catch {
    // Not the owner (e.g. a mounted volume): leave it to the deploy setup.
  }
  useStorage().mount('auth', fsDriver({ base }))
})
