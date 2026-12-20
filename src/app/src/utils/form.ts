import type { Draft07, Draft07DefinitionProperty, Draft07DefinitionPropertyAnyOf, Draft07DefinitionPropertyAllOf, Draft07DefinitionPropertyOneOf, EditorOptions } from '@nuxt/content'
import type { FormTree, FormItem } from '../types'
import { upperFirst, titleCase } from 'scule'
import { omit } from './object'

export function formItemInputLabel(formItem: FormItem): string {
  const custom = formItem.label?.trim()
  if (custom) {
    return custom
  }

  return titleCase(formItem.title)
}

/**
 * Noun for an array's "Add …" button, lowercase: the label set on the item schema
 * (singular, e.g. `z.object({...}).editor({ label: 'Menu-item' })`), else the list's own label, else the item title.
 */
export function arrayItemNoun(itemForm: FormItem | undefined, listLabel: string): string {
  const noun = itemForm?.label?.trim() || listLabel || (itemForm?.title ? formItemInputLabel(itemForm) : '')
  return noun.toLowerCase()
}

/**
 * Maps Nuxt Content collection schema `$content.editor` display options onto a form item.
 */
function editorDisplayFromContent(
  content: Draft07DefinitionProperty['$content'],
): Partial<Pick<FormItem, 'label' | 'description' | 'tooltip' | 'fallback'>> {
  const editor = content?.editor as EditorOptions | undefined
  if (!editor) {
    return {}
  }

  const result: Partial<Pick<FormItem, 'label' | 'description' | 'tooltip' | 'fallback'>> = {}

  if (editor.label !== undefined) {
    result.label = editor.label
  }
  if (editor.description !== undefined) {
    result.description = editor.description
  }
  if (editor.tooltip !== undefined) {
    result.tooltip = editor.tooltip
  }
  // Elkedai: `.editor({ fallback: '<key>' })`: the empty input shows what it falls back to.
  const fallback = (editor as { fallback?: unknown }).fallback
  if (typeof fallback === 'string' && fallback) {
    result.fallback = fallback
  }

  return result
}

export const HIDDEN_CONTENT_KEYS = ['id', 'contentId', 'weight', 'stem', 'extension', 'path', 'meta', 'body']

export const buildFormTreeFromSchema = (treeKey: string, schema: Draft07): FormTree => {
  if (!schema || !schema.definitions || !schema.definitions[treeKey]) {
    return {}
  }

  const buildFormTreeItem = (def: Draft07DefinitionProperty, id: string = `#${treeKey}`): FormItem | null => {
    const paths = id.split('/')
    const itemKey = paths.pop()!.replace('#', '')
    const level = paths.length

    const editor = def.$content?.editor
    if (editor?.hidden) {
      return null
    }

    // Handle two level deep for objects keys
    if (level <= 3) {
      // Handle `Of` fields
      if (
        (def as Draft07DefinitionPropertyAllOf).allOf
        || (def as Draft07DefinitionPropertyAnyOf).anyOf
        || (def as Draft07DefinitionPropertyOneOf).oneOf
      ) {
        let item: FormItem | null
        const defs = (def as Draft07DefinitionPropertyAllOf).allOf
          || (def as Draft07DefinitionPropertyAnyOf).anyOf
          || (def as Draft07DefinitionPropertyOneOf).oneOf

        const objectDef = defs.find(item => item.type === 'object')
        const stringDef = defs.find(item => item.type === 'string')
        const booleanDef = defs.find(item => item.type === 'boolean')

        // Choose object type in priority
        if (objectDef) {
          item = buildFormTreeItem(objectDef, id)
        }

        // Then string type
        else if (stringDef) {
          item = buildFormTreeItem(stringDef, id)
        }

        // Else select first one
        else {
          item = buildFormTreeItem(defs[0], id)
        }

        // Handle multiple types with boolean
        if (item!.type !== 'boolean' && booleanDef) {
          item!.toggleable = true
        }

        return item
      }

      // Object form
      if (def.type === 'object' && def.properties) {
        const children = Object.keys(def.properties).reduce((acc, key) => {
          // Hide content internal keys
          if (HIDDEN_CONTENT_KEYS.includes(key) || def.properties![key]!.$content?.editor?.hidden) {
            return acc
          }

          const item = {
            ...acc,
            [key]: buildFormTreeItem(def.properties![key], `${id}/${key}`),
          } as FormItem

          return item
        }, {})

        const item: FormItem = {
          id,
          title: upperFirst(itemKey),
          type: editor?.input ?? def.type,
          children,
          ...editorDisplayFromContent(def.$content),
        }

        if (def.enum && Array.isArray(def.enum) && def.enum.length > 0) {
          item.options = def.enum as string[]
        }

        return item
      }

      // Array form
      if (def.type === 'array' && def.items) {
        return {
          id,
          title: upperFirst(itemKey),
          type: 'array',
          arrayItemForm: buildFormTreeItem(def.items, `#${itemKey}/items`)!,
          ...(typeof (def as { maxItems?: unknown }).maxItems === 'number' ? { maxItems: (def as { maxItems: number }).maxItems } : {}),
          ...editorDisplayFromContent(def.$content),
        }
      }

      // Primitive form
      const editorType = editor?.input
      const type = def.type === 'string' && def.format?.includes('date') ? (def.format === 'date-time' ? 'datetime' : 'date') : editorType ?? def.type as never

      const item: FormItem = {
        id,
        title: upperFirst(itemKey),
        type: editorType ?? type,
        ...editorDisplayFromContent(def.$content),
      }

      if (def.enum && Array.isArray(def.enum) && def.enum.length > 0) {
        item.options = def.enum as string[]
      }
      else if (editor?.iconLibraries && Array.isArray(editor.iconLibraries)) {
        item.options = editor.iconLibraries
      }

      return item
    }

    // Else edit directly as the return type
    const editorType = editor?.input
    const type = def.type === 'string' && def.format?.includes('date') ? 'date' : editorType ?? def.type

    const item: FormItem = {
      id,
      title: upperFirst(itemKey),
      type: editorType ?? type as never,
      ...editorDisplayFromContent(def.$content),
    }

    if (type === 'array' && def.items) {
      item.arrayItemForm = buildFormTreeItem(def.items, `#${itemKey}/items`)!
      if (typeof (def as { maxItems?: unknown }).maxItems === 'number') item.maxItems = (def as { maxItems: number }).maxItems
    }

    if (def.enum && Array.isArray(def.enum) && def.enum.length > 0) {
      item.options = def.enum as string[]
    }
    // Pass iconLibraries from editor options for icon inputs
    else if (editor?.iconLibraries && Array.isArray(editor.iconLibraries)) {
      item.options = editor.iconLibraries as string[]
    }

    return item
  }

  return {
    [treeKey]: buildFormTreeItem(schema.definitions[treeKey] as Draft07DefinitionProperty) as FormItem,
  }
}

