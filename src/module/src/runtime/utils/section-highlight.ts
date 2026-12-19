// Elkedai: outline on the site around the section that belongs to the block being edited.
// One overlay element in the host document, never catching clicks.

let overlay: HTMLDivElement | null = null
let target: Element | null = null
let resizeObserver: ResizeObserver | null = null
let mutationObserver: MutationObserver | null = null
let frame = 0
let current: { resolveWrapper: () => Element | null, index: number, count: number } | null = null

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
    resizeObserver!.observe(element)
  }
  overlay.style.display = ''
  const rect = target.getBoundingClientRect()
  overlay.style.top = `${rect.top + window.scrollY}px`
  overlay.style.left = `${rect.left + window.scrollX}px`
  overlay.style.width = `${rect.width}px`
  overlay.style.height = `${rect.height}px`
}

function createOverlay(color: string): HTMLDivElement {
  const box = document.createElement('div')
  box.setAttribute('data-studio-highlight', '')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, {
    position: 'absolute',
    pointerEvents: 'none',
    outline: `2px solid ${color}`,
    outlineOffset: '4px',
    borderRadius: '4px',
    zIndex: '2147483000',
  })
  const label = document.createElement('span')
  Object.assign(label.style, {
    position: 'absolute',
    top: '-30px',
    left: '-6px',
    padding: '2px 8px',
    borderRadius: '4px',
    background: color,
    color: '#fff',
    font: '600 12px/18px system-ui, sans-serif',
    whiteSpace: 'nowrap',
  })
  box.appendChild(label)
  return box
}

function scrollIntoViewIfHidden(element: Element) {
  // Studio's top bar (Elkedai shell) covers the top of the viewport by the body's top margin.
  const topOffset = Number.parseFloat(window.getComputedStyle(document.body).marginTop) || 0
  const rect = element.getBoundingClientRect()
  const viewTop = topOffset + 36 // room for the label above the outline
  const visible = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, viewTop)
  if (rect.top >= viewTop && visible >= Math.min(rect.height, window.innerHeight - viewTop) / 2) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: Math.max(rect.top + window.scrollY - viewTop - 8, 0), behavior: reduce ? 'auto' : 'smooth' })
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
export function highlightSection(resolveWrapper: () => Element | null, index: number, count: number, label: string, color: string) {
  current = { resolveWrapper, index, count }
  const element = resolveTarget()
  if (!element) {
    clearSectionHighlight()
    return
  }

  if (!overlay) {
    overlay = createOverlay(color)
    document.body.appendChild(overlay)
    window.addEventListener('scroll', position, { passive: true })
    window.addEventListener('resize', position, { passive: true })
    resizeObserver = new ResizeObserver(schedulePosition)
    mutationObserver = new MutationObserver(schedulePosition)
    mutationObserver.observe(document.body, { childList: true, subtree: true })
  }
  overlay.firstElementChild!.textContent = label

  if (target !== element) {
    resizeObserver!.disconnect()
    target = element
    resizeObserver!.observe(element)
    scrollIntoViewIfHidden(element)
  }
  position()
}

export function clearSectionHighlight() {
  window.removeEventListener('scroll', position)
  window.removeEventListener('resize', position)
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
