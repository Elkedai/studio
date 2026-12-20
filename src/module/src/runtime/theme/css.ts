import { RADII, UI_MAP, resolveTokens } from './tokens'
import type { Mode, ThemeOptions } from './tokens'

const uiMapping = () => Object.entries(UI_MAP).map(([ui, token]) => `${ui}: var(--st-${token});`)

export function themeCss(options: ThemeOptions = {}, warn?: (message: string) => void): string {
  const tokens = resolveTokens(options, warn)
  const rule = (selector: string, mode: Mode, extra: string[] = []) => {
    const declarations = [
      ...Object.entries(tokens[mode]).map(([token, value]) => `--st-${token}: ${value};`),
      ...extra,
      ...uiMapping(),
    ]
    return `${selector} { ${declarations.join(' ')} }`
  }
  const radii = Object.entries(RADII).map(([name, value]) => `--st-${name}: ${value};`)
  return `${rule(':host, .light', 'light', radii)}\n${rule('.dark', 'dark')}`
}

/** Login pages: light tokens as `--sa-*` variables (inline style on `.studio-auth`). */
export function authVars(options: ThemeOptions = {}, warn?: (message: string) => void): Record<`--sa-${string}`, string> {
  const t = resolveTokens(options, warn).light
  return {
    '--sa-text': t.ink,
    '--sa-muted': t.muted,
    '--sa-bg': t.surface,
    '--sa-surface': t.canvas,
    '--sa-border': t.field,
    '--sa-line': t['line-2'],
    '--sa-error': t.err,
    '--sa-success': t.ok,
    '--sa-primary': t.primary,
    '--sa-focus': t.accent,
  }
}
