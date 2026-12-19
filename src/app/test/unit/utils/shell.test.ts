import { describe, expect, it } from 'vitest'
import { clampNavWidth, isNavActionActive, shellOffsets, SHELL_NAV_MAX_WIDTH, SHELL_NAV_MIN_WIDTH, SHELL_NAV_WIDTH, SHELL_RAIL_WIDTH, SHELL_TOPBAR_HEIGHT } from '../../../src/utils/shell'

describe('shellOffsets', () => {
  it('main nav + open panel + top bar', () => {
    expect(shellOffsets({ navWidth: 280, panelOpen: true, panelWidth: 440 }))
      .toEqual({ left: 280 + 440, top: SHELL_TOPBAR_HEIGHT })
  })

  it('icon rail instead of the main nav', () => {
    expect(shellOffsets({ navWidth: SHELL_RAIL_WIDTH, panelOpen: true, panelWidth: 500 }))
      .toEqual({ left: SHELL_RAIL_WIDTH + 500, top: SHELL_TOPBAR_HEIGHT })
  })

  it('closed panel: only the main nav pushes the site', () => {
    expect(shellOffsets({ navWidth: SHELL_NAV_WIDTH, panelOpen: false, panelWidth: 440 }))
      .toEqual({ left: SHELL_NAV_WIDTH, top: SHELL_TOPBAR_HEIGHT })
  })
})

describe('clampNavWidth', () => {
  it('keeps a width inside the main nav limits', () => {
    expect(clampNavWidth(300)).toBe(300)
    expect(clampNavWidth(50)).toBe(SHELL_NAV_MIN_WIDTH)
    expect(clampNavWidth(2000)).toBe(SHELL_NAV_MAX_WIDTH)
  })

  it('falls back to the default for a broken stored value', () => {
    expect(clampNavWidth(Number.NaN)).toBe(SHELL_NAV_WIDTH)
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
