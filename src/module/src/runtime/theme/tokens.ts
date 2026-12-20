import { readableColor } from './contrast'

export type Mode = 'light' | 'dark'

export type ColorToken
  = | 'canvas' | 'surface' | 'sunken' | 'hover'
    | 'ink' | 'ink-2' | 'muted' | 'dim'
    | 'line' | 'line-2' | 'field'
    | 'primary' | 'on-primary'
    | 'accent' | 'accent-soft'
    | 'ok' | 'ok-soft' | 'warn' | 'warn-soft' | 'err' | 'err-soft'

export type TokenSet = Record<ColorToken, string>

export const TOKENS: Record<Mode, TokenSet> = {
  light: {
    'canvas': '#f3f4f6',
    'surface': '#ffffff',
    'sunken': '#f8f9fa',
    'hover': '#f1f2f4',
    'ink': '#111827',
    'ink-2': '#374151',
    'muted': '#4b5563',
    'dim': '#646b77',
    'line': '#e5e7eb',
    'line-2': '#d1d5db',
    'field': '#838a95',
    'primary': '#111827',
    'on-primary': '#ffffff',
    'accent': '#2451d6',
    'accent-soft': '#edf1fd',
    'ok': '#15803d',
    'ok-soft': '#eaf7ef',
    'warn': '#9a5b00',
    'warn-soft': '#fdf4e3',
    'err': '#b91c1c',
    'err-soft': '#fdeeee',
  },
  dark: {
    'canvas': '#15181e',
    'surface': '#1c2027',
    'sunken': '#171a20',
    'hover': '#252a33',
    'ink': '#f3f4f6',
    'ink-2': '#d1d5db',
    'muted': '#aab1bd',
    'dim': '#939bab',
    'line': '#2b303a',
    'line-2': '#3a404c',
    'field': '#6f7785',
    'primary': '#f3f4f6',
    'on-primary': '#111827',
    'accent': '#8eabff',
    'accent-soft': '#1f2840',
    'ok': '#5bd98a',
    'ok-soft': '#16291e',
    'warn': '#f2c14e',
    'warn-soft': '#2d2512',
    'err': '#ff8a8a',
    'err-soft': '#341a1c',
  },
}

export const RADII = { 'r-sm': '6px', 'r': '8px', 'r-lg': '12px' } as const

export const UI_MAP: Record<`--ui-${string}`, ColorToken> = {
  '--ui-primary': 'primary',
  '--ui-text-highlighted': 'ink',
  '--ui-text': 'ink',
  '--ui-text-toned': 'ink-2',
  '--ui-text-muted': 'muted',
  '--ui-text-dimmed': 'dim',
  '--ui-border': 'line',
  '--ui-border-muted': 'line',
  '--ui-border-accented': 'line-2',
  '--ui-bg': 'surface',
  '--ui-bg-muted': 'sunken',
  '--ui-bg-elevated': 'canvas',
  '--ui-bg-accented': 'line',
  '--ui-error': 'err',
  '--ui-success': 'ok',
  '--ui-warning': 'warn',
}

export const CONTRAST_RULES: ReadonlyArray<{ fg: ColorToken, bg: ColorToken[], min: number }> = [
  ...(['ink', 'ink-2', 'muted', 'dim'] as const).map(fg => ({
    fg,
    bg: ['canvas', 'surface', 'sunken', 'hover'] as ColorToken[],
    min: 4.5,
  })),
  { fg: 'on-primary', bg: ['primary'], min: 4.5 },
  { fg: 'accent', bg: ['surface', 'canvas', 'accent-soft'], min: 4.5 },
  { fg: 'ok', bg: ['ok-soft', 'surface'], min: 4.5 },
  { fg: 'warn', bg: ['warn-soft', 'surface'], min: 4.5 },
  { fg: 'err', bg: ['err-soft', 'surface'], min: 4.5 },
  { fg: 'field', bg: ['canvas', 'surface', 'sunken'], min: 3 },
]

export interface ThemeOptions {
  brandColor?: unknown
  accentColor?: unknown
}

const isSet = (value: unknown) => value !== undefined && value !== ''

export function resolveTokens(
  options: ThemeOptions = {},
  warn: (message: string) => void = message => console.warn(message),
): Record<Mode, TokenSet> {
  const out: Record<Mode, TokenSet> = { light: { ...TOKENS.light }, dark: { ...TOKENS.dark } }

  const brand = readableColor(options.brandColor, ['#ffffff'], 4.5, TOKENS.light.primary)
  if (isSet(options.brandColor) && brand === TOKENS.light.primary && String(options.brandColor).trim() !== TOKENS.light.primary)
    warn(`[studio] studio.elkedai.brandColor "${String(options.brandColor)}" is not a hex colour with 4.5:1 on white; using #111827.`)
  out.light.primary = brand

  const accent = readableColor(options.accentColor, ['#ffffff', TOKENS.light.canvas, TOKENS.light['accent-soft']], 4.5, TOKENS.light.accent)
  if (isSet(options.accentColor) && accent === TOKENS.light.accent && String(options.accentColor).trim() !== TOKENS.light.accent)
    warn(`[studio] studio.elkedai.accentColor "${String(options.accentColor)}" is not a hex colour with 4.5:1 on white, canvas and accent-soft; using #2451d6.`)
  out.light.accent = accent

  return out
}
