import { describe, it, expect } from 'vitest'
import { applyCollectionSchema, areDocumentsEqual, contentFromDocument, documentFromJSONContent, documentFromYAMLContent, ensureComarkBody, isDocumentMatchingContent, keptHiddenKeys, sanitizeDocumentTree } from '../../src/runtime/utils/document'
import { ContentFileExtension } from '../../src/types/content'
import type { DatabaseItem } from 'nuxt-studio/app'
import type { CollectionInfo } from '@nuxt/content'
import { getOrderedSchemaKeys } from '../../src/runtime/utils/collection'

describe('areDocumentsEqual', () => {
  it('should return true for two identical markdown documents with diffrent hash', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.md',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extension: ContentFileExtension.Markdown,
      stem: 'index',
      seo: {},
      body: { nodes: [['p', {}, 'Hello World']], frontmatter: {}, meta: {} },
      meta: {
        __hash__: 'hash123',
      },
    }

    const document2: DatabaseItem = {
      id: 'content:index.md',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extension: ContentFileExtension.Markdown,
      stem: 'index',
      seo: {},
      body: { nodes: [['p', {}, 'Hello World']], frontmatter: {}, meta: {} },
      meta: {
        __hash__: 'hash456',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(true)
  })

  it('should return false for two different markdown documents', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.md',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extension: ContentFileExtension.Markdown,
      stem: 'index',
      seo: {},
      body: { nodes: [['p', {}, 'Hello World']], frontmatter: {}, meta: {} },
      meta: {
        title: 'Test Document',
      },
    }

    const document2: DatabaseItem = {
      id: 'content:index.md',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extension: ContentFileExtension.Markdown,
      stem: 'index',
      seo: {},
      body: { nodes: [['p', {}, 'Different content']], frontmatter: {}, meta: {} },
      meta: {
        title: 'Test Document',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(false)
  })

  it('should return true for two identical yaml document with different order of keys', async () => {
    const document1: DatabaseItem = {
      extension: ContentFileExtension.YAML,
      description: 'A test document',
      title: 'Test Document',
      path: '/index',
      stem: 'index.yml',
      id: 'content:index.yml',
      tags: ['tag1', 'tag2'],
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    const document2: DatabaseItem = {
      id: 'content:index.yml',
      stem: 'index.yml',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extension: ContentFileExtension.YAML,
      tags: ['tag1', 'tag2'],
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(true)
  })

  it('should return true if one document has extra key with null/undefined value', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }
    const document2: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      extra: null,
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }
    expect(await areDocumentsEqual(document1, document2)).toBe(true)
  })

  it('should ignore null/undefined values', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: null as never,
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Same content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    const document2: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: undefined as never,
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Same content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(true)
  })

  it('should return false if one of documents missing a key', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }
    const document2 = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      extension: 'yml',
      stem: 'index.yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    } as never as DatabaseItem

    expect(await areDocumentsEqual(document1, document2)).toBe(false)
  })

  it('should return false if array values are different', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      description: 'A test document',
      tags: ['tag1', 'tag2'],
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    const document2: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      tags: ['tag1', 'tag3'],
      title: 'Test Document',
      description: 'A test document',
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(false)
  })

  it('should return true if date values are same but different format', async () => {
    const document1: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      date: '2025-11-04',
      description: 'A test document',
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }
    const document2: DatabaseItem = {
      id: 'content:index.yml',
      path: '/index',
      title: 'Test Document',
      date: '2025-11-04T00:00:00.000Z',
      description: 'A test document',
      stem: 'index.yml',
      extension: 'yml',
      seo: {},
      body: {
        type: 'minimark',
        value: ['Different content'],
      },
      meta: {
        title: 'Test Document',
      },
    }

    expect(await areDocumentsEqual(document1, document2)).toBe(true)
  })
})

