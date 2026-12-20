import { defineNuxtModule, createResolver, addPlugin, addTypeTemplate, extendViteConfig, addServerHandler, addServerImports, addImports, useLogger, hasNuxtModule } from '@nuxt/kit'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defu } from 'defu'
import { version } from '../../../package.json'
import { setupDevMode } from './dev'
import { validateAuthConfig } from './auth'
import { setExternalMediaStorage, setDefaultMediaStorage } from './medias'
import { setAIFeature } from './ai'
import { setupElkedaiAuth } from './elkedai-auth'
import { assertContentModule, deriveContentOptions } from './elkedai-content-config'
import type { SiteContentLayout } from './runtime/content/shared/layout'
import { resolveAuthOptions, type ElkedaiAuthOptions } from './elkedai-auth-config'
import type { CommandConfig, SuggestionConfig } from '../../app/src/types/editor'

const logger = useLogger('nuxt-studio')

interface EditorOptions {
  /**
   * Commands to exclude from the editor.
   * @example ['style', 'insert', 'blockquote'] will hide the Style and Insert sections and the blockquote command.
   */
  commands?: CommandConfig
  /**
   * Component filtering options.
   */
  components?: {
    /**
     * Patterns to include components.
     * If a pattern contains a /, it will be treated as a path filter.
     * Otherwise, it will be treated as a name filter.
     */
    include?: string[]
    /**
     * Patterns to exclude components.
     * If a pattern contains a /, it will be treated as a path filter.
     * Otherwise, it will be treated as a name filter.
     */
    exclude?: string[]
    /**
     * Custom groups for the slash command menu.
     * When defined, components are organized into these groups instead of a single flat list.
     */
    groups?: Array<{
      /**
       * Label for the group.
       * @example 'Landing Page Components'
       */
      label: string
      /**
       * Patterns to include components in the group.
       * @example ['content*', 'app/components/content/landing/**']
       */
      include: string[]
    }>
    /**
     * Whether components not matching any group appear in a fallback "Components" group.
     * @default 'include'
     */
    ungrouped?: 'include' | 'omit'
  }
  /**
   * Restricts the Iconify collection prefixes available in every Studio icon picker
   * @example ['material-symbols', 'lucide']
   */
  iconLibraries?: string[]
  /**
   * TipTap slash menu suggestion settings.
   */
  suggestion?: SuggestionConfig
}

interface MediaUploadOptions {
  /**
   * Enable external storage for media uploads.
   * When enabled, media files are uploaded to cloud storage (S3, Vercel Blob, Cloudflare R2, etc.)
   * instead of being committed to Git. NuxtHub auto-detects the driver from environment variables.
   *
   * @default false
   */
  external?: boolean

  /**
   * The maximum file size for media uploads.
   * @default 10 * 1024 * 1024 (10MB)
   */
  maxFileSize?: number

  /**
   * The allowed types for media uploads.
   * @default ['image/*', 'video/*', 'audio/*']
   */
  allowedTypes?: string[]

  /**
   * The public CDN URL for the media files.
   * Falls back to the blob URL returned by the storage provider if not set.
   * @default NUXT_PUBLIC_STUDIO_MEDIA_PUBLIC_URL
   */
  publicUrl?: string

  /**
   * The prefix used for files stored in external storage.
   * Files are stored as `<prefix>/<path>` in the bucket.
   * @default 'studio'
   */
  prefix?: string
}

interface RepositoryOptions {
  /**
   * The owner of the git repository.
   */
  owner?: string
  /**
   * The repository name.
   */
  repo?: string
  /**
   * The branch to use for the git repository.
   * @default 'main'
   */
  branch?: string
  /**
   * The root directory to use for the git repository.
   * @default ''
   */
  rootDir?: string
  /**
   * Whether the repository is private or public.
   * If set to false, the 'public_repo' scope will be used instead of the 'repo' scope.
   * @default true
   */
  private?: boolean
}

interface GitHubRepositoryOptions extends RepositoryOptions {
  provider: 'github'
  /**
   * GitHub instance base web URL (for GitHub Enterprise Server).
   * Must be the web origin without a trailing slash and without `/api/v3`,
   * for example: `https://github.com` or `https://ghe.example.com`.
   * @default 'https://github.com'
   */
  instanceUrl?: string
}

