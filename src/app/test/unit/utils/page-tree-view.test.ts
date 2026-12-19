import { describe, it, expect } from 'vitest'
import { dropRedirectsTo } from '../../../src/utils/page-tree-view'

describe('dropRedirectsTo (page delete)', () => {
  it('removes redirects that point at deleted routes', async () => {
    let data: Record<string, unknown> = { redirects: [{ from: '/a', to: '/gone' }, { from: '/b', to: '/kept' }] }
    const studio = {
      updateData: async (_: string, change: (d: Record<string, unknown>) => Record<string, unknown>) => {
        data = change(data)
      },
    }
    expect(await dropRedirectsTo(studio, 'redirects.yml', ['/gone'])).toBeNull()
    expect(data.redirects).toEqual([{ from: '/b', to: '/kept' }])
  })

  it('returns an error for the editor when the redirects file cannot be updated', async () => {
    const studio = {
      updateData: async () => {
        throw new Error('nope')
      },
    }
    expect(await dropRedirectsTo(studio, 'redirects.yml', ['/gone']))
      .toBe('Pagina verwijderd, maar de doorverwijzing is niet opgeruimd. Controleer Doorverwijzingen.')
  })
})
