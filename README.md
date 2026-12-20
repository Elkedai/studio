# Nuxt Studio

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![License][license-src]][license-href]

Visual edition in production for your [Nuxt Content](https://content.nuxt.com) website.

Originally offered as a standalone premium platform, Studio has evolved into a free, open-source, and self-hostable Nuxt module. Enable your entire team to edit website content right in production.

https://github.com/user-attachments/assets/39bf4250-e72b-45aa-bf6d-9441a38cb2d5

**Current Features**

- 💻 **Monaco Code Editor** - Code editor for enhanced Markdown with MDC syntax, YAML, and JSON
- ✨ **TipTap Visual Editor** - Markdown editor with MDC component support (default mode)
- 📝 **Form-based Editor** - Edit YAML/JSON files and frontmatter with auto-generated forms based on collection schemas
- 🎨 **Vue Component Props Editor** - Visual interface for editing Vue component props directly in the editor
- 🧠 **AI-powered content suggestions** - Plug and play DX with the Vercel AI Gateway, let AI help you shape your content. 
- 🔄 **Real-time Preview** - See your changes instantly on your production website
- 🔐 **Multi-provider Authentication** - Secure OAuth-based login with GitHub, GitLab, and Google
- 🔑 **Custom Authentication** - Utilities for implementing your own auth flow (password, SSO, LDAP)
- 📝 **File Management** - Create, edit, delete, and rename content files (`content/` directory)
- 🖼️ **Media Management** - Centralized media library with support for JPEG, PNG, GIF, WebP, AVIF, SVG, and more
- 🌳 **Git Integration** - Commit changes directly from your production website and just wait your CI/CD pipeline to deploy your changes
- 🚀 **Development Mode** - Directly edit your content files and media files in your local filesystem using the module interface
- 🌍 **25 Languages** - Full i18n support (AR, BG, BN, CS, DE, EN, ES, FA, FI, FR, ID, IT, JA, KO, NB-NO, NL, NN-NO, PL, PT-BR, RU, TH, UA, ZH, ZH-TW)

**Future Features:**

- 📂 **Collections view** - View and manage your content collections in a unified interface
- 🖼️ **Media optimization** - Optimize your media files in the editor
- 🤖 **AI Content Assistant** — Receive smart, AI-powered suggestions to enhance your content creation flow
- 💡 **Community-driven Features** — Have an idea? [Share your suggestions](https://github.com/nuxt-content/nuxt-studio/discussions) to shape the future of Nuxt Studio

### Resources

- [📖 Documentation](https://nuxt.studio/)
- [🎮 Live Demo](https://docus.dev/admin)

## Quick Setup

### 1. Install

Install the module in your Nuxt application:

```bash
npx nuxi module add nuxt-studio
```

### 2. Dev Mode

🚀 **That's all you need to enable Studio locally!**

Run your Nuxt app and you will see a floating button on bottom left for editing your content. Any file changes will be synchronized in real time with the file system.

> **Note**: The publish system is only available in production mode. Use your classical workflow (IDE, CLI, GitHub Desktop...) to publish your changes locally.

### 3. Configure Production

Add it to your `nuxt.config.ts` and configure your repository:

```ts
export default defineNuxtConfig({
  modules: [
    '@nuxt/content',
    'nuxt-studio'
  ],
  
  studio: {
    // Studio admin route (default: '/_studio')
    route: '/_studio',
    
    // Git repository configuration (owner and repo are required)
    repository: {
      provider: 'github', // 'github' or 'gitlab'
      owner: 'your-username', // your GitHub/GitLab username or organization
      repo: 'your-repo', // your repository name
      branch: 'main', // the branch to commit to (default: main)
    }
  }
})
```

### 4. Production Mode

To enable publishing directly from your production website, you need to configure:

#### Git Provider

Configure where your content is stored (GitHub or GitLab repository). See the [repository configuration](#configuration-options) above.

> [📖 Git Providers Documentation](https://nuxt.studio/git-providers)

#### Auth Provider

Configure how users authenticate to access Studio. Choose from GitHub, GitLab, Google OAuth, or custom authentication.

```bash
# Example with GitHub OAuth
STUDIO_GITHUB_CLIENT_ID=<your_client_id>
STUDIO_GITHUB_CLIENT_SECRET=<your_client_secret>
```

> [📖 Auth Providers Documentation](https://nuxt.studio/auth-providers)

#### Deployment

Nuxt Studio requires server-side routes for authentication. Your site must be **deployed on a platform that supports SSR** using `nuxt build`.

#### Open Studio

Once deployed, navigate to your configured route (default: `/_studio`) and authenticate to start editing.

## Configuration Options

```ts
export default defineNuxtConfig({
  studio: {
    // Studio admin login route
    route: '/_studio', // default

    // Git repository configuration
    repository: {
      provider: 'github', // 'github' or 'gitlab' (default: 'github')
      owner: 'your-username', // your GitHub/GitLab owner (required)
      repo: 'your-repo', // your repository name (required)
      branch: 'main', // branch to commit to (default: 'main')
      rootDir: '', // subdirectory for monorepos (default: '')
      private: true, // request access to private repos (default: true)
    },
  }
})
```

## Login en gebruikers (Elkedai fork: `elkedai.auth`)

Built-in Studio login for sites without OAuth: e-mail + password, then a 6-digit code by e-mail, users (admins
invite editors), Mijn account (name, password, log out elsewhere), password reset, rate limits and a production
start check. Turn it on with:

```ts
studio: {
  route: '/cms',
  repository: { provider: 'github', owner: '…', repo: '…', branch: 'main' },
  elkedai: {
    serverGit: true, // recommended: the git token stays on the server
    auth: {
      // pages: false,     // bring your own pages on the same paths
      // siteName: 'Doom', // name in mails and on the login pages (or use the hook below)
      // turnstile: false, // no Cloudflare Turnstile on "wachtwoord vergeten" (rate limits only)
    },
    nav: [{ label: 'Beheer', items: [{ label: 'Gebruikers', action: { type: 'users' }, roles: ['admin', 'superadmin'] }, { label: 'Mijn account', action: { type: 'account' } }] }],
  },
}
```

Requirements: the project uses Nuxt pages (an `app/pages/` folder or `pages: true`, and `<NuxtPage />` in `app.vue`);
without them the build stops with a clear error. The login pages use `elkedai.brandColor` for the button and links;
a colour below 4.5:1 on white (WCAG AA) falls back to `#111827`.

`auth` implies `customAuth`. Pages: `<route>/inloggen`, `<route>/wachtwoord-vergeten`, `<route>/wachtwoord-instellen`;
`<route>` itself redirects to the login page or back to the site. API: `/api/auth/{login,code,forgot,password,site}`,
`/api/studio/users*`, `/api/studio/account*` (no-store; login pages also `noindex` and `Referrer-Policy: no-referrer`).

| Env | |
|---|---|
| `NUXT_STUDIO_AUTH_SESSION_SECRET` | ≥ 32 random characters (`openssl rand -hex 32`); production refuses to start without it |
| `NUXT_SITE_URL` | public https address, used in mail links; production refuses to start without it |
| `NUXT_STUDIO_GIT_GITHUB_TOKEN` | the token Studio commits with |
| `NUXT_SMTP_HOST`, `_PORT`, `_SECURE`, `_USER`, `_PASS`, `_FROM` | mail; in dev defaults to Mailpit (`localhost:1025`) |
| `NUXT_STUDIO_SUPERADMINS` | comma-separated e-mails that are always admin and hidden from the user list |
| `NUXT_TURNSTILE_SECRET_KEY`, `NUXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile on "wachtwoord vergeten" (dev: Cloudflare test keys) |

Users live in `.data/auth` (relative to the server's working directory, folder mode 0700; keep it out of git and on a
shared folder in production). The module mounts Nitro storage `auth` there and replaces any `auth` mount of the site.

First user: `npx studio-user-invite --email jan@klant.nl --name "Jan" --role admin [--site "Naam"] [--route /cms]`
(in ddev: `ddev exec npx studio-user-invite …`; mail lands in Mailpit locally).

Site name from your own content: a Nitro plugin with the `studio:auth:site-name` hook:

```ts
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('studio:auth:site-name', async (ctx) => {
    ctx.name = (await queryCollection(ctx.event, 'settings').first())?.siteName
  })
})
```

Also on with any `elkedai.auth`: SVG files get a sandbox CSP (an uploaded SVG cannot run scripts on the site).

## Contentlaag (Elkedai fork: `elkedai.content`)

Een site beschrijft zijn content één keer, in `content.layout.ts`. De mappenstructuur ligt vast:

| Map | Inhoud |
|---|---|
| `collections/<naam>/<taal>/` | pagina's van een collectie (`pages` vanaf `/`, de andere onder `/<naam>`) |
| `trees/collections/<taal>/<naam>.yaml` | volgorde van een collectie (`tree: [slug \| { slug: [...] }]`) |
| `navigation/<handle>.yaml` + `trees/navigation/<handle>.yaml` | menu's (Statamic-navigatiebomen) |
| `redirects.yml` | 301's van verplaatste pagina's |

```ts
// content.layout.ts
import { defineSiteContent } from 'nuxt-studio/layout'

export default defineSiteContent({
  locale: 'nl',
  collections: [{ name: 'pages', label: "Pagina's" }, { name: 'diensten', label: 'Diensten' }],
  flat: [{ collection: 'posts', dir: 'blog', url: '/blog' }], // één bestand per item: <url>/<bestandsnaam>
  menus: [{ handle: 'main', label: 'Hoofdmenu' }],
})
```

```ts
// content.config.ts: eigen defineCollection en z meegeven (geen tweede @nuxt/content-instantie)
import { defineCollection, defineContentConfig, z } from '@nuxt/content'
import { contentHelpers } from 'nuxt-studio/content'
import layout from './content.layout'

const { pageCollections, structureCollections } = contentHelpers({ defineCollection, z })
export default defineContentConfig({
  collections: {
    ...pageCollections(layout, z.object({ intro: z.string().optional() })), // + pageId
    ...structureCollections(layout), // trees, navigations, navigationTrees, redirects
    posts: defineCollection({ type: 'page', source: 'blog/*.md', schema: z.object({ /* ... */ }) }),
  },
})
```

```ts
// nuxt.config.ts
import layout from './content.layout'
import { contentNavItems } from 'nuxt-studio/layout'

studio: {
  elkedai: {
    content: layout, // leidt pageTree, pageIds en mappenlabels af; eigen keys winnen, labels worden samengevoegd
    pageTree: { lockedPages: ['index'] },
    nav: [{ label: 'Content', items: [...contentNavItems(layout), { label: 'Media', action: { type: 'media' } }] }],
  },
}
```

Daarmee krijgt de site:

- `await useContentPage()`: de pagina op de huidige URL, anders de 301 uit `redirects.yml`, anders een 404. Voor een catch-all-pagina.
- `await useInternalLinks()`: `resolve('/_p/<pageId>#x')` → het huidige pad van die pagina.
- `await useSiteMenu('main')`: menu-items met de actuele titel en het pad van de pagina.
- De route `/_p/<pageId>`: een 302 naar het huidige pad, met de query; een 404 als het id onbekend is.
- Server: `studioQueryContentPages(event, ['path', 'seo'])` geeft alle pagina's en platte items (bijv. voor een sitemap).
- Checks voor een content-test (`nuxt-studio/content`): `findMissingPageIds`, `findDuplicatePageIds`, `findDanglingPageRefs` en `checkTrees`.

## Contributing

You can start contributing by cloning the repository and using the playground in dev mode (set `dev` option to `true`).

> If you want to contribute with production mode you must create a local GitHub OAuth App (pointing to `http://localhost:3000` as callback URL).

### Development Setup

```bash
# Install dependencies
pnpm install

# Generate type stubs
pnpm dev:prepare

# Build the app and service worker
pnpm prepack

# Terminal 1: Start the playground
pnpm dev

# Terminal 2: Start the app dev server
pnpm dev:app

# Login at http://localhost:3000/admin
```

### Project Structure

```text
studio/
├── src/
│   ├── app/           # Studio editor Vue app
│   └── module/        # Nuxt module
├── playground/        # Development playground
│   ├── docus/         # Docus example
│   └── minimal/       # Minimal example
```

### Testing

You can run a global command to test all needed check at once.

```bash
# Global verify running all needed commands
pnpm verify
```

Or run them one by one.

```bash
# Run tests
pnpm test

# Run type checking
pnpm typecheck

# Run linter
pnpm lint
```

## Roadmap

### ✅ Phase 1 (Completed)

- [x] Monaco code editor
- [x] TipTap visual editor with MDC support (default mode)
- [x] Editor mode switching (code ↔ visual/form)
- [x] Form-based editor for YAML/JSON and frontmatter (schema-based)
- [x] File operations (create, edit, delete, rename)
- [x] Media management with visual picker
- [x] Enhanced component slot editing
- [x] GitHub authentication
- [x] GitLab provider support
- [x] Google OAuth authentication
- [x] Development mode
- [x] Git integration
- [x] Real-time preview
- [x] Internationalization (25 languages)
- [x] Custom authentication utilities
- [x] Vue Component props editor (visual interface)
- [x] Span-style text formatting with toolbar button
- [x] Binding extension for component prop editing

### 🔮 Future

- [ ] Advanced conflict resolution
- [ ] Pull request generation (from a branch to the main one)
- [x] AI-powered content suggestions
- [ ] Media optimization

## Links

- 📖 [Documentation](https://content.nuxt.com/studio)
- 🐛 [Report a Bug](https://github.com/nuxt-content/nuxt-studio/issues/new)
- 💡 [Feature Request](https://github.com/nuxt-content/nuxt-studio/issues/new)
- 🗨️ [Discussions](https://github.com/nuxt-content/nuxt-studio/discussions)
- 🆇 [Twitter](https://x.com/nuxtstudio)
- 🦋 [Bluesky](https://bsky.app/profile/nuxt.com)

## License

Published under the [MIT](LICENSE) license.

[npm-version-src]: https://img.shields.io/npm/v/nuxt-studio?style=flat&colorA=020420&colorB=00DC82
[npm-version-href]: https://npmjs.com/package/nuxt-studio

[npm-downloads-src]: https://img.shields.io/npm/dm/nuxt-studio.svg?style=flat&colorA=020420&colorB=00DC82
[npm-downloads-href]: https://npm.chart.dev/nuxt-studio

[license-src]: https://img.shields.io/npm/l/nuxt-studio.svg?style=flat&colorA=020420&colorB=00DC82
[license-href]: https://npmjs.com/package/nuxt-studio