describe('isDocumentMatchingContent', () => {
  it('should be true', async () => {
    const markdownContent = `Hello`

    const document = {
      id: 'docs/1.getting-started/test.md',
      title: '',
      body: { nodes: [['p', {}, 'Hello']], frontmatter: {}, meta: {} },
      description: 'Hello',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/getting-started/test',
      stem: '1.getting-started/test',
      __hash__: 'FORE7RbeCNfOhf3pzpQ6iehsHwCfTab-N64UgQZUOIg',
      fsPath: '1.getting-started/test.md',
    }
    const _isDocumentMatchingContent = await isDocumentMatchingContent(markdownContent, document)

    expect(_isDocumentMatchingContent).toBe(true)
  })

  it('should be true for fallback title and description', async () => {
    const markdownContent = `
# Hello

Description`

    const document = {
      id: 'docs/1.getting-started/test.md',
      title: 'Hello',
      body: { nodes: [['h1', { id: 'hello' }, 'Hello'], ['p', {}, 'Description']], frontmatter: {}, meta: {} },
      description: 'Description',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/getting-started/test',
      seo: {
        title: 'Hello',
        description: 'Description',
      },
      stem: '1.getting-started/test',
      __hash__: 'gaOnNORwr1k3a615yjZjMBMBc_KE4FlOETknzMqD884',
      fsPath: '1.getting-started/test.md',
    }

    const _isDocumentMatchingContent = await isDocumentMatchingContent(markdownContent, document)
    expect(_isDocumentMatchingContent).toBe(true)
  })

  it('should be true for Seo', async () => {
    const markdownContent = `---
seo:
  title: 'Seo Hello'
  description: 'Seo Description'
---
# Hello

Description`

    const document = {
      id: 'docs/1.getting-started/test.md',
      title: 'Hello',
      body: { nodes: [['h1', { id: 'hello' }, 'Hello'], ['p', {}, 'Description']], frontmatter: {}, meta: {} },
      description: 'Description',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/getting-started/test',
      seo: {
        title: 'Seo Hello',
        description: 'Seo Description',
      },
      stem: '1.getting-started/test',
      __hash__: 'gaOnNORwr1k3a615yjZjMBMBc_KE4FlOETknzMqD884',
      fsPath: '1.getting-started/test.md',
    }

    const _isDocumentMatchingContent = await isDocumentMatchingContent(markdownContent, document)
    expect(_isDocumentMatchingContent).toBe(true)
  })

  it('should be true when stored body and source markdown only differ in attribute order', async () => {
    const markdownContent = `::card{orientation="horizontal" .text-primary}\nHello\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [['card', { class: 'text-primary', orientation: 'horizontal' }, ['p', {}, 'Hello']]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(true)
  })

  it('should be true when the source markdown marks the default slot explicitly', async () => {
    const markdownContent = `::card{orientation="horizontal"}\n#default\n  :::icon{name="rocket"}\n  :::\n\n#body\nSome text.\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [[
          'card',
          { orientation: 'horizontal' },
          ['icon', { name: 'rocket' }],
          ['template', { name: 'body' }, 'Some text.'],
        ]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(true)
  })

  it('should be true when a nested block marks the default slot explicitly', async () => {
    const markdownContent = `::card\n  :::note\n  #default\n  Para one.\n\n  Para two.\n\n  #body\n  Body text.\n  :::\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [[
          'card',
          {},
          ['note', {}, ['p', {}, 'Para one.'], ['p', {}, 'Para two.'], ['template', { name: 'body' }, 'Body text.']],
        ]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(true)
  })

  it('should still be false when a default slot marker follows a named slot', async () => {
    // Without the marker the trailing content parses into the preceding `#body` slot.
    const markdownContent = `::card\n#body\nBody text.\n\n#default\nDefault text.\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [[
          'card',
          {},
          ['template', { name: 'body' }, ['p', {}, 'Body text.']],
          ['p', {}, 'Default text.'],
        ]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(false)
  })

  it('should still be false when the default slot marker carries attributes', async () => {
    const markdownContent = `::card\n#default{.text-primary}\nHello\n\n#body\nBody text.\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [['card', {}, ['p', {}, 'Hello'], ['template', { name: 'body' }, 'Body text.']]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(false)
  })

  it('should still be false when content actually differs', async () => {
    const markdownContent = `::card{orientation="horizontal"}\nHello\n::\n`

    const document = {
      id: 'docs/test.md',
      title: '',
      body: {
        nodes: [['card', { orientation: 'vertical' }, ['p', {}, 'Hello']]],
        frontmatter: {},
        meta: {},
      },
      description: '',
      extension: 'md',
      layout: null,
      links: null,
      meta: {},
      navigation: true,
      path: '/test',
      stem: 'test',
      fsPath: 'test.md',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(false)
  })

  it('should be true for JSON data collection with non-alphabetical key order', async () => {
    const jsonContent = JSON.stringify({
      seo_title: 'My Page Title',
      seo_description: 'My page description.',
      seo_schema: '{}',
      description: 'Hello world',
    }, null, 2)

    const document = {
      id: 'landing_page/landing_page.json',
      extension: ContentFileExtension.JSON,
      stem: 'landing_page',
      meta: {},
      description: 'Hello world',
      seo_description: 'My page description.',
      seo_schema: '{}',
      seo_title: 'My Page Title',
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(jsonContent, document)
    expect(result).toBe(true)
  })

  it('should be true when frontmatter fields are stored in meta by @nuxt/content instead of top-level', async () => {
    const markdownContent = `---
title: Test Page
navigation: hidden
sitemap:
  loc: /test
  images: []
  videos: []
---

Hello world
`

    const document = {
      id: 'content:pages/test.md',
      extension: ContentFileExtension.Markdown,
      stem: 'pages/test',
      title: 'Test Page',
      meta: {
        navigation: 'hidden',
        sitemap: { loc: '/test', images: [], videos: [] },
      },
      body: { nodes: [['p', {}, 'Hello world']], frontmatter: {}, meta: {} },
    } as unknown as DatabaseItem

    const result = await isDocumentMatchingContent(markdownContent, document)
    expect(result).toBe(true)
  })
})

describe('sanitizeDocumentTree', () => {
  it('removes fields marked hidden in collection schema', () => {
    const collection = {
      name: 'authors',
      schema: {
        definitions: {
          authors: {
            properties: {
              secret: {
                $content: {
                  editor: { hidden: true },
                },
              },
              public: {
                $content: {
                  editor: { hidden: false },
                },
              },
              misc: {},
            },
          },
        },
      },
    } as unknown as CollectionInfo

    const document = {
      id: 'content:authors/atinux.yml',
      extension: 'yml',
      stem: 'authors/atinux',
      meta: {},
      secret: 'should be removed',
      public: 'should stay',
      misc: 'also stays',
    } as unknown as DatabaseItem

    const result = sanitizeDocumentTree({ ...document }, collection)

    expect('secret' in result).toBe(false)
    expect(result.public).toBe('should stay')
    expect(result.misc).toBe('also stays')
  })

  describe('elkedai pageIds: hidden pageId survives', () => {
    // Site schema: pageId is editor-hidden (no form field) but must stay in the file
    const collection = {
      name: 'pages',
      type: 'page',
      schema: {
        definitions: {
          pages: {
            properties: {
              pageId: { type: 'string', $content: { editor: { hidden: true } } },
              secret: { type: 'string', $content: { editor: { hidden: true } } },
              title: { type: 'string' },
            },
          },
        },
      },
    } as unknown as CollectionInfo
    const storedDocument = () => ({
      id: 'pages:pages/index.md',
      extension: ContentFileExtension.Markdown,
      stem: 'pages/index',
      meta: {},
      title: 'Home',
      pageId: 'p_abcdefghij',
      secret: 'generated',
      body: { type: 'minimark', value: [['p', {}, 'Hello']] },
    } as unknown as DatabaseItem)

    it('keeps pageId (and still strips other hidden keys) when pageIds is on', () => {
      const result = sanitizeDocumentTree(storedDocument(), collection, { keepKeys: ['pageId'] })
      expect(result.pageId).toBe('p_abcdefghij')
      expect('secret' in result).toBe(false)
    })

    it('writes pageId back to the frontmatter on a round-trip', async () => {
      const document = ensureComarkBody(sanitizeDocumentTree(storedDocument(), collection, { keepKeys: keptHiddenKeys({ pageIds: true }) }))
      expect(await contentFromDocument(document)).toMatch(/^---\n(?:.*\n)*pageId: p_abcdefghij\n/)
    })

    it('keeps only pageId, and only when pageIds is on', () => {
      expect(keptHiddenKeys({ pageIds: true })).toEqual(['pageId'])
    })

    it('keeps the configured keepHiddenKeys too (e.g. importedFrom)', () => {
      expect(keptHiddenKeys({ pageIds: true, keepHiddenKeys: ['importedFrom', 'pageId'] })).toEqual(['pageId', 'importedFrom'])
      expect(keptHiddenKeys({ keepHiddenKeys: ['importedFrom'] })).toEqual(['importedFrom'])
    })

    it('strips pageId like any hidden key when pageIds is off', () => {
      expect(keptHiddenKeys({})).toEqual([])
      expect(keptHiddenKeys(undefined)).toEqual([])
      const result = sanitizeDocumentTree(storedDocument(), collection, { keepKeys: keptHiddenKeys({}) })
      expect('pageId' in result).toBe(false)
    })
  })

  describe('code fences', () => {
    const collection = { name: 'docs', schema: { definitions: { docs: { properties: {} } } } } as unknown as CollectionInfo
    // Shapes @nuxt/content stores: @nuxtjs/mdc parse + minimark compress
    const storedDocument = () => ({
      id: 'content:index.md',
      extension: ContentFileExtension.Markdown,
      stem: 'index',
      meta: {},
      body: {
        type: 'minimark',
        value: [
          ['pre', { className: 'language-text shiki shiki-themes github-light', code: 'assets/\n', language: 'text', style: '' }, ['code', { __ignoreMap: '' }, ['span', { class: 'line' }, 'assets/']]],
          ['pre', { className: 'language-text shiki shiki-themes github-light', code: 'plain\n', language: 'text', meta: '', style: '' }, ['code', { __ignoreMap: '' }, ['span', { class: 'line' }, 'plain']]],
          ['pre', { className: 'language-ts shiki shiki-themes github-light', code: 'const a = 1\n', filename: 'a.ts', language: 'ts', meta: '', style: '' }, ['code', { __ignoreMap: '' }, ['span', { class: 'line' }, 'const a = 1']]],
        ],
      },
    } as unknown as DatabaseItem)
    const markdownContent = '```\nassets/\n```\n\n```text\nplain\n```\n\n```ts [a.ts]\nconst a = 1\n```\n'

    it('keeps a bare fence bare and an explicit ```text fence explicit', async () => {
      const document = ensureComarkBody(sanitizeDocumentTree(storedDocument(), collection))
      expect(await contentFromDocument(document)).toBe(markdownContent)
    })

    it('does not report a conflict between the raw file and the stored document', async () => {
      const document = ensureComarkBody(sanitizeDocumentTree(storedDocument(), collection))
      expect(await isDocumentMatchingContent(markdownContent, document)).toBe(true)
    })

    it('reports a conflict when the remote switches a bare fence to ```text', async () => {
      const document = ensureComarkBody(sanitizeDocumentTree(storedDocument(), collection))
      expect(await isDocumentMatchingContent(markdownContent.replace('```\nassets/', '```text\nassets/'), document)).toBe(false)
    })
  })
})

describe('applyCollectionSchema', () => {
  const pageCollection = {
    type: 'page',
    name: 'docs',
    schema: {
      definitions: {
        docs: {
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            seo: { type: 'object' },
          },
        },
      },
    },
  } as unknown as CollectionInfo

  it('does not mutate a shared seo object on the input document', () => {
    const collection = pageCollection

    // Simulate the aliasing TipTap creates
    const sharedSeo = { description: 'Welcome to Docus theme documentation.' }
    const document = {
      title: 'Introduction',
      description: 'Welcome to Docus theme documentation.',
      seo: sharedSeo,
      body: { frontmatter: { seo: sharedSeo }, nodes: [], meta: {} },
      meta: {},
    } as unknown as DatabaseItem

    applyCollectionSchema('content:introduction.md', collection, document)

    // The input's seo object MUST be unchanged
    expect(sharedSeo).toEqual({ description: 'Welcome to Docus theme documentation.' })
    expect('title' in sharedSeo).toBe(false)
    expect((document.body as { frontmatter: { seo: object } }).frontmatter.seo).toEqual(sharedSeo)
  })
})

