// Elkedai: the project's brand colour (studio.elkedai.brandColor) as Studio's primary colour.

const SAFE_VALUE = /^[#\w\s(),.%/-]+$/

function supportsColor(value: string): boolean {
  return typeof CSS !== 'undefined' && CSS.supports('color', value)
}

/** CSS rule that sets `--ui-primary` in light mode, or '' when the value is missing or not a colour. */
export function brandColorCss(value: unknown, isColor: (value: string) => boolean = supportsColor): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  const color = value.trim()
  if (!SAFE_VALUE.test(color) || !isColor(color)) {
    console.warn(`[nuxt-studio] studio.elkedai.brandColor "${color}" is not a CSS colour; using the default.`)
    return ''
  }
  return `:host, .light { --ui-primary: ${color}; }`
}
