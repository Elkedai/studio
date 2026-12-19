import { describe, expect, it } from 'vitest'
import { isNavActionActive, shellOffsets, SHELL_NAV_WIDTH, SHELL_RAIL_WIDTH, SHELL_TOPBAR_HEIGHT } from '../../../src/utils/shell'

describe('shellOffsets', () => {
  it('main nav + open panel + top bar', () => {
    expect(shellOffsets({ navCollapsed: false, panelOpen: true, panelWidth: 440 }))
      .toEqual({ left: SHELL_NAV_WIDTH + 440, top: SHELL_TOPBAR_HEIGHT })
  })

  it('icon rail instead of the main nav', () => {
    expect(shellOffsets({ navCollapsed: true, panelOpen: true, panelWidth: 500 }))
      .toEqual({ left: SHELL_RAIL_WIDTH + 500, top: SHELL_TOPBAR_HEIGHT })
  })

  it('closed panel: only the main nav pushes the site', () => {
    expect(shellOffsets({ navCollapsed: false, panelOpen: false, panelWidth: 440 }))
      .toEqual({ left: SHELL_NAV_WIDTH, top: SHELL_TOPBAR_HEIGHT })
  })
})

describe('isNavActionActive', () => {
  it('folder: active for the folder and everything inside it', () => {
    const action = { type: 'folder' as const, name: 'pages' }
    expect(isNavActionActive(action, { route: 'content', fsPath: 'pages' })).toBe(true)
    expect(isNavActionActive(action, { route: 'content', fsPath: 'pages/1.over-ons/1.team.md' })).toBe(true)
    expect(isNavActionActive(action, { route: 'content', fsPath: 'pages-old/x.md' })).toBe(false)
    expect(isNavActionActive(action, { route: 'media', fsPath: 'pages' })).toBe(false)
  })

  it('file: active only for that file', () => {
    const action = { type: 'file' as const, name: 'settings.yml' }
    expect(isNavActionActive(action, { route: 'content', fsPath: 'settings.yml' })).toBe(true)
    expect(isNavActionActive(action, { route: 'content', fsPath: 'pages/settings.yml' })).toBe(false)
  })

  it('media: active on the media screen', () => {
    expect(isNavActionActive({ type: 'media' }, { route: 'media', fsPath: 'public' })).toBe(true)
    expect(isNavActionActive({ type: 'media' }, { route: 'content', fsPath: 'pages' })).toBe(false)
  })
})
