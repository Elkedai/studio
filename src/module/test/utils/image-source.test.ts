import { describe, it, expect } from 'vitest'
import { isForeignImageId } from '../../src/runtime/utils/image-source'

describe('isForeignImageId (Elkedai fork: no SSRF via the Studio image route)', () => {
  it('refuses URLs, protocol-relative ids and backslashes', () => {
    expect(isForeignImageId('http://169.254.169.254/latest/meta-data/')).toBe(true)
    expect(isForeignImageId('https://example.com/a.png')).toBe(true)
    expect(isForeignImageId('//evil.example/a.png')).toBe(true)
    expect(isForeignImageId('\\\\evil\\a.png')).toBe(true)
    expect(isForeignImageId('file:///etc/passwd')).toBe(true)
  })

  it('accepts plain paths of the site', () => {
    expect(isForeignImageId('images/photo.jpg')).toBe(false)
    expect(isForeignImageId('/images/photo.jpg')).toBe(false)
  })
})
