import { defineSiteContent } from '../../src/runtime/content/shared/layout'

/** The Elkedai layout (site content.layout.ts). */
export const layout = defineSiteContent({
  locale: 'nl',
  collections: [
    { name: 'pages', label: 'Pagina\'s' },
    { name: 'diensten', label: 'Diensten' },
    { name: 'portfolio', label: 'Portfolio' },
    { name: 'team', label: 'Team' },
  ],
  flat: [
    { collection: 'posts', dir: 'blog', url: '/blog' },
    { collection: 'faq', dir: 'taxonomies/faq/nl', url: '/faq' },
  ],
  menus: [
    { handle: 'main', label: 'Hoofdmenu' },
    { handle: 'footer', label: 'Footerlinks' },
  ],
})
