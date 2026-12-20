/** The login pages under Studio's route (`studio.route`, e.g. `/cms`). */
export function authPaths(route: string): { base: string, login: string, forgot: string, setPassword: string } {
  const base = route.replace(/\/+$/, '') || '/'
  const under = base === '/' ? '' : base
  return {
    base,
    login: `${under}/inloggen`,
    forgot: `${under}/wachtwoord-vergeten`,
    setPassword: `${under}/wachtwoord-instellen`,
  }
}
