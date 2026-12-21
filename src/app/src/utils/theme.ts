/** Elkedai fork: Studio theme choice (Licht / Donker / Systeem) stored in studio-preferences. */

export const THEMES = ['light', 'dark', 'system'] as const

export type Theme = typeof THEMES[number]

/** The saved choice, or 'system' for a missing or unknown value. */
export function normalizeTheme(value: unknown): Theme {
  return (THEMES as readonly unknown[]).includes(value) ? value as Theme : 'system'
}

/** The colour mode Studio shows: 'system' follows the device. */
export function resolveColorMode(theme: Theme, prefersDark: boolean): 'light' | 'dark' {
  if (theme === 'system') return prefersDark ? 'dark' : 'light'
  return theme
}
