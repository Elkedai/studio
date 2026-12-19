/**
 * Elkedai fork: upstream dev mode has no login, so the account menu is replaced by a "local filesystem" label.
 * A site with its own login (`elkedai.customAuth`) logs in locally too and keeps the account menu.
 * Mirrors `studioNeedsLogin` in the module (src/module/src/runtime/utils/studio-auth-mode.ts).
 */
export function showsLocalFilesystemLabel({ devMode, customAuth }: { devMode: boolean, customAuth: boolean }): boolean {
  return devMode && !customAuth
}
