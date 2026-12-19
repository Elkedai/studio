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
export function isNavActionActive(action: ElkedaiNavAction, current: { route: string, fsPath: string }): boolean {
  if (action.type === 'media') return current.route === 'media'
  if (current.route !== 'content') return false
  if (action.type === 'file') return current.fsPath === action.name
  return current.fsPath === action.name || current.fsPath.startsWith(`${action.name}/`)
}
