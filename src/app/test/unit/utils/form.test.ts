import type { FormItem, FormTree } from '../../../src/types/form'
import type { Draft07 } from '@nuxt/content'
import { expect, test, it, describe } from 'vitest'
import { buildFormTreeFromSchema, applyValueById, applyValuesToFormTree, getUpdatedTreeItem, arrayItemNoun, focusImageItem, pickFormItems, withFallbackPlaceholders } from '../../../src/utils/form'
import { farnabazFormTree, larbishFormTree } from '../../mocks/form'
import { postsSchema } from '../../mocks/schema'

describe('buildFormTreeFromSchema', () => {
  test('array items carry maxItems', () => {
    const build = (extra: Record<string, unknown>) => buildFormTreeFromSchema('posts', {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: { buttons: { type: 'array', items: { type: 'string' }, ...extra } },
        },
      },
    } as unknown as Draft07)
    expect(build({ maxItems: 2 }).posts.children!.buttons.maxItems).toBe(2)
    expect(build({}).posts.children!.buttons.maxItems).toBeUndefined()
  })

  test('editor fallback is carried as the key to fall back to', () => {
    const tree = buildFormTreeFromSchema('posts', {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            heading: { type: 'string', $content: { editor: { fallback: 'title' } } },
            title: { type: 'string' },
          },
        },
      },
    } as unknown as Draft07)
    expect(tree.posts.children!.heading.fallback).toBe('title')
    expect(tree.posts.children!.title.fallback).toBeUndefined()
  })

  test('handle array of objects with items', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            array: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  slug: {
                    type: 'string',
                  },
                  username: {
                    type: 'string',
                  },
                  name: {
                    type: 'string',
                  },
                  to: {
                    type: 'string',
                  },
                  avatar: {
                    type: 'object',
                    properties: {
                      src: {
                        type: 'string',
                        $content: {
                          editor: {
                            input: 'media',
                          },
                        },
                      },
                      alt: {
                        type: 'string',
                      },
                    },
                  },
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          array: {
            id: '#posts/array',
            type: 'array',
            title: 'Array',
            arrayItemForm: {
              id: '#array/items',
              type: 'object',
              title: 'Items',
              children: {
                slug: {
                  id: '#array/items/slug',
                  type: 'string',
                  title: 'Slug',
                },
                username: {
                  id: '#array/items/username',
                  type: 'string',
                  title: 'Username',
                },
                name: {
                  id: '#array/items/name',
                  type: 'string',
                  title: 'Name',
                },
                to: {
                  id: '#array/items/to',
                  type: 'string',
                  title: 'To',
                },
                avatar: {
                  id: '#array/items/avatar',
                  type: 'object',
                  title: 'Avatar',
                  children: {
                    src: {
                      id: '#array/items/avatar/src',
                      type: 'media',
                      title: 'Src',
                    },
                    alt: {
                      id: '#array/items/avatar/alt',
                      type: 'string',
                      title: 'Alt',
                    },
                  },
                },
              },
            },
          },
        },
      },
    })
  })

  test('handle array of objects with items bis', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/pricing',
      definitions: {
        pricing: {
          type: 'object',
          additionalProperties: false,
          required: [],
          properties: {
            plans: {
              type: 'object',
              properties: {
                solo: {
                  type: 'object',
                  properties: {
                    features: {
                      type: 'array',
                      items: {
                        type: 'string',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }

    expect(buildFormTreeFromSchema('pricing', schema)).toStrictEqual({ pricing: {
      id: '#pricing',
      title: 'Pricing',
      type: 'object',
      children: {
        plans: {
          id: '#pricing/plans',
          title: 'Plans',
          type: 'object',
          children: {
            solo: {
              id: '#pricing/plans/solo',
              title: 'Solo',
              type: 'object',
              children: {
                features: {
                  id: '#pricing/plans/solo/features',
                  title: 'Features',
                  type: 'array',
                  arrayItemForm: {
                    id: '#features/items',
                    title: 'Items',
                    type: 'string',
                  },
                },
              },
            },
          },
        },
      },
    },
    })
  })

  test('handle type creation for editor types (media, icon...) ', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            media: {
              type: 'string',
              $content: {
                editor: {
                  input: 'media',
                },
              },
            },
            icon: {
              type: 'string',
              $content: {
                editor: {
                  input: 'icon',
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          media: {
            id: '#posts/media',
            type: 'media',
            title: 'Media',
          },
          icon: {
            id: '#posts/icon',
            type: 'icon',
            title: 'Icon',
          },
        },
      },
    })
  })

  test('handle iconLibraries from editor options for icon input', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/authors',
      definitions: {
        authors: {
          type: 'object',
          properties: {
            icon: {
              type: 'string',
              $content: {
                editor: {
                  input: 'icon',
                  iconLibraries: ['lucide', 'simple-icons'],
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('authors', schema)).toStrictEqual({
      authors: {
        id: '#authors',
        type: 'object',
        title: 'Authors',
        children: {
          icon: {
            id: '#authors/icon',
            type: 'icon',
            title: 'Icon',
            options: ['lucide', 'simple-icons'],
          },
        },
      },
    })
  })

  test('hide field if set in editor metas', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            string: {
              type: 'string',
            },
            hidden: {
              type: 'string',
              $content: {
                editor: {
                  hidden: true,
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          string: {
            id: '#posts/string',
            type: 'string',
            title: 'String',
          },
        },
      },
    })
  })

  test('handle select type creation', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            select: {
              type: 'string',
              enum: ['value1', 'value2'],
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          select: {
            id: '#posts/select',
            type: 'string',
            title: 'Select',
            options: ['value1', 'value2'],
          },
        },
      },
    })
  })

  test('do not handle content internal fields', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            contentId: {
              type: 'string',
            },
            weight: {
              type: 'string',
            },
            stem: {
              type: 'string',
            },
            extension: {
              type: 'string',
              enum: [
                'md',
                'yaml',
                'json',
                'csv',
                'xml',
              ],
            },
            meta: {
              type: 'object',
              additionalProperties: {},
            },
            path: {
              type: 'string',
            },
            body: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                },
                children: {},
                toc: {},
              },
              required: [
                'type',
              ],
              additionalProperties: false,
            },
            string: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          string: {
            id: '#posts/string',
            type: 'string',
            title: 'String',
          },
        },
      },
    })
  })

  test('handle two level deep object with `allOff` property', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            seo: {
              allOf: [
                {
                  type: 'object',
                  properties: {
                    title: {
                      type: 'string',
                    },
                    description: {
                      type: 'string',
                    },
                  },
                },
                {
                  type: 'object',
                  additionalProperties: {},
                },
              ],
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          seo: {
            id: '#posts/seo',
            type: 'object',
            title: 'Seo',
            children: {
              title: {
                id: '#posts/seo/title',
                type: 'string',
                title: 'Title',
              },
              description: {
                id: '#posts/seo/description',
                type: 'string',
                title: 'Description',
              },
            },
          },
        },
      },
    })
  })

  test('handle two level deep object with `anyOf` property and prioritize string type', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            navigation: {
              anyOf: [
                {
                  type: 'string',
                  enum: ['value1', 'value2'],
                },
                {
                  type: 'boolean',
                },
              ],
              default: false,
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          navigation: {
            id: '#posts/navigation',
            type: 'string',
            toggleable: true,
            title: 'Navigation',
            options: ['value1', 'value2'],
          },
        },
      },
    })
  })

  test('handle two level deep object with `anyOf` property and prioritize object type', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            navigation: {
              anyOf: [
                {
                  type: 'boolean',
                },
                {
                  type: 'object',
                  properties: {
                    title: {
                      type: 'string',
                    },
                    description: {
                      type: 'string',
                    },
                    icon: {
                      type: 'string',
                    },
                  },
                  required: [
                    'title',
                    'description',
                    'icon',
                  ],
                  additionalProperties: false,
                },
              ],
              default: true,
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          navigation: {
            id: '#posts/navigation',
            type: 'object',
            title: 'Navigation',
            toggleable: true,
            children: {
              title: {
                id: '#posts/navigation/title',
                type: 'string',
                title: 'Title',
              },
              description: {
                id: '#posts/navigation/description',
                type: 'string',
                title: 'Description',
              },
              icon: {
                id: '#posts/navigation/icon',
                type: 'string',
                title: 'Icon',
              },
            },
          },
        },
      },
    })
  })

  test('handle three level deep object', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            hero: {
              type: 'object',
              properties: {
                title: {
                  type: 'string',
                },
                description: {
                  type: 'string',
                },
                image: {
                  type: 'object',
                  properties: {
                    dark: {
                      type: 'string',
                    },
                    light: {
                      type: 'string',
                    },
                  },
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          hero: {
            id: '#posts/hero',
            type: 'object',
            title: 'Hero',
            children: {
              title: {
                id: '#posts/hero/title',
                type: 'string',
                title: 'Title',
              },
              description: {
                id: '#posts/hero/description',
                type: 'string',
                title: 'Description',
              },
              image: {
                id: '#posts/hero/image',
                type: 'object',
                title: 'Image',
                children: {
                  dark: {
                    id: '#posts/hero/image/dark',
                    type: 'string',
                    title: 'Dark',
                  },
                  light: {
                    id: '#posts/hero/image/light',
                    type: 'string',
                    title: 'Light',
                  },
                },
              },
            },
          },
        },
      },
    })
  })

  test('handle date and datetime types', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            date: {
              type: 'date',
            },
            datetime: {
              type: 'datetime',
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          date: {
            id: '#posts/date',
            type: 'date',
            title: 'Date',
          },
          datetime: {
            id: '#posts/datetime',
            type: 'datetime',
            title: 'Datetime',
          },
        },
      },
    })
  })

  test('handle textarea type', () => {
    const schema: Draft07 = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      $ref: '#/definitions/posts',
      definitions: {
        posts: {
          type: 'object',
          properties: {
            description: {
              type: 'string',
              $content: {
                editor: {
                  input: 'textarea',
                },
              },
            },
          },
          additionalProperties: false,
          required: [],
        },
      },
    }

    expect(buildFormTreeFromSchema('posts', schema)).toStrictEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          description: {
            id: '#posts/description',
            type: 'textarea', // Verifies your new type is correctly assigned
            title: 'Description',
          },
        },
      },
    })
  })
})

