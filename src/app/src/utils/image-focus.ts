/**
 * Focus point for cropped images (object-fit: cover): keeps the subject in view
 * at every aspect ratio.
 *
 * Elkedai fork: copy of the site's app/utils/image-focus.ts, used by the focus point picker (FormFocusPicker.vue).
 * Stored as one string:
 *   "62% 29%"        → x 62%, y 29%
 *   "62% 29% 1.2"    → plus zoom 1.2× around the focus point
 *   "top", "center"… → legacy presets
 */
export interface FocusPoint {
  x: number
  y: number
  zoom: number
}

export const FOCUS_DEFAULT: FocusPoint = { x: 50, y: 50, zoom: 1 }
export const FOCUS_ZOOM_MAX = 3

const PRESETS: Record<string, [number, number]> = {
  'center': [50, 50],
  'top': [50, 0],
  'bottom': [50, 100],
  'left': [0, 50],
  'right': [100, 50],
  'top-left': [0, 0],
  'top-right': [100, 0],
  'bottom-left': [0, 100],
  'bottom-right': [100, 100],
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const round = (value: number, decimals: number) => Number(value.toFixed(decimals))

export function parseImageFocus(value?: string | null): FocusPoint {
  const input = value?.trim().toLowerCase()
  if (!input) return { ...FOCUS_DEFAULT }

  const preset = PRESETS[input]
  if (preset) return { x: preset[0], y: preset[1], zoom: 1 }

  const match = input.match(/^(\d+(?:\.\d+)?)%?\s+(\d+(?:\.\d+)?)%?(?:\s+(\d+(?:\.\d+)?))?$/)
  if (!match) return { ...FOCUS_DEFAULT }

  return normalizeFocus({ x: Number(match[1]), y: Number(match[2]), zoom: match[3] ? Number(match[3]) : 1 })
}

export function normalizeFocus(point: FocusPoint): FocusPoint {
  return {
    x: round(clamp(point.x, 0, 100), 0),
    y: round(clamp(point.y, 0, 100), 0),
    zoom: round(clamp(point.zoom, 1, FOCUS_ZOOM_MAX), 1),
  }
}

export function formatImageFocus(point: FocusPoint): string {
  const { x, y, zoom } = normalizeFocus(point)
  return zoom > 1 ? `${x}% ${y}% ${zoom}` : `${x}% ${y}%`
}

/** Inline style for the <img>: position the crop, optionally zoom around the focus point. */
export function imageFocusStyle(value?: string | null | FocusPoint): Record<string, string> {
  const { x, y, zoom } = typeof value === 'object' && value !== null ? normalizeFocus(value) : parseImageFocus(value)
  const position = `${x}% ${y}%`
  return zoom > 1
    ? { objectPosition: position, transform: `scale(${zoom})`, transformOrigin: position }
    : { objectPosition: position }
}
