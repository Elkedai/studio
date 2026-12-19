import type { ElkedaiNavAction } from '../types'

// Elkedai: app shell (studio.elkedai.shell) — main sidebar, top bar, and the editor panel next to the site.

export const SHELL_NAV_WIDTH = 240
export const SHELL_RAIL_WIDTH = 64
export const SHELL_TOPBAR_HEIGHT = 56

interface ShellState {
  navCollapsed: boolean
  panelOpen: boolean
  panelWidth: number
}

/** How far the site is pushed right and down by the shell. */
export function shellOffsets({ navCollapsed, panelOpen, panelWidth }: ShellState): { left: number, top: number } {
  const nav = navCollapsed ? SHELL_RAIL_WIDTH : SHELL_NAV_WIDTH
  return { left: nav + (panelOpen ? panelWidth : 0), top: SHELL_TOPBAR_HEIGHT }
}

/** Whether a main-nav item is the place that is open now. */
export function isNavActionActive(action: ElkedaiNavAction, current: { route: string, fsPath: string }): boolean {
  if (action.type === 'media') return current.route === 'media'
  if (current.route !== 'content') return false
  if (action.type === 'file') return current.fsPath === action.name
  return current.fsPath === action.name || current.fsPath.startsWith(`${action.name}/`)
}
