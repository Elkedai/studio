const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** WCAG relative luminance of a #rgb or #rrggbb colour (trimmed); null when it is not one. */
export function luminance(color: string): number | null {
  const hex = HEX.exec(color.trim())?.[1]
  if (!hex) return null
  const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = Number.parseInt(full.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two hex colours; null when either is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a)
  const lb = luminance(b)
  if (la === null || lb === null) return null
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/**
 * The trimmed colour when it is a hex colour reaching `min` contrast against every background in `against`;
 * otherwise `fallback`. Pure: callers decide whether to warn.
 */
export function readableColor(color: unknown, against: string[], min: number, fallback: string): string {
  if (typeof color !== 'string') return fallback
  const trimmed = color.trim()
  if (!HEX.test(trimmed)) return fallback
  const passes = against.every((bg) => {
    const ratio = contrastRatio(trimmed, bg)
    return ratio !== null && ratio >= min
  })
  return passes ? trimmed : fallback
}
