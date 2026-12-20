/** Elkedai fork: site-specific Studio settings (`studio.elkedai` in nuxt.config). */

export type ElkedaiNavAction
  = | { type: 'folder', name: string }
    | { type: 'file', name: string }
    | { type: 'media' }
    /** The site's user management screen (pages/users.vue), backed by `users.endpoint`. */
    | { type: 'users' }
    /** Mijn account (pages/account.vue): own name, password, other devices; backed by `account.endpoint`. */
    | { type: 'account' }
    /** Activiteit (pages/activity.vue): recent publications, from `/__nuxt_studio/git/commits` (needs `serverGit`). */
    | { type: 'activity' }

export interface ElkedaiNavItem {
  label: string
  /** Iconify name, e.g. `i-lucide-file-text`. Not shown on sub-items. */
  icon?: string
  action?: ElkedaiNavAction
  children?: ElkedaiNavItem[]
  /** Only shown to users with one of these roles (the `role` the site's login puts in the session). */
  roles?: string[]
}

export interface ElkedaiNavGroup {
  label: string
  items: ElkedaiNavItem[]
}

export interface ElkedaiOptions {
  /** The site logs users in itself; see the module option. */
  customAuth?: boolean
  /** Git reads and commits go through the server; the browser has no token. See the module option. */
  serverGit?: boolean
  /** New and duplicated pages/posts get a fixed frontmatter `pageId` (for id-based internal links). See the module option. */
  pageIds?: boolean
  /** Display names for content folders in the breadcrumb, by exact path. */
  folderLabels?: Record<string, string>
  /** Show the Content/Media tabs (default true). */
  tabs?: boolean
  /** Grouped navigation on the Content start screen, instead of the folder/file lists. */
  nav?: ElkedaiNavGroup[]
  /** Focus point picker under `<name><suffix>` text fields next to an image field `<name>`; suffix default `Focus`. */
  focusPoint?: boolean | { suffix?: string }
  /** Statamic-style page tree in the `pages` folder (nesting sets the URL). */
  pageTree?: ElkedaiPageTreeOptions
  /** Outline the site section of the block being edited in the page editor. */
  highlight?: boolean
  /** Studio's primary colour (buttons, active items), e.g. `#2b5fad`. Keep 4.5:1 contrast with white. */
  brandColor?: string
  /**
   * App shell: main sidebar (site name, `nav`, account), a top bar (breadcrumb, publish) and the editor
   * panel next to the site. From 768px wide. `title`: site name, or read from a data file field.
   */
  shell?: boolean | { title?: string | { file: string, field: string } }
  /** User management (nav action `{ type: 'users' }`): the site's API, default `/api/studio/users`. */
  users?: { endpoint?: string }
  /** Mijn account (nav action `{ type: 'account' }`): the site's API, default `/api/studio/account`. */
  account?: { endpoint?: string }
}

export interface ElkedaiPageTreeOptions {
  /** Pages that cannot be nested, renamed or deleted (by slug). Default `['index']`. */
  lockedPages?: string[]
  /** Data file with a `redirects: [{ from, to }]` list, for the 301s of changed URLs. Default `redirects.yml`. */
  redirectsFile?: string
  /** Top-level slugs the site uses itself (e.g. `['cms']` for the login): no page can be created, renamed or moved there. */
  reservedSlugs?: string[]
}
