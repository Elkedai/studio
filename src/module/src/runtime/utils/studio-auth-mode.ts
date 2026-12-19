/**
 * Elkedai fork: whether Studio needs a logged-in session. Upstream dev mode has no login (Studio opens for anyone
 * and writes to `content/`); a site with its own login (`elkedai.customAuth`) uses it locally too, so local works
 * exactly like production: log in, see who you are, log out.
 */
export function studioNeedsLogin({ studioDev, customAuth }: { studioDev: boolean, customAuth: boolean }): boolean {
  return !studioDev || customAuth
}
