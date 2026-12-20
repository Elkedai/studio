import { describe, expect, it } from 'vitest'
import { clampNavWidth, isNavActionActive, shellOffsets, SHELL_NAV_MAX_WIDTH, SHELL_NAV_MIN_WIDTH, SHELL_NAV_WIDTH, SHELL_RAIL_WIDTH, SHELL_TOPBAR_HEIGHT, deviceLayout } from '../../../src/utils/shell'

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

  it('menu: active on that menu\'s screen only', () => {
    expect(isNavActionActive({ type: 'menu', name: 'main' }, { route: 'menu', fsPath: '', param: 'main' })).toBe(true)
    expect(isNavActionActive({ type: 'menu', name: 'main' }, { route: 'menu', fsPath: '', param: 'footer' })).toBe(false)
    expect(isNavActionActive({ type: 'menu', name: 'main' }, { route: 'content', fsPath: 'main' })).toBe(false)
  })

  it('account and activity: active on their own screen only', () => {
    expect(isNavActionActive({ type: 'account' }, { route: 'account', fsPath: 'pages' })).toBe(true)
    expect(isNavActionActive({ type: 'account' }, { route: 'activity', fsPath: 'pages' })).toBe(false)
    expect(isNavActionActive({ type: 'activity' }, { route: 'activity', fsPath: 'pages' })).toBe(true)
    expect(isNavActionActive({ type: 'activity' }, { route: 'users', fsPath: 'pages' })).toBe(false)
  })

  it('users: active on the users screen only', () => {
    expect(isNavActionActive({ type: 'users' }, { route: 'users', fsPath: 'pages' })).toBe(true)
    expect(isNavActionActive({ type: 'users' }, { route: 'content', fsPath: 'pages' })).toBe(false)
    expect(isNavActionActive({ type: 'folder', name: 'pages' }, { route: 'users', fsPath: 'pages' })).toBe(false)
  })

  it('media: active on the media screen', () => {
    expect(isNavActionActive({ type: 'media' }, { route: 'media', fsPath: 'public' })).toBe(true)
    expect(isNavActionActive({ type: 'media' }, { route: 'content', fsPath: 'pages' })).toBe(false)
  })
})

describe('deviceLayout', () => {
  const area = { width: 720, height: 844 }

  it('shows the site as is without a device', () => {
    expect(deviceLayout(area, 'off')).toBeNull()
  })

  it('scales a phone as a whole to fit, centred, with the page at the phone viewport', () => {
    const layout = deviceLayout(area, 'mobile')!
    expect(layout.scale).toBeCloseTo(772 / 844)
    expect(layout.frame).toEqual({ left: 170, top: 24, width: 381, height: 796 })
    expect(layout.screen).toEqual({ left: 182, top: 36, width: 357, height: 772 })
    expect(layout.viewport).toEqual({ width: 390, height: 844 })
  })

  it('shows a phone at full size when there is room', () => {
    const layout = deviceLayout({ width: 1200, height: 1000 }, 'mobile')!
    expect(layout.scale).toBe(1)
    expect(layout.frame).toEqual({ left: 393, top: 66, width: 414, height: 868 })
  })

  it('fits a desktop window to the width and fills the height below its toolbar', () => {
    const layout = deviceLayout(area, 'desktop')!
    expect(layout.scale).toBeCloseTo(672 / 1280)
    expect(layout.frame).toEqual({ left: 24, top: 24, width: 672, height: 796 })
    expect(layout.screen).toEqual({ left: 24, top: 64, width: 672, height: 756 })
    expect(layout.viewport).toEqual({ width: 1280, height: 1440 })
  })

  it('turns a phone on its side in landscape', () => {
    const layout = deviceLayout({ width: 1200, height: 1000 }, 'mobile', 'landscape')!
    expect(layout.scale).toBe(1)
    expect(layout.frame).toEqual({ left: 166, top: 293, width: 868, height: 414 })
    expect(layout.viewport).toEqual({ width: 844, height: 390 })
  })

  it('keeps a desktop window as it is in landscape', () => {
    expect(deviceLayout(area, 'desktop', 'landscape')).toEqual(deviceLayout(area, 'desktop'))
  })

  it('never makes the screen narrower than nothing', () => {
    const layout = deviceLayout({ ...area, width: 20 }, 'tablet')!
    expect(layout.screen.width).toBe(0)
    expect(layout.scale).toBe(0)
  })
})
