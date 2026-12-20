import { STUDIO_FIELD_ATTR, STUDIO_FILE_ATTR, labelMinimarkBody } from './studio-labels'

export const LABELS_EVENT = 'nuxt-studio:labels'
export const PREVIEW_FRAME_ATTR = 'data-studio-preview'
/** Fired on the device preview iframe element once the page inside has its labels on. */
export const FRAME_LABELS_EVENT = 'nuxt-studio-frame-labels'

export interface LabelsWindow {
  __nuxtStudioLabels?: boolean
  frameElement?: { hasAttribute(name: string): boolean } | null
}

/** Labels are on in the page of a Studio session and inside the device preview iframe. */
export function labelsActive(win: LabelsWindow): boolean {
  if (win.__nuxtStudioLabels) return true
  try {
    return win.frameElement?.hasAttribute(PREVIEW_FRAME_ATTR) === true
  }
  catch {
    return false
  }
}

interface PreviewFrameElement {
  hasAttribute(name: string): boolean
  dispatchEvent(event: Event): boolean
  ownerDocument?: { defaultView?: { Event: typeof Event } | null } | null
}

/**
 * Inside the device preview: tells the iframe element (in Studio's document) that the labels are on, so
 * the host binds its click listeners now instead of at the frame's `load` (which waits for images).
 */
export function notifyPreviewFrame(win: { frameElement?: unknown }): boolean {
  let frame: PreviewFrameElement | null
  try {
    frame = (win.frameElement ?? null) as PreviewFrameElement | null
  }
  catch {
    return false
  }
  if (!frame?.hasAttribute(PREVIEW_FRAME_ATTR)) return false
  // An event of the parent's realm, for a listener in the parent document.
  const FrameEvent = frame.ownerDocument?.defaultView?.Event ?? Event
  frame.dispatchEvent(new FrameEvent(FRAME_LABELS_EVENT))
  return true
}

/** Pure: a page with a labelled body copy when active, the input itself otherwise. */
export function labelPage<T extends { id?: string, body?: unknown }>(active: boolean, page: T | null | undefined): T | null | undefined {
  if (!active || !page || !page.body) return page
  return { ...page, body: labelMinimarkBody(page.body as Parameters<typeof labelMinimarkBody>[0]) }
}

export function rootAttrsFor(active: boolean, page: { id?: string } | null | undefined): Record<string, string> {
  return active && page?.id ? { [STUDIO_FILE_ATTR]: page.id } : {}
}

export function fieldAttrsFor(active: boolean, name: string): Record<string, string> {
  return active ? { [STUDIO_FIELD_ATTR]: name } : {}
}
