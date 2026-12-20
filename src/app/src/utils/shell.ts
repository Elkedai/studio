import type { ElkedaiNavAction } from '../types'

// Elkedai: app shell (studio.elkedai.shell) — main sidebar, top bar, and the editor panel next to the site.

export const SHELL_NAV_WIDTH = 240
export const SHELL_NAV_MIN_WIDTH = 200
export const SHELL_NAV_MAX_WIDTH = 360
export const SHELL_RAIL_WIDTH = 64
export const SHELL_TOPBAR_HEIGHT = 56

interface ShellState {
  /** Current main nav width: the icon rail or the (resizable) full nav. */
  navWidth: number
  panelOpen: boolean
  panelWidth: number
}

/** How far the site is pushed right and down by the shell. */
export function shellOffsets({ navWidth, panelOpen, panelWidth }: ShellState): { left: number, top: number } {
  return { left: navWidth + (panelOpen ? panelWidth : 0), top: SHELL_TOPBAR_HEIGHT }
}

/** Main nav width within its limits; a broken stored value falls back to the default. */
export function clampNavWidth(width: number): number {
  if (!Number.isFinite(width)) return SHELL_NAV_WIDTH
  return Math.min(SHELL_NAV_MAX_WIDTH, Math.max(SHELL_NAV_MIN_WIDTH, Math.round(width)))
}

/** Whether a main-nav item is the place that is open now. */
export function isNavActionActive(action: ElkedaiNavAction, current: { route: string, fsPath: string, param?: string }): boolean {
  if (action.type === 'menu') return current.route === 'menu' && current.param === action.name
  if (action.type !== 'folder' && action.type !== 'file') return current.route === action.type
  if (current.route !== 'content') return false
  if (action.type === 'file') return current.fsPath === action.name
  return current.fsPath === action.name || current.fsPath.startsWith(`${action.name}/`)
}

/** Device preview: the page in an iframe at a device width, inside a simple device frame. */
export type ShellDevice = 'off' | 'desktop' | 'tablet' | 'mobile'
/** Phones and tablets can be turned on their side; desktop ignores it. */
export type ShellOrientation = 'portrait' | 'landscape'

interface DeviceSpec {
  /** Viewport of the page in CSS pixels; desktop has no fixed height (it fills the area). */
  width: number
  height?: number
  /** Border around the screen; radius of the outer body and of the screen. */
  bezel: number
  radius: number
  screenRadius: number
  /** Window toolbar above the screen (desktop browser window). */
  bar: number
}

export const SHELL_DEVICES: Record<Exclude<ShellDevice, 'off'>, DeviceSpec> = {
  desktop: { width: 1280, bezel: 0, radius: 12, screenRadius: 0, bar: 40 },
  tablet: { width: 820, height: 1180, bezel: 20, radius: 38, screenRadius: 18, bar: 0 },
  mobile: { width: 390, height: 844, bezel: 12, radius: 56, screenRadius: 44, bar: 0 },
}

/** Room between the frame and the edges of the site area. */
export const SHELL_DEVICE_MARGIN = 24

interface Rect { left: number, top: number, width: number, height: number }

export interface DeviceLayout {
  /** Frame and screen, relative to the site area. */
  frame: Rect
  screen: Rect
  /** The page's own viewport (iframe size before scaling) and the scale that fits it on the screen. */
  viewport: { width: number, height: number }
  scale: number
}

/** Frame, screen and page viewport for a device in the site area (right of the panel, below the top bar). */
export function deviceLayout(
  area: { width: number, height: number },
  device: ShellDevice,
  orientation: ShellOrientation = 'portrait',
): DeviceLayout | null {
  if (device === 'off') return null
  const spec = SHELL_DEVICES[device]
  const { bezel, bar } = spec
  const turned = orientation === 'landscape' && spec.height !== undefined
  const width = turned ? spec.height! : spec.width
  const height = turned ? spec.width : spec.height
  const roomWidth = Math.max(0, area.width - 2 * SHELL_DEVICE_MARGIN - 2 * bezel)
  const roomHeight = Math.max(0, area.height - 2 * SHELL_DEVICE_MARGIN - 2 * bezel - bar)
  // Phones and tablets keep their shape (scaled as a whole); desktop fits the width and fills the height.
  const scale = Math.min(1, roomWidth / width, height ? roomHeight / height : 1)
  const screenWidth = Math.round(width * scale)
  const screenHeight = height ? Math.round(height * scale) : roomHeight
  const frame = {
    left: Math.round((area.width - screenWidth - 2 * bezel) / 2),
    top: height ? Math.round((area.height - screenHeight - 2 * bezel - bar) / 2) : SHELL_DEVICE_MARGIN,
    width: screenWidth + 2 * bezel,
    height: screenHeight + 2 * bezel + bar,
  }
  const screen = { left: frame.left + bezel, top: frame.top + bezel + bar, width: screenWidth, height: screenHeight }
  return {
    frame,
    screen,
    viewport: { width, height: height ?? (scale > 0 ? Math.round(screenHeight / scale) : screenHeight) },
    scale,
  }
}