describe('documentFromYAMLContent / documentFromJSONContent', () => {
  it('spreads object data onto the document', async () => {
    const expected = { id: 'data/authors/jane.yml', extension: 'yml', stem: 'authors/jane', meta: {}, name: 'Jane', body: 'bio' }
    expect(await documentFromYAMLContent('data/authors/jane.yml', 'name: Jane\nbody: bio\n')).toEqual(expected)
    expect(await documentFromJSONContent('data/authors/jane.json', '{"name":"Jane","body":"bio"}')).toEqual({ ...expected, id: 'data/authors/jane.json', extension: 'json' })
  })

  it('moves top-level arrays into body', async () => {
    expect((await documentFromYAMLContent('data/list.yaml', '- a\n- b\n')).body).toEqual(['a', 'b'])
    expect((await documentFromJSONContent('data/list.json', '["a","b"]')).body).toEqual(['a', 'b'])
  })

  it('handles an empty YAML file', async () => {
    expect(await documentFromYAMLContent('data/empty.yml', '')).toEqual({ id: 'data/empty.yml', extension: 'yml', stem: 'empty', meta: {} })
  })
})

describe('contentFromDocument data files keep empty lists', () => {
  it('YAML: an empty list stays a list instead of collapsing to {}', async () => {
    const doc = await documentFromYAMLContent('users/users.yml', 'users: []\n')
    expect(await contentFromDocument(doc!)).toBe('users: []\n')
  })

  it('JSON: an empty list stays a list', async () => {
    const doc = await documentFromJSONContent('users/users.json', '{ "users": [] }')
    expect(JSON.parse((await contentFromDocument(doc!))!)).toEqual({ users: [] })
  })
})