interface GitLabRepositoryOptions extends RepositoryOptions {
  provider: 'gitlab'
  /**
   * The GitLab instance URL (for self-hosted instances).
   * @default 'https://gitlab.com'
   */
  instanceUrl?: string
}

export interface ElkedaiOptions {
  /**
   * Editor tabs per collection name (`{ tabs, fieldTabs? }`, same shape as `$content.editor` on the schema root).
   * Used when the collection schema root carries no tabs: Nuxt Content drops root-level editor options of
   * `type: 'page'` collections, so tab lists must come from here. Per-field `$content.editor.tab` still works.
   */
  editorTabs?: Record<string, {
    tabs: { key: string, label: string, icon?: string, body?: boolean, page?: boolean, hint?: string, fieldsLabel?: string, fieldsSummary?: string[] }[]
    fieldTabs?: Record<string, string>
  }>
  /**
   * Built-in Studio login: e-mail + password with an e-mail code, users, Mijn account, password reset, rate limits,
   * login pages under `route` and the `studio-user-invite` CLI. Implies `customAuth`. See README "Login en gebruikers".
   */
  auth?: boolean | ElkedaiAuthOptions
  /**
   * The site logs users in itself (with `setStudioUserSession`). Studio then registers no OAuth routes, no handler
   * on `route`, and no AI routes unless `ai.apiKey` is set at build time.
   */
  customAuth?: boolean
  /**
   * Studio reads and commits git files through `/__nuxt_studio/git/*` with the server's token: the token never
   * reaches the browser and only `content/**` and `public/**` can change. GitHub only.
   */
  serverGit?: boolean
  /**
   * Content layer: the site's `content.layout.ts` (`defineSiteContent` from `nuxt-studio/layout`). Derives `pageTree`,
   * `pageIds` and folder labels (keys set here win; labels are merged) and adds `useInternalLinks`, `useSiteMenu`,
   * `useContentPage`, the `/_p/<pageId>` route and `studioQueryContentPages`. See README "Contentlaag".
   */
  content?: SiteContentLayout
  /**
   * New pages and blog posts, and duplicates of pages that have one, get a fixed frontmatter `pageId`
   * (`p_` + 10 characters), so internal links can point at the id instead of the slug. Frontend only: no server routes.
   */
  pageIds?: boolean
  /**
   * Editor-hidden frontmatter keys the site writes itself (e.g. `['importedFrom']`): kept on save. Studio otherwise
   * drops hidden keys, assuming a module generates them. `pageId` is kept anyway when `pageIds` is on.
   */
  keepHiddenKeys?: string[]
  /**
   * Display names for content folders, by exact path. Example: `{ pages: "Pagina's" }`.
   */
  folderLabels?: Record<string, string>
  /**
   * Show the Content/Media tabs. Set to `false` when the site offers its own navigation:
   * the tabs hide, Media gets a "Content ›" breadcrumb and switching has no slide animation.
   * @default true
   */
  tabs?: boolean
  /**
   * Grouped navigation on the Content start screen, instead of the folder/file lists.
   * Actions: `{ type: 'folder', name: 'blog' }`, `{ type: 'file', name: 'settings.yml' }`, `{ type: 'media' }`,
   * `{ type: 'users' }` (see `users`), `{ type: 'account' }` (see `account`), `{ type: 'activity' }` (recent
   * publications, needs `serverGit`), `{ type: 'menu', name: 'main' }` (a site menu as a Statamic navigation tree:
   * `content/navigation/<name>.yaml` with `title` and `max_depth`, `content/trees/navigation/<name>.yaml` with
   * `tree`). Icons are Iconify names (`i-lucide-file-text`). `roles`: only shown to
   * users whose session `role` is listed (set by the site's own login).
   */
  nav?: Array<{ label: string, items: ElkedaiNavItem[] }>
  /**
   * Statamic-style page tree in the `pages` folder (content/pages/, nesting sets the URL).
   * `lockedPages`: slugs that cannot be nested, renamed or deleted (default `['index']`).
   * `redirectsFile`: data file with `redirects: [{ from, to }]` for the 301s of changed URLs (default `redirects.yml`).
   * `reservedSlugs`: top-level slugs the site uses itself (e.g. `['cms']`), no page may take them.
   */
  pageTree?: {
    lockedPages?: string[]
    redirectsFile?: string
    reservedSlugs?: string[]
    /** Folder of the pages (default `pages`; e.g. `collections/pages/nl`). */
    root?: string
    /** Order file `tree: [slug | { slug: [...] }]`: no numbers in file names, a move only rewrites this file. */
    orderFile?: string
    /** Flat sortable collections under their own URL: `{ root, orderFile, base }` (e.g. diensten at /diensten). */
    collections?: Array<{ root: string, orderFile: string, base: string }>
  }
  /**
   * "Focuspunt kiezen" picker under `<name><suffix>` text fields that sit next to an image field `<name>`
   * (e.g. image + imageFocus). Stores "x% y%" or "x% y% zoom". Suffix default `Focus`.
   */
  focusPoint?: boolean | { suffix?: string }
  /**
   * Outline the site section of the block being edited in the page editor
   * (block N of the page body = child N of the rendered content wrapper).
   */
  highlight?: boolean
  /**
   * Studio's primary colour (buttons, active items), e.g. `#2b5fad`. Must be hex (`#rgb`/`#rrggbb`) with 4.5:1 contrast on white;
   * otherwise the default `#111827` is used and a console warning is logged.
   * Setting any `studio.elkedai` option also turns on the Elkedai theme.
   */
  brandColor?: string
  /**
   * Focus, selection and links, e.g. `#1d4ed8`. Hex, 4.5:1 on white and on the canvas grey; otherwise the default blue.
   */
  accentColor?: string
  /**
   * App shell (Evrdai-like): main sidebar with the site name, `nav` and the account; a top bar with the
   * breadcrumb and publish button; the editor panel between them and the site. From 768px wide.
   * `title`: the site name, as text or read from a data file field (e.g. `{ file: 'settings.yml', field: 'siteName' }`).
   */
  shell?: boolean | { title?: string | { file: string, field: string } }
  /**
   * User management screen for nav action `{ type: 'users' }`. The site provides the API at `endpoint`
   * (default `/api/studio/users`): GET → `{ users: [{ email, name, role, status }], me }`, POST `{ email, name, role }`
   * (invite), POST `<endpoint>/resend` `{ email }`, DELETE `{ email }`. Errors carry `data.message` for the user.
   */
  users?: { endpoint?: string }
  /**
   * Mijn account screen for nav action `{ type: 'account' }`: the logged-in user's own details. The site provides the
   * API at `endpoint` (default `/api/studio/account`): GET and PATCH `{ name }` → `{ email, name, role }`,
   * POST `<endpoint>/password` `{ current, password }` (422 with `data.field`), POST `<endpoint>/logout-others`.
   */
  account?: { endpoint?: string }
}

