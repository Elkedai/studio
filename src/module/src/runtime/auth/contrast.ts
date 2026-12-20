const DEFAULT_PRIMARY = '#111827'

/** WCAG relative luminance of a #rgb or #rrggbb colour; null when it is not one. */
function luminance(color: string): number | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1]
  if (!hex) return null
  const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = Number.parseInt(full.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * The login pages use the brand colour for white button text and for links on white: both need 4.5:1 (WCAG AA).
 * A brand colour that misses it, or one we cannot judge (not a hex colour), falls back to #111827.
 */
export function readablePrimary(color: string | undefined): string {
  const lum = color ? luminance(color) : null
  if (lum === null) return DEFAULT_PRIMARY
  return 1.05 / (lum + 0.05) >= 4.5 ? color! : DEFAULT_PRIMARY
}