// Apply json to form tree values
// Only override properties that are present in the tree
export const applyValuesToFormTree = (tree: FormTree, override: Record<string, unknown>): FormTree => {
  return Object.keys(tree).reduce((acc, key) => {
    // Recursively override if found
    if (override[key]) {
      if (tree[key].children) {
        return {
          ...acc,
          [key]: {
            ...(omit(tree[key], ['children'])),
            children: {
              ...tree[key].children,
              ...applyValuesToFormTree(tree[key].children, override[key] as Record<string, unknown>),
            },
          },
        } as FormTree
      }

      return {
        ...acc,
        [key]: {
          ...tree[key],
          value: override[key],
        },
      } as FormTree
    }
    // Else recusively add empty value
    else {
      if (tree[key].children) {
        return {
          ...acc,
          [key]: {
            ...(omit(tree[key], ['children'])),
            children: {
              ...tree[key].children,
              ...applyValuesToFormTree(tree[key].children, {}),
            },
          },
        }
      }

      return {
        ...acc,
        [key]: {
          ...tree[key],
          value: '',
        },

      }
    }
  }, {})
}

// Recursively traverse the form tree to find the corresponding id and update the value
export const applyValueById = (form: FormTree, id: string, value: unknown): FormTree => {
  return Object.keys(form).reduce((acc, key) => {
    if (form[key].id === id) {
      return {
        ...acc,
        [key]: {
          ...form[key],
          value,
        },
      }
    }
    else if (form[key].children) {
      return {
        ...acc,
        [key]: {
          ...form[key],
          children: applyValueById(form[key].children, id, value),
        },
      }
    }
    return {
      ...acc,
      [key]: form[key],
    }
  }, {})
}

// Recursively compare form trees to find the updated item and return it
// Updated item must a be leaf (input) of the form
export const getUpdatedTreeItem = (original: FormTree, updated: FormTree): FormItem | null => {
  for (const key of Object.keys(updated)) {
    const originalItem = original[key]
    const updatedItem = updated[key]

    if (!originalItem) {
      continue
    }

    // If both have children, recurse into them
    if (originalItem.children && updatedItem.children) {
      const result = getUpdatedTreeItem(originalItem.children, updatedItem.children)
      if (result) {
        return result
      }
    }
    // If it's a leaf node, compare values
    else if (!updatedItem.children) {
      if (originalItem.value !== updatedItem.value) {
        return updatedItem
      }
    }
  }

  return null
}

function findFormItemById(form: FormTree, id: string): FormItem | undefined {
  for (const item of Object.values(form)) {
    if (item.id === id) return item
    const found = item.children ? findFormItemById(item.children, id) : undefined
    if (found) return found
  }
  return undefined
}

/**
 * Elkedai fork: the image field that a focus point field belongs to, by name: `<name><suffix>` (e.g. imageFocus)
 * belongs to `<name>` (image). Undefined when the field is no text field or has no such image field next to it.
 */
export function focusImageItem(form: FormTree, formItem: FormItem, suffix: string): FormItem | undefined {
  if (formItem.type !== 'string' || !suffix) return undefined
  const name = formItem.id.split('/').pop() ?? ''
  if (name.length <= suffix.length || !name.endsWith(suffix)) return undefined
  const image = findFormItemById(form, formItem.id.slice(0, -suffix.length))
  return image && (image.type === 'media' || image.type === 'string') ? image : undefined
}

/** Top-level form items to show: all (in tree order) without `fields`, else only those keys in `fields` order. */
export function pickFormItems(children: FormTree | undefined, fields?: string[]): FormItem[] {
  if (!children) return []
  if (!fields) return Object.values(children)
  return fields.map(key => children[key]).filter((item): item is FormItem => Boolean(item))
}

/**
 * Elkedai: copies of `items` where a field with `fallback` gets `placeholder` = format(value of the fallback key in `values`),
 * only when that value is a non-empty string.
 */
export function withFallbackPlaceholders(items: FormItem[], values: Record<string, unknown> | null | undefined, format: (value: string) => string): FormItem[] {
  return items.map((item) => {
    if (!item.fallback) return item
    const value = values?.[item.fallback]
    return typeof value === 'string' && value.trim() ? { ...item, placeholder: format(value.trim()) } : item
  })
}