describe('applyValuesToFormTree', () => {
  test('ensure all exsisting props values are applied (from schema)', () => {
    const data = {
      title: 'Exploring the Culinary Wonders of Asia',
      description: 'Embark on a tantalizing expedition through the diverse and enchanting flavors of Asia ',
      image: { src: 'https://picsum.photos/id/490/640/360' },
      authors: ['alexia-wong'],
      badge: { label: 'Cooking' },
    }

    const form = buildFormTreeFromSchema('posts', postsSchema)

    expect(applyValuesToFormTree(form, { posts: data })).toEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          title: {
            id: '#posts/title',
            type: 'string',
            title: 'Title',
            value: 'Exploring the Culinary Wonders of Asia',
          },
          description: {
            id: '#posts/description',
            type: 'string',
            title: 'Description',
            value: 'Embark on a tantalizing expedition through the diverse and enchanting flavors of Asia ',
          },
          image: {
            id: '#posts/image',
            type: 'object',
            title: 'Image',
            children: {
              src: {
                id: '#posts/image/src',
                type: 'string',
                title: 'Src',
                value: 'https://picsum.photos/id/490/640/360',
              },
              alt: {
                id: '#posts/image/alt',
                type: 'string',
                title: 'Alt',
                value: '',
              },
            },
          },
          authors: {
            id: '#posts/authors',
            type: 'array',
            title: 'Authors',
            value: ['alexia-wong'],
            arrayItemForm: {
              id: '#authors/items',
              title: 'Items',
              type: 'object',
              children: {
                avatar: {
                  children: {
                    alt: {
                      id: '#authors/items/avatar/alt',
                      title: 'Alt',
                      type: 'string',
                    },
                    src: {
                      id: '#authors/items/avatar/src',
                      title: 'Src',
                      type: 'string',
                    },
                  },
                  id: '#authors/items/avatar',
                  title: 'Avatar',
                  type: 'object',
                },
                name: {
                  id: '#authors/items/name',
                  title: 'Name',
                  type: 'string',
                },
                slug: {
                  id: '#authors/items/slug',
                  title: 'Slug',
                  type: 'string',
                },
                to: {
                  id: '#authors/items/to',
                  title: 'To',
                  type: 'string',
                },
              },
            },
          },
          date: {
            id: '#posts/date',
            type: 'date',
            title: 'Date',
            value: '',
          },
          badge: {
            id: '#posts/badge',
            title: 'Badge',
            type: 'object',
            children: {
              label: {
                id: '#posts/badge/label',
                title: 'Label',
                type: 'string',
                value: 'Cooking',
              },
              color: {
                id: '#posts/badge/color',
                title: 'Color',
                type: 'string',
                value: '',
              },
            },
          },
          navigation: {
            id: '#posts/navigation',
            title: 'Navigation',
            type: 'object',
            toggleable: true,
            children: {
              description: {
                id: '#posts/navigation/description',
                title: 'Description',
                type: 'string',
                value: '',
              },
              icon: {
                id: '#posts/navigation/icon',
                title: 'Icon',
                type: 'string',
                value: '',
              },
              title: {
                id: '#posts/navigation/title',
                title: 'Title',
                type: 'string',
                value: '',
              },
            },
          },
          seo: {
            id: '#posts/seo',
            title: 'Seo',
            type: 'object',
            children: {
              description: {
                id: '#posts/seo/description',
                title: 'Description',
                type: 'string',
                value: '',
              },
              title: {
                id: '#posts/seo/title',
                title: 'Title',
                type: 'string',
                value: '',
              },
            },
          },
        },
      },
    })
  })

  test('ensure all exsisting props values are applied (from tree)', () => {
    const data = {
      avatar: {
        src: 'https://avatars.githubusercontent.com/larbish',
      },
      name: 'Baptiste Leproux',
      to: 'https://x.com/_larbish',
      username: 'larbish',
    }

    expect(applyValuesToFormTree(farnabazFormTree, { authors: data })).toEqual(larbishFormTree)
  })
})