export interface ElkedaiNavItem {
  label: string
  icon?: string
  action?: { type: 'folder', name: string } | { type: 'file', name: string } | { type: 'media' } | { type: 'users' }
    | { type: 'account' } | { type: 'activity' } | { type: 'menu', name: string }
  children?: ElkedaiNavItem[]
  roles?: string[]
}

export interface ModuleOptions {
  /**
   * The route to access the studio login page.
   * @default '/_studio'
   */
  route?: string

  /**
   * AI-powered content generation settings.
   */
  ai?: {
    /**
     * The Vercel AI Gateway key for AI features.
     * When set, AI-powered content generation will be enabled.
     *
     * Set via `NUXT_STUDIO_AI_API_KEY` environment variable at runtime.
     */
    apiKey?: string
    /**
     * Contextual information to guide AI content generation.
     */
    context?: {
      /**
       * The title of the project.
       * @default Reads from package.json name field
       */
      title?: string
      /**
       * The description of the project.
       * @default Reads from package.json description field
       */
      description?: string
      /**
       * The writing style to use (e.g., "technical documentation", "blog post", "marketing copy").
       */
      style?: string
      /**
       * The tone to use (e.g., "friendly and concise", "formal and professional", "casual").
       */
      tone?: string
      /**
       * Collection configuration for storing AI context files.
       * Each collection can have its own CONTEXT.md file.
       */
      collection?: {
        /**
         * The name of the collection storing AI context files.
         * @default 'studio'
         */
        name?: string
        /**
         * The folder where context files are stored.
         * @default '.studio'
         */
        folder?: string
      }
    }
    /**
     * Experimental AI features.
     */
    experimental?: {
      /**
       * Enable loading collection-specific context files from the studio collection.
       * When enabled, AI will load writing guidelines from `.studio/{collection-name}.md`.
       * @default false
       */
      collectionContext?: boolean
    }
  }

