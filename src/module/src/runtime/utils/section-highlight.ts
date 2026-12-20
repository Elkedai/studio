// Elkedai: outline on the site around the section that belongs to the block being edited.
// One overlay element in the document the site is shown in (the page itself, or the device preview's iframe),
// never catching clicks.

import { readableTextOn } from './page-click'

let overlay: HTMLDivElement | null = null
let target: Element | null = null
let resizeObserver: ResizeObserver | null = null
let mutationObserver: MutationObserver | null = null
let frame = 0
let current: { resolveWrapper: () => Element | null, index: number, count: number } | null = null
/** Document the overlay lives in, and its window. */
let doc: Document = document
const win = () => doc.defaultView ?? window

function resolveTarget(): Element | undefined {
  if (!current) return undefined
  const wrapper = current.resolveWrapper()
  return wrapper && wrapper.children.length === current.count ? wrapper.children[current.index] : undefined
}

function position() {
  if (!overlay || !target) return
  if (!target.isConnected) {
    // The preview re-rendered the page: find the section again.
    const element = resolveTarget()
    if (!element) {
      overlay.style.display = 'none'
      return
    }
    resizeObserver!.disconnect()
    target = element
    observeLayout(element)
  }
  overlay.style.display = ''
  const rect = target.getBoundingClientRect()
  overlay.style.top = `${rect.top + win().scrollY}px`
  overlay.style.left = `${rect.left + win().scrollX}px`
  overlay.style.width = `${rect.width}px`
  overlay.style.height = `${rect.height}px`
}

function createOverlay(color: string, inDocument: Document = doc): HTMLDivElement {
  const box = inDocument.createElement('div')
  // Studio's own UI (panels, popovers) must stay above the outline: lift its element into a layer over it.
  const studio = inDocument.querySelector<HTMLElement>('nuxt-studio')
  if (studio) Object.assign(studio.style, { position: 'relative', zIndex: '2147483001' })
  box.setAttribute('data-studio-highlight', '')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, {
    position: 'absolute',
    pointerEvents: 'none',
    // Lighter and dashed so it reads as a guide, not part of the site; ~3.3:1 on white with the default colour.
    outline: `2px dashed color-mix(in srgb, ${color} 55%, transparent)`,
    outlineOffset: '4px',
    borderRadius: '4px',
    // Light halo so the outline (and label) stay visible on dark images.
    filter: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)',
    zIndex: '2147483000',
  })
  const label = inDocument.createElement('span')
  Object.assign(label.style, {
    position: 'absolute',
    top: '-30px',
    left: '-6px',
    padding: '2px 8px',
    borderRadius: '4px',
    background: color,
    // Black or white, whichever reaches 4.5:1 on the (brand) colour.
    color: readableTextOn(color),
    font: '600 12px/18px system-ui, sans-serif',
    whiteSpace: 'nowrap',
  })
  box.appendChild(label)
  return box
}

/**
 * Follow the section's size, and the body's: when Studio's panels resize, the body margin moves the
 * section without resizing it, but the body itself changes width.
 */
function observeLayout(element: Element) {
  resizeObserver!.observe(element)
  resizeObserver!.observe(doc.body)
}

function scrollIntoViewIfHidden(element: Element) {
  const view = win()
  // Studio's top bar (Elkedai shell) covers the top of the viewport by the body's top margin.
  const topOffset = Number.parseFloat(view.getComputedStyle(doc.body).marginTop) || 0
  const rect = element.getBoundingClientRect()
  const viewTop = topOffset + 36 // room for the label above the outline
  const visible = Math.min(rect.bottom, view.innerHeight) - Math.max(rect.top, viewTop)
  if (rect.top >= viewTop && visible >= Math.min(rect.height, view.innerHeight - viewTop) / 2) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  view.scrollTo({ top: Math.max(rect.top + view.scrollY - viewTop - 8, 0), behavior: reduce ? 'auto' : 'smooth' })
}

function schedulePosition() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    position()
  })
}

/**
 * Marks child `index` of the wrapper with `label`. Does nothing (and clears) when the wrapper's
 * child count differs from the editor's block count, so a mismatch never marks the wrong section.
 */
export function highlightSection(
  resolveWrapper: () => Element | null,
  index: number,
  count: number,
  label: string,
  color: string,
  inDocument: Document = document,
) {
  // The site moved to another document (device preview opened, closed or reloaded): start over there.
  if (inDocument !== doc) clearSectionHighlight()
  doc = inDocument
  current = { resolveWrapper, index, count }
  const element = resolveTarget()
  if (!element) {
    clearSectionHighlight()
    return
  }

  if (!overlay) {
    const view = win()
    overlay = createOverlay(color)
    doc.body.appendChild(overlay)
    view.addEventListener('scroll', position, { passive: true })
    view.addEventListener('resize', position, { passive: true })
    // Observers of the overlay's own window: they watch elements of that document.
    resizeObserver = new (view as typeof window).ResizeObserver(schedulePosition)
    mutationObserver = new (view as typeof window).MutationObserver(schedulePosition)
    mutationObserver.observe(doc.body, { childList: true, subtree: true })
  }
  overlay.firstElementChild!.textContent = label

  if (target !== element) {
    resizeObserver!.disconnect()
    target = element
    observeLayout(element)
    scrollIntoViewIfHidden(element)
  }
  position()
}

export function clearSectionHighlight() {
  win().removeEventListener('scroll', position)
  win().removeEventListener('resize', position)
  resizeObserver?.disconnect()
  resizeObserver = null
  mutationObserver?.disconnect()
  mutationObserver = null
  if (frame) cancelAnimationFrame(frame)
  frame = 0
  current = null
  overlay?.remove()
  overlay = null
  target = null
}

// Click-to-edit: outline with "Blok · veld" around the labelled element under the mouse.
// Separate from the section outline above (both can show), same look, fixed to the viewport.

let hover: { box: HTMLDivElement, element: Element } | null = null

function positionHover() {
  if (!hover) return
  if (!hover.element.isConnected) {
    clearHoverOutline()
    return
  }
  const rect = hover.element.getBoundingClientRect()
  Object.assign(hover.box.style, { top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  // No room above the element (top of the viewport): put the label just inside it.
  const label = hover.box.firstElementChild as HTMLElement
  label.style.top = rect.top < 34 ? '4px' : '-30px'
  label.style.left = rect.top < 34 ? '4px' : '-6px'
}

/** Shows (or moves) the hover outline around `element`, in the element's own document. */
export function showHoverOutline(element: Element, label: string, color: string) {
  const inDocument = element.ownerDocument
  if (hover && hover.box.ownerDocument !== inDocument) clearHoverOutline()
  if (!hover) {
    const box = createOverlay(color, inDocument)
    box.setAttribute('data-studio-hover', '')
    box.style.position = 'fixed'
    inDocument.body.appendChild(box)
    hover = { box, element }
    inDocument.defaultView?.addEventListener('scroll', positionHover, { passive: true, capture: true })
    inDocument.defaultView?.addEventListener('resize', positionHover, { passive: true })
  }
  hover.element = element
  hover.box.firstElementChild!.textContent = label
  positionHover()
}

/** Updates the label of the current hover outline, if it is still around `element`. */
export function setHoverLabel(element: Element, label: string) {
  if (hover?.element === element) hover.box.firstElementChild!.textContent = label
}

export function clearHoverOutline() {
  if (!hover) return
  const view = hover.box.ownerDocument.defaultView
  view?.removeEventListener('scroll', positionHover, { capture: true })
  view?.removeEventListener('resize', positionHover)
  hover.box.remove()
  hover = null
}
