import type { Draft07 } from '@nuxt/content'
import { HIDDEN_CONTENT_KEYS } from './form'

export interface EditorTabConfig { key: string, label: string, icon?: string, body?: boolean, page?: boolean, hint?: string }
export interface EditorTab extends EditorTabConfig { fields: string[] }
export interface EditorTabsLayout { tabs: EditorTab[], bodyKey: string }

interface WithEditor { $content?: { editor?: TabsEditorOptions } }
interface TabsEditorOptions { tabs?: EditorTabConfig[], fieldTabs?: Record<string, string>, hidden?: boolean, tab?: string }

/**
 * Resolves the editor tabs of a collection from its Draft07 schema.
 * Returns null when the collection defines no `tabs` (legacy single-block layout).
 */
export function resolveEditorTabs(schema: Draft07, collectionName: string): EditorTabsLayout | null {
  const def = schema?.definitions?.[collectionName]
  const root = (def as WithEditor | undefined)?.$content?.editor
  const configs = root?.tabs
  if (!def || !root || !Array.isArray(configs) || configs.length === 0) {
    return null
  }

  const fieldTabs = root.fieldTabs ?? {}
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
