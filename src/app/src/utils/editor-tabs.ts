import type { Draft07 } from '@nuxt/content'
import { HIDDEN_CONTENT_KEYS } from './form'

export interface EditorTabConfig { key: string, label: string, icon?: string, body?: boolean, page?: boolean, hint?: string, fieldsLabel?: string, fieldsSummary?: string[] }
export interface EditorTab extends EditorTabConfig { fields: string[] }
export interface EditorTabsLayout { tabs: EditorTab[], bodyKey: string }

interface WithEditor { $content?: { editor?: TabsEditorOptions } }
interface TabsEditorOptions { tabs?: EditorTabConfig[], fieldTabs?: Record<string, string>, hidden?: boolean, tab?: string }

export interface EditorTabsFallback { tabs: EditorTabConfig[], fieldTabs?: Record<string, string> }

/**
 * Resolves the editor tabs of a collection from its Draft07 schema.
 * Tabs on the schema root win; otherwise `fallback` (the `elkedai.editorTabs` config for this collection) is used,
 * because Nuxt Content drops root-level editor options of page collections.
 * Returns null when neither defines `tabs` (legacy single-block layout).
 */
export function resolveEditorTabs(schema: Draft07, collectionName: string, fallback?: EditorTabsFallback): EditorTabsLayout | null {
  const def = schema?.definitions?.[collectionName]
  if (!def) return null
  const root = (def as WithEditor).$content?.editor
  const fromSchema = Array.isArray(root?.tabs) && root.tabs.length > 0
  const configs = fromSchema ? root!.tabs! : fallback?.tabs
  if (!Array.isArray(configs) || configs.length === 0) {
    return null
  }

  const fieldTabs = (fromSchema ? root!.fieldTabs : fallback?.fieldTabs) ?? {}
  const bodyKey = (configs.find(t => t.body) ?? configs[0]!).key
  const tabs: EditorTab[] = configs.map(config => ({ ...config, fields: [] }))
  const known = new Set(configs.map(t => t.key))

  for (const [key, prop] of Object.entries(def.properties ?? {})) {
    const options = (prop as WithEditor).$content?.editor
    if (HIDDEN_CONTENT_KEYS.includes(key) || options?.hidden) {
      continue
    }

    let target = options?.tab ?? fieldTabs[key] ?? bodyKey
    if (!known.has(target)) {
      console.warn(`[studio] Field "${key}" refers to unknown editor tab "${target}"; using "${bodyKey}".`)
      target = bodyKey
    }
    tabs.find(t => t.key === target)!.fields.push(key)
  }

  return {
    tabs: tabs.filter(t => t.fields.length > 0 || t.body || t.page || t.key === bodyKey),
    bodyKey,
  }
}

/** Returns the remembered tab when it exists in this layout, else the first tab. */
export function pickTab(layout: EditorTabsLayout, remembered: string | undefined): string {
  return remembered && layout.tabs.some(t => t.key === remembered) ? remembered : layout.tabs[0]!.key
}

/** First filled (trimmed, non-empty string) value of `keys` in `values`: the summary of a collapsed field group. */
export function pickFieldsSummary(values: Record<string, unknown> | null, keys: string[] | undefined): string | undefined {
  if (!values || !keys) return undefined
  for (const key of keys) {
    const value = values[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return undefined
}
