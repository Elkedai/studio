import type { StudioFeature } from './context'
import type { Theme } from '../utils/theme'

export type EditorMode = 'code' | 'tiptap'

export interface StudioConfig {
  syncEditorAndRoute: boolean
  showTechnicalMode: boolean
  editorMode: EditorMode
  debug: boolean
  enableAICompletion: boolean
  theme?: Theme
}

export interface StudioLocation {
  active: boolean
  feature: StudioFeature
  fsPath: string
}