describe('applyValueById', () => {
  test('recursively traverses the object, finds the corresponding id, and updates the value', () => {
    const form: FormTree = {
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          hero: {
            id: '#posts/hero',
            type: 'object',
            title: 'Hero',
            children: {
              title: {
                id: '#posts/hero/title',
                type: 'string',
                title: 'Title',
                value: 'My title',
              },
              description: {
                id: '#posts/hero/description',
                type: 'string',
                title: 'Description',
                value: 'My description',
              },
              image: {
                id: '#posts/hero/image',
                type: 'object',
                title: 'Image',
                children: {
                  dark: {
                    id: '#posts/hero/image/dark',
                    type: 'string',
                    title: 'Dark',
                    value: 'My dark image',
                  },
                  light: {
                    id: '#posts/hero/image/light',
                    type: 'string',
                    title: 'Light',
                    value: 'My old light image',
                  },
                },
              },
            },
          },
        },
      },
    }

    expect(applyValueById(form, '#posts/hero/image/light', 'My new light image')).toEqual({
      posts: {
        id: '#posts',
        type: 'object',
        title: 'Posts',
        children: {
          hero: {
            id: '#posts/hero',
            type: 'object',
            title: 'Hero',
            children: {
              title: {
                id: '#posts/hero/title',
                type: 'string',
                title: 'Title',
                value: 'My title',
              },
              description: {
                id: '#posts/hero/description',
                type: 'string',
                title: 'Description',
                value: 'My description',
              },
              image: {
                id: '#posts/hero/image',
                type: 'object',
                title: 'Image',
                children: {
                  dark: {
                    id: '#posts/hero/image/dark',
                    type: 'string',
                    title: 'Dark',
                    value: 'My dark image',
                  },
                  light: {
                    id: '#posts/hero/image/light',
                    type: 'string',
                    title: 'Light',
                    value: 'My new light image',
                  },
                },
              },
            },
          },
        },
      },
    })
  })
})

