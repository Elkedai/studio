import { readableColor } from '../theme/contrast'

/**
 * The login pages use the brand colour for white button text and for links on white: both need 4.5:1 (WCAG AA).
 * A brand colour that misses it, or one we cannot judge (not a hex colour), falls back to #111827.
 */
export function readablePrimary(color: string | undefined): string {
  return readableColor(color, ['#ffffff'], 4.5, '#111827')
}
