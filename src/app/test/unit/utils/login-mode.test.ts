import { describe, it, expect } from 'vitest'
import { showsLocalFilesystemLabel } from '../../../src/utils/login-mode'

describe('showsLocalFilesystemLabel (Elkedai fork: account menu also locally with the site login)', () => {
  it('shows the account menu in production', () => {
    expect(showsLocalFilesystemLabel({ devMode: false, customAuth: false })).toBe(false)
  })

  it('shows the account menu in dev mode when the site has its own login', () => {
    expect(showsLocalFilesystemLabel({ devMode: true, customAuth: true })).toBe(false)
  })

  it('keeps the upstream "local filesystem" label in dev mode without a login', () => {
    expect(showsLocalFilesystemLabel({ devMode: true, customAuth: false })).toBe(true)
  })
})
