/**
 * The only e-mail shape the Studio login accepts: lower case (normalise first), no characters that storage keys
 * (`?`, `:`, `/`, `\`) or mailers (`,`, `;`, quotes, `<>`, whitespace) would read as something else, at most 254.
 * Anything else never reaches storage, rate-limit keys or a mail.
 */
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL.test(email)
}
