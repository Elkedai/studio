/** A Cookie request header without the cookie `name` (exact name match; other cookies kept in order). */
export function withoutCookie(header: string | undefined, name: string): string {
  return (header ?? '')
    .split(';')
    .map(part => part.trim())
    .filter(part => part && part.split('=')[0] !== name)
    .join('; ')
}