describe('getUpdatedTreeItem', () => {
  test('finds and returns the updated leaf item in a nested form tree', () => {
    const updatedAvatarSrc: FormItem = {
      id: '#authors/avatar/src',
      title: 'Src',
      type: 'string',
      value: 'https://avatars.githubusercontent.com/larbish',
    }

    const original: FormTree = farnabazFormTree
    const updated: FormTree = {
      authors: {
        id: '#authors',
        type: 'object',
        title: 'Authors',
        children: {
          ...farnabazFormTree.authors.children,
          avatar: {
            ...farnabazFormTree.authors.children!.avatar,
            children: {
              ...farnabazFormTree.authors.children!.avatar.children,
              src: updatedAvatarSrc,
            },
          },
        },
      },
    }

    expect(getUpdatedTreeItem(original, updated)).toEqual(updatedAvatarSrc)
  })

  test('returns null when no changes are found', () => {
    expect(getUpdatedTreeItem(farnabazFormTree, farnabazFormTree)).toBeNull()
  })
})

describe('arrayItemNoun', () => {
  const item = (extra: Partial<FormItem> = {}) => ({ id: '#x/items', title: 'Items', type: 'object', ...extra }) as FormItem

  it('prefers the label set on the item schema (singular, e.g. "Menu-item")', () => {
    expect(arrayItemNoun(item({ label: 'Menu-item' }), 'Hoofdmenu')).toBe('menu-item')
  })

  it('falls back to the list label, then to the item title', () => {
    expect(arrayItemNoun(item(), 'Gebruikers')).toBe('gebruikers')
    expect(arrayItemNoun(item(), '')).toBe('items')
  })
})