describe('elkedai pageIds: frontmatter key order Studio writes', () => {
  // Site schemas (content.config.ts) as @nuxt/content extends them for `type: 'page'` collections.
  const pageProps = {
    id: { type: 'string' },
    title: { type: 'string' },
    body: { type: 'object' },
    description: { type: 'string' },
    extension: { type: 'string' },
    meta: { type: 'object' },
    navigation: { type: 'boolean', default: true },
    path: { type: 'string' },
    seo: { type: 'object', default: {} },
    stem: { type: 'string' },
    pageId: { type: 'string', $content: { editor: { hidden: true } } },
  }
  const postProps = {
    ...pageProps,
    date: { type: 'string', format: 'date' },
    image: { type: 'string' },
    imageFocus: { type: 'string' },
    imageAlt: { type: 'string' },
  }
  const collectionOf = (name: string, properties: Record<string, unknown>) => ({
    name,
    type: 'page',
    schema: { definitions: { [name]: { properties } } },
  }) as unknown as CollectionInfo

  // A row as SQLite returns it: columns in table order (id, title, then sorted), absent values null.
  function row(collection: CollectionInfo, values: Record<string, unknown>): DatabaseItem {
    const out: Record<string, unknown> = {}
    for (const key of getOrderedSchemaKeys(collection.schema)) out[key] = key in values ? values[key] : null
    return out as unknown as DatabaseItem
  }

  // db.get → editor → host.dev upsert: applyCollectionSchema + sanitizeDocumentTree + contentFromDocument.
  async function roundTrip(collection: CollectionInfo, document: DatabaseItem) {
    const keepKeys = keptHiddenKeys({ pageIds: true })
    const loaded = ensureComarkBody(sanitizeDocumentTree({ ...document }, collection, { keepKeys }))
    const stored = sanitizeDocumentTree(applyCollectionSchema(document.id, collection, loaded), collection, { keepKeys })
    const content = (await contentFromDocument(stored))!
    const fm = content.match(/^---\n([\s\S]*?)\n---/)![1]!
    return fm.split('\n').filter(l => /^[a-z]/i.test(l)).map(l => l.split(':')[0])
  }

  const common = { extension: 'md', meta: {}, navigation: true, body: { type: 'minimark', value: [['p', {}, 'Hi']] } }

  it('pages: pageId first, then title, description and the rest alphabetically', async () => {
    const pages = collectionOf('pages', pageProps)
    const document = row(pages, {
      ...common, id: 'pages/index.md', stem: 'index', path: '/',
      title: 'Home', description: 'D', pageId: 'p_abcdefghij', seo: { noindex: true },
    })
    expect(await roundTrip(pages, document)).toEqual(['pageId', 'title', 'description', 'seo'])
  })

  it('posts: pageId first, then title and the rest alphabetically', async () => {
    const posts = collectionOf('posts', postProps)
    const document = row(posts, {
      ...common, id: 'posts/blog/x.md', stem: 'blog/x', path: '/blog/x',
      title: 'X', description: 'D', date: '2026-11-28', image: '/i.jpg', imageAlt: 'A', imageFocus: '50% 50%', pageId: 'p_abcdefghij',
    })
    expect(await roundTrip(posts, document)).toEqual(['pageId', 'title', 'date', 'description', 'image', 'imageAlt', 'imageFocus'])
  })
})

describe('pageIdFirst (Elkedai fork)', () => {
  it('moves pageId to the first frontmatter key and keeps the rest in order', async () => {
    const { pageIdFirst } = await import('../../src/runtime/utils/document/generate')
    const tree = { frontmatter: { title: 'T', description: 'D', pageId: 'p_abcdefghij' } }
    expect(Object.keys(pageIdFirst(tree).frontmatter)).toEqual(['pageId', 'title', 'description'])
    expect(tree.frontmatter).toEqual({ title: 'T', description: 'D', pageId: 'p_abcdefghij' })
    const none = { frontmatter: { title: 'T' } }
    expect(pageIdFirst(none)).toBe(none)
  })
})
