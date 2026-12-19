import { describe, it, expect } from 'vitest'
import { studioNeedsLogin } from '../../src/runtime/utils/studio-auth-mode'

describe('studioNeedsLogin (Elkedai fork: a site with its own login uses it locally too)', () => {
  it('needs a login in production', () => {
    expect(studioNeedsLogin({ studioDev: false, customAuth: false })).toBe(true)
    expect(studioNeedsLogin({ studioDev: false, customAuth: true })).toBe(true)
  })

  it('needs a login in dev mode when the site has its own login', () => {
    expect(studioNeedsLogin({ studioDev: true, customAuth: true })).toBe(true)
  })

  it('keeps upstream dev mode without login for other sites', () => {
    expect(studioNeedsLogin({ studioDev: true, customAuth: false })).toBe(false)
  })
})