  /**
   * The authentication settings for studio.
   */
  auth?: {
    /**
     * The GitHub OAuth credentials.
     */
    github?: {
      /**
       * The GitHub OAuth client ID.
       * @default NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID
       */
      clientId?: string
      /**
       * The GitHub OAuth client secret.
       * @default NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET
       */
      clientSecret?: string
      /**
       * GitHub instance base web URL (for GitHub Enterprise Server).
       * Must be the web origin without a trailing slash and without `/api/v3`,
       * for example: `https://github.com` or `https://ghe.example.com`.
       * @default 'https://github.com'
       */
      instanceUrl?: string
      /**
       * Comma-separated list of allowed email addresses.
       * @default NUXT_STUDIO_AUTH_GITHUB_MODERATORS
       */
      moderators?: string
    }
    /**
     * The GitLab OAuth credentials.
     */
    gitlab?: {
      /**
       * The GitLab OAuth application ID.
       * @default NUXT_STUDIO_AUTH_GITLAB_APPLICATION_ID
       */
      applicationId?: string
      /**
       * The GitLab OAuth application secret.
       * @default NUXT_STUDIO_AUTH_GITLAB_APPLICATION_SECRET
       */
      applicationSecret?: string
      /**
       * The GitLab instance URL (for self-hosted instances).
       * @default 'https://gitlab.com'
       */
      instanceUrl?: string
      /**
       * Comma-separated list of allowed email addresses.
       * @default NUXT_STUDIO_AUTH_GITLAB_MODERATORS
       */
      moderators?: string
    }
    /**
     * The Google OAuth credentials.
     * Note: When using Google OAuth, you must set NUXT_STUDIO_AUTH_GOOGLE_MODERATORS to a comma-separated
     * list of authorized email addresses, and either NUXT_STUDIO_GIT_GITHUB_TOKEN or NUXT_STUDIO_GIT_GITLAB_TOKEN
     * to push changes to your repository.
     */
    google?: {
      /**
       * The Google OAuth client ID.
       * @default NUXT_STUDIO_AUTH_GOOGLE_CLIENT_ID
       */
      clientId?: string
      /**
       * The Google OAuth client secret.
       * @default NUXT_STUDIO_AUTH_GOOGLE_CLIENT_SECRET
       */
      clientSecret?: string
      /**
       * Comma-separated list of authorized email addresses.
       * Required when using Google OAuth.
       * @default NUXT_STUDIO_AUTH_GOOGLE_MODERATORS
       */
      moderators?: string
    }
    /**
     * SSO server credentials for Single Sign-On across multiple Nuxt Studio sites.
     * This enables authentication via a centralized SSO server (like nuxt-studio-sso).
     * When users authenticate with GitHub on the SSO server, their GitHub token is
     * automatically passed through, eliminating the need for NUXT_STUDIO_GIT_GITHUB_TOKEN.
     */
    sso?: {
      /**
       * The SSO server URL (e.g., 'https://auth.example.com').
       * @default NUXT_STUDIO_AUTH_SSO_SERVER_URL
       */
      serverUrl?: string
      /**
       * The SSO client ID.
       * @default NUXT_STUDIO_AUTH_SSO_CLIENT_ID
       */
      clientId?: string
      /**
       * The SSO client secret.
       * @default NUXT_STUDIO_AUTH_SSO_CLIENT_SECRET
       */
      clientSecret?: string
    }
  }
  /**
   * The git repository information to connect to.
   */
  repository?: GitHubRepositoryOptions | GitLabRepositoryOptions
  /**
   * Enable Nuxt Studio to edit content and media files on your filesystem.
   */
  dev: boolean
  /**
   * Enable Nuxt Studio to edit content and media files on your filesystem.
   *
   * @deprecated Use the 'dev' option instead.
   */
  development?: {
    sync?: boolean
  }
  /**
   * Elkedai fork: site-specific Studio settings.
   */
  elkedai?: ElkedaiOptions
  /**
   * i18n settings for the Studio.
   */
  i18n?: {
    /**
     * The default locale to use.
     * @default 'en'
     */
    defaultLocale?: string
  }
  /**
   * Editor configuration options (components, commands, icon libraries).
   */
  editor?: EditorOptions
  /**
   * @deprecated Use `editor` instead.
   */
  meta?: EditorOptions
  /**
   * Git configuration options.
   */
  git?: {
    /**
     * Commit configuration for content editor publishes.
     */
    commit?: {
      /**
       * Prefix to prepend to all commit messages (e.g. 'feat:', 'docs:', 'content:').
       * Should include trailing colon for conventional commit format.
       * @default '' (no prefix)
       */
      messagePrefix?: string
    }
  }
  /**
   * Media upload configuration for OSS (Object Storage Service) integration.
   * Allows uploading media files to external storage providers like S3, Cloudinary, etc.
   */
  media?: MediaUploadOptions
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'nuxt-studio',
    configKey: 'studio',
    version,
    docs: 'https://content.nuxt.com/studio',
  },
  defaults: {
    dev: true,
    route: '/_studio',
    ai: {
      context: {
        title: '',
        description: '',
        style: '',
        tone: '',
        collection: {
          name: 'studio',
          folder: '.studio',
        },
      },
    },
    repository: {
      provider: 'github',
      owner: undefined,
      repo: undefined,
      branch: undefined,
      rootDir: '',
      private: true,
      instanceUrl: undefined,
    },
    auth: {
      github: {
        clientId: undefined,
        clientSecret: undefined,
        instanceUrl: 'https://github.com',
      },
      gitlab: {
        applicationId: undefined,
        applicationSecret: undefined,
        instanceUrl: 'https://gitlab.com',
      },
      google: {
        clientId: undefined,
        clientSecret: undefined,
      },
      sso: {
        serverUrl: undefined,
        clientId: undefined,
        clientSecret: undefined,
      },
    },
    i18n: {
      defaultLocale: 'en',
    },
    git: {
      commit: {
        messagePrefix: '',
      },
    },
    editor: {
      commands: {
        exclude: [],
      },
      components: {
        include: [],
        exclude: [],
        groups: undefined,
        ungrouped: 'include',
      },
      suggestion: {
        limit: 200,
      },
    },
    media: {
      external: false,
      publicUrl: undefined,
      maxFileSize: 10 * 1024 * 1024,
      allowedTypes: ['image/*', 'video/*', 'audio/*'],
      prefix: 'studio',
    },
  },
  async setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)
    const runtime = (...args: string[]) => resolver.resolve('./runtime', ...args)
    const editorOptions = options.editor ?? options.meta

    const nuxtOptions = nuxt.options as typeof nuxt.options & {
      componentMeta?: { extendMetaFunctions?: Array<{ name: string, transform?: (extracted: Record<string, unknown>) => Record<string, unknown> }> }
    }
    nuxtOptions.componentMeta ||= {}
    nuxtOptions.componentMeta.extendMetaFunctions = [
      ...(nuxtOptions.componentMeta.extendMetaFunctions ?? []),
      { name: 'defineStudioMeta', transform: extracted => ({ studio: extracted }) },
    ]

    addTypeTemplate({
      filename: 'types/studio-macros.d.ts',
      getContents: () => [
        'declare global {',
        '  function defineStudioMeta<Props = unknown>(meta: import(\'nuxt-studio/app\').StudioComponentMeta<NoInfer<Props>>): void',
        '}',
        'export {}',
        '',
      ].join('\n'),
    })

    addImports([
      { name: 'useStudioLabels', from: runtime('./composables/useStudioLabels') },
      { name: 'studioField', from: runtime('./composables/useStudioLabels') },
    ])

    addServerImports([
      {
        name: 'setStudioUserSession',
        from: runtime('./server/utils/session'),
      },
      {
        name: 'clearStudioUserSession',
        from: runtime('./server/utils/session'),
      },
      {
        name: 'studioSessionConfig',
        from: runtime('./server/utils/session'),
      },
    ])

    if (nuxt.options.dev === false || options.development?.sync === false) {
      options.dev = false
    }

    const isProdBuild = nuxt.options.dev === false && nuxt.options._prepare === false

    if (isProdBuild && options.repository?.owner && options.repository?.repo) {
      logger.info(`Using repository (build-time config): ${options.repository?.provider}:${options.repository?.owner}/${options.repository?.repo}#${options.repository?.branch}`)
    }

    if (isProdBuild && !options.repository?.owner && !options.repository?.repo) {
      logger.warn([
        'Repository owner and repository name are not configured at build time.',
        'They can be supplied at runtime via:',
        '  - NUXT_PUBLIC_STUDIO_REPOSITORY_OWNER / NUXT_PUBLIC_STUDIO_REPOSITORY_REPO / NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH',
        '  - CI platform env vars: VERCEL_GIT_* or Netlify REPOSITORY_URL / BRANCH (resolved at server runtime)',
        'Note: GITHUB_ACTIONS / GITLAB_CI env vars are build-time only; use NUXT_PUBLIC_STUDIO_REPOSITORY_* for those deployments.',
      ].join('\n'))
    }

    if (isProdBuild) {
      validateAuthConfig(options)
    }

    // Elkedai fork: content layer (`elkedai.content`) fills in page tree, page ids and folder labels before any of them is read.
    if (options.elkedai?.content) {
      assertContentModule(hasNuxtModule('@nuxt/content', nuxt))
      options.elkedai = deriveContentOptions(options.elkedai, options.route!)
      addImports([
        { name: 'useInternalLinks', from: runtime('./content/composables/useInternalLinks') },
        { name: 'useSiteMenu', from: runtime('./content/composables/useSiteMenu') },
        { name: 'useContentPage', from: runtime('./content/composables/useContentPage') },
      ])
      addServerImports([{ name: 'studioQueryContentPages', from: runtime('./content/server/utils') }])
      addServerHandler({ route: '/_p/:id', method: 'get', handler: runtime('./content/server/page-ref.get') })
    }

    // Elkedai fork: with `elkedai.customAuth` the AI routes only exist when an AI key is configured at build time.
    const authOptions = resolveAuthOptions(options.elkedai?.auth)
    // The built-in login is a site login as far as Studio is concerned (runtime code reads `elkedai.customAuth`).
    if (authOptions) options.elkedai!.customAuth = true
    const customAuth = Boolean(options.elkedai?.customAuth)
    if (options.ai && (!customAuth || options.ai.apiKey)) {
      await setAIFeature(options, nuxt, runtime)
    }

    // Enable checkoutOutdatedBuildInterval to detect new deployments
    nuxt.options.experimental = nuxt.options.experimental || {}
    nuxt.options.experimental.checkOutdatedBuildInterval = 1000 * 30

    let isExternalMediaEnabled = options.media?.external
    if (isExternalMediaEnabled) {
      const isNuxtHubInstalled = hasNuxtModule('@nuxthub/core')
      // @ts-expect-error must be installed by user before enabling external media storage
      if (!isNuxtHubInstalled || !nuxt.options.hub?.blob) {
        logger.warn('You must install and enable @nuxthub/core blob storage to use external media storage. Falling back to default assets storage.')
        isExternalMediaEnabled = false
      }
    }

    if (!isExternalMediaEnabled && !options.media!.publicUrl) {
      options.media!.publicUrl = resolve(nuxt.options.rootDir, 'public')
    }

    // Public runtime config
    nuxt.options.runtimeConfig.public.studio = {
      route: options.route!,
      dev: Boolean(options.dev),
      development: {
        server: process.env.STUDIO_DEV_SERVER,
      },
      ai: {
        // Honest build-time baseline; the studio-env middleware recomputes this at runtime
        // once NUXT_STUDIO_AI_API_KEY is resolved.
        enabled: Boolean(options.ai?.apiKey),
        context: {
          collectionName: options.ai?.context?.collection?.name as string,
          contentFolder: options.ai?.context?.collection?.folder as string,
        },
        experimental: {
          collectionContext: Boolean(options.ai?.experimental?.collectionContext),
        },
      },
      // @ts-expect-error Autogenerated type does not match with options
      repository: options.repository,
      // @ts-expect-error Autogenerated type does not match with options
      i18n: options.i18n,
      // @ts-expect-error Autogenerated type does not match with options
      elkedai: options.elkedai ?? {},
      // @ts-expect-error Autogenerated type does not match with options
      media: { ...options.media, external: isExternalMediaEnabled },
      git: { commit: { messagePrefix: options.git?.commit?.messagePrefix ?? '' } },
      iconLibraries: editorOptions?.iconLibraries,
      commands: { exclude: [], ...editorOptions?.commands },
      suggestion: { limit: 200, ...editorOptions?.suggestion },
    }

    // Studio runtime config
    nuxt.options.runtimeConfig.studio = {
      ai: {
        apiKey: options.ai?.apiKey || '',
        context: options.ai?.context as never,
        experimental: options.ai?.experimental,
      },
      auth: {
        sessionSecret: '',
        github: {
          clientId: options.auth?.github?.clientId || '',
          clientSecret: options.auth?.github?.clientSecret || '',
          instanceUrl: options.auth!.github!.instanceUrl!,
          redirectURL: '',
          moderators: options.auth?.github?.moderators || '',
        },
        gitlab: {
          applicationId: options.auth?.gitlab?.applicationId || '',
          applicationSecret: options.auth?.gitlab?.applicationSecret || '',
          instanceUrl: options.auth!.gitlab!.instanceUrl!,
          redirectURL: '',
          moderators: options.auth?.gitlab?.moderators || '',
        },
        google: {
          clientId: options.auth?.google?.clientId || '',
          clientSecret: options.auth?.google?.clientSecret || '',
          redirectURL: '',
          moderators: options.auth?.google?.moderators || '',
        },
        sso: {
          serverUrl: options.auth?.sso?.serverUrl || '',
          clientId: options.auth?.sso?.clientId || '',
          clientSecret: options.auth?.sso?.clientSecret || '',
          redirectURL: '',
        },
      },
      git: {
        commit: { messagePrefix: options.git?.commit?.messagePrefix ?? '' },
        githubToken: '',
        gitlabToken: '',
      },
      // @ts-expect-error Autogenerated type does not match with options
      repository: options.repository,
      // @ts-expect-error EditorOptions | undefined doesn't match the autogenerated shape
      editor: editorOptions,
      // @ts-expect-error Autogenerated type does not match with options
      markdown: nuxt.options.content?.build?.markdown || {},
      // @ts-expect-error Autogenerated type does not match with options (optional booleans vs required)
      media: {
        ...options.media,
        publicUrl: options.media?.publicUrl || '',
      },
    }

    // Vite config
    nuxt.options.vite = defu(nuxt.options.vite, {
      vue: {
        template: {
          compilerOptions: {
            isCustomElement: (tag: string) => tag === 'nuxt-studio',
          },
        },
      },
    })

    extendViteConfig((config) => {
      config.define ||= {}
      config.define['import.meta.preview'] = true

      config.optimizeDeps ||= {}
      config.optimizeDeps.include = [
        ...(config.optimizeDeps.include || []),
        'nuxt-studio > debug',
        'nuxt-studio > extend',
        // [DEV] Pre-bundled
        'nuxt-studio/app',
      ]

      // [PROD] Externalize the pre-bundled Studio app
      // Avoid vite to process bundle
      config.plugins ||= []
      config.plugins.push({
        name: 'nuxt-studio:externalize-app',
        enforce: 'pre',
        apply: 'build',
        resolveId(id) {
          if (id === 'nuxt-studio/app') {
            return { id: `/_studio-app/${version}/main.js`, external: true }
          }
        },
      })
    })

    // Serve the pre-built Studio app as public assets.
    const distAppDir = [
      resolver.resolve('../../dist/app'), // compiled version
      resolver.resolve('../../../dist/app'), // source version
    ].find(existsSync)
    if (distAppDir) {
      nuxt.hook('nitro:config', (nitroConfig) => {
        nitroConfig.publicAssets ||= []
        nitroConfig.publicAssets.push({
          dir: distAppDir,
          baseURL: `/_studio-app/${version}`,
          maxAge: 60 * 60 * 24 * 365,
        })
      })
    }

    addPlugin(process.env.STUDIO_DEV_SERVER
      ? runtime('./plugins/studio.client.dev')
      : runtime('./plugins/studio.client'))

    // Elkedai fork: the built-in login first, its middleware drops invalid sessions before Studio reads them.
    if (authOptions) {
      setupElkedaiAuth(options, authOptions, nuxt, runtime)
    }

    addServerHandler({ middleware: true, handler: runtime('./server/middleware/studio-env') })

    let publicAssetsStorage
    if (isExternalMediaEnabled) {
      await setExternalMediaStorage(nuxt, runtime)
    }
    else {
      publicAssetsStorage = setDefaultMediaStorage(nuxt, options)
    }

    if (options.dev) {
      setupDevMode(nuxt, runtime, publicAssetsStorage)
    }

    /* Server routes */
    // Elkedai fork: a site with its own login (`elkedai.customAuth`) gets no OAuth routes and no login route handler,
    // so a half-configured provider can never hand out sessions or leak its client secret in an error.
    if (!customAuth) {
      addServerHandler({
        route: '/__nuxt_studio/auth/github',
        handler: runtime('./server/routes/auth/github.get'),
      })
      addServerHandler({
        route: '/__nuxt_studio/auth/google',
        handler: runtime('./server/routes/auth/google.get'),
      })
      addServerHandler({
        route: '/__nuxt_studio/auth/gitlab',
        handler: runtime('./server/routes/auth/gitlab.get'),
      })
      addServerHandler({
        route: '/__nuxt_studio/auth/sso',
        handler: runtime('./server/routes/auth/sso.get'),
      })
    }
    addServerHandler({
      route: '/__nuxt_studio/auth/session',
      handler: runtime('./server/routes/auth/session.get'),
    })

    addServerHandler({
      method: 'delete',
      route: '/__nuxt_studio/auth/session',
      handler: runtime('./server/routes/auth/session.delete'),
    })

    if (!customAuth) {
      addServerHandler({
        route: options.route as string,
        handler: runtime('./server/routes/admin'),
      })
    }

    // Elkedai fork: server-side git (`elkedai.serverGit`), the token stays on the server.
    if (options.elkedai?.serverGit) {
      if (options.repository?.provider && options.repository.provider !== 'github') {
        throw new Error('[nuxt-studio] `elkedai.serverGit` only supports the GitHub provider.')
      }
      addServerHandler({
        method: 'get',
        route: '/__nuxt_studio/git/file',
        handler: runtime('./server/routes/git/file.get'),
      })
      // Studio → Activiteit (nav action `{ type: 'activity' }`).
      addServerHandler({
        method: 'get',
        route: '/__nuxt_studio/git/commits',
        handler: runtime('./server/routes/git/commits.get'),
      })
      addServerHandler({
        method: 'post',
        route: '/__nuxt_studio/git/commit',
        handler: runtime('./server/routes/git/commit.post'),
      })
    }

    addServerHandler({
      route: '/__nuxt_studio/meta',
      handler: runtime('./server/routes/meta'),
    })

    addServerHandler({
      route: '/__nuxt_studio/ipx/**',
      handler: runtime('./server/routes/ipx/[...path]'),
    })

    addServerHandler({
      route: '/sw.js',
      handler: runtime('./server/routes/sw'),
    })
  },
})
