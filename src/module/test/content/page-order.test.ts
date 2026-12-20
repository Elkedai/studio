import { describe, expect, it } from 'vitest'
import { checkPageOrder, compareStems, sortByOrder, syncPageOrder } from '../../src/runtime/content/shared/page-order'

const ROOT = 'collections/pages/nl/'
const files = ['index.md', 'contact.md', 'over-ons/index.md', 'over-ons/team.md', 'werkwijze.md'].map(f => ROOT + f)

describe('page order', () => {
  it('syncPageOrder keeps listed pages in place, appends missing ones, drops entries without a page', () => {
    const order = ['werkwijze', 'weg', { 'over-ons': ['team', 'ook-weg'] }]
    expect(syncPageOrder(order, files, ROOT)).toEqual(['werkwijze', { 'over-ons': ['team'] }, 'contact'])
    expect(syncPageOrder([], files, ROOT)).toEqual(['contact', { 'over-ons': ['team'] }, 'werkwijze'])
  })

  it('syncPageOrder: a flat collection with its own root', () => {
    const root = 'collections/diensten/nl/'
    expect(syncPageOrder(['web'], [`${root}video.md`, `${root}web.md`, 'collections/pages/nl/x.md'], root)).toEqual(['web', 'video'])
  })

  it('checkPageOrder reports missing pages, unknown and duplicate entries', () => {
    expect(checkPageOrder(['contact', { 'over-ons': ['team'] }, 'werkwijze'], files, ROOT)).toEqual([])
    expect(checkPageOrder(['contact', 'contact', 'oud', 'over-ons'], files, ROOT)).toEqual([
      '/contact staat er twee keer in',
      '/oud heeft geen pagina',
      '/over-ons/team ontbreekt',
      '/werkwijze ontbreekt',
    ])
  })

  it('compareStems: index first, tree order per level, unlisted last by name', () => {
    const order = ['werkwijze', { 'over-ons': ['team', 'visie'] }]
    const stems = ['over-ons/visie', 'contact', 'over-ons/team', 'werkwijze', 'over-ons/index', 'index'].map(s => `${ROOT}${s}`)
    expect(stems.sort((a, b) => compareStems(order, a, b)).map(s => s.slice(ROOT.length)))
      .toEqual(['index', 'werkwijze', 'over-ons/index', 'over-ons/team', 'over-ons/visie', 'contact'])
  })

  it('sortByOrder orders a collection by its tree (URL below its base), unlisted entries last by name', () => {
    const p = (path: string, title = path) => ({ path, title })
    const video = p('/diensten/video', 'video')
    const web = p('/diensten/web', 'web')
    const drone = p('/diensten/drone', 'drone')
    expect(sortByOrder([video, drone, web], ['web', 'video'], '/diensten').map(x => x.title)).toEqual(['web', 'video', 'drone'])
    expect(sortByOrder([web, video], [], '/diensten').map(x => x.title)).toEqual(['video', 'web'])
    const pages = [p('/over-ons/team'), p('/diensten'), p('/over-ons'), p('/')]
    expect(sortByOrder(pages, ['over-ons', 'diensten']).map(x => x.path)).toEqual(['/', '/over-ons', '/over-ons/team', '/diensten'])
  })
})