describe('focusImageItem', () => {
  const image: FormItem = { id: '#hero/image', key: 'image', type: 'media', title: 'Image', value: '/img/a.jpg' }
  const focus: FormItem = { id: '#hero/imageFocus', key: 'imageFocus', type: 'string', title: 'Image Focus', value: '' }
  const title: FormItem = { id: '#hero/title', key: 'title', type: 'string', title: 'Title' }
  const form: FormTree = { hero: { id: '#hero', type: 'object', title: 'Hero', children: { image, imageFocus: focus, title } } }

  it('finds the image field that a <name>Focus field belongs to', () => {
    expect(focusImageItem(form, focus, 'Focus')).toEqual(image)
  })

  it('ignores fields without the suffix', () => {
    expect(focusImageItem(form, title, 'Focus')).toBeUndefined()
  })

  it('ignores a focus field without an image field next to it', () => {
    const lonely: FormItem = { id: '#hero/coverFocus', key: 'coverFocus', type: 'string', title: 'Cover Focus' }
    expect(focusImageItem(form, lonely, 'Focus')).toBeUndefined()
  })

  it('ignores a field that is only the suffix, or not a text field', () => {
    expect(focusImageItem(form, { id: '#hero/Focus', key: 'Focus', type: 'string', title: 'Focus' }, 'Focus')).toBeUndefined()
    expect(focusImageItem(form, { ...focus, type: 'number' }, 'Focus')).toBeUndefined()
  })
})

describe('pickFormItems', () => {
  const item = (key: string): FormItem => ({ id: `#posts/${key}`, key, type: 'string', title: key })
  const children: FormTree = { title: item('title'), intro: item('intro'), related: item('related') }

  test('returns all items when no fields are given', () => {
    expect(pickFormItems(children).map(i => i.key)).toEqual(['title', 'intro', 'related'])
  })

  test('returns only the given fields, in the given order', () => {
    expect(pickFormItems(children, ['related', 'title']).map(i => i.key)).toEqual(['related', 'title'])
  })

  test('skips unknown fields', () => {
    expect(pickFormItems(children, ['missing', 'intro']).map(i => i.key)).toEqual(['intro'])
  })

  test('returns nothing for an empty field list', () => {
    expect(pickFormItems(children, [])).toEqual([])
  })
})

describe('withFallbackPlaceholders', () => {
  const format = (value: string) => `Leeg = ${value}`
  const items = [{ id: '#p/heading', key: 'heading', fallback: 'title' }, { id: '#p/title', key: 'title' }] as FormItem[]
  test('sets the placeholder from the fallback key value', () => {
    const out = withFallbackPlaceholders(items, { title: 'Video' }, format)
    expect(out[0]!.placeholder).toBe('Leeg = Video')
    expect(out[1]!.placeholder).toBeUndefined()
  })
  test('no placeholder when the fallback value is empty or not a string', () => {
    expect(withFallbackPlaceholders(items, { title: '  ' }, format)[0]!.placeholder).toBeUndefined()
    expect(withFallbackPlaceholders(items, { title: 3 }, format)[0]!.placeholder).toBeUndefined()
  })
  test('does not mutate the items', () => {
    withFallbackPlaceholders(items, { title: 'Video' }, format)
    expect(items[0]!.placeholder).toBeUndefined()
  })
})
