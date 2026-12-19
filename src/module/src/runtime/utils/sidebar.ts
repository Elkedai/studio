const DEFAULT_SIDEBAR_WIDTH = 440
const SIDEBAR_WIDTH_STORAGE_KEY = 'studio-sidebar-width'

export function getSidebarWidth(): number {
  if (typeof window !== 'undefined' && window.localStorage) {
    const savedWidth = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)
    if (savedWidth) {
      const width = Number.parseInt(savedWidth, 10)
      if (!Number.isNaN(width)) {
        return width
      }
    }
  }

  return DEFAULT_SIDEBAR_WIDTH
}

export function adjustFixedElements(sidebarWidth: number, top = 0) {
  document.querySelectorAll('*').forEach((el) => {
    const htmlEl = el as HTMLElement
    const style = window.getComputedStyle(htmlEl)
    if (style.position === 'fixed') {
      htmlEl.style.left = sidebarWidth > 0 ? `${sidebarWidth}px` : ''
      // Elkedai shell: fixed elements at the top of the site go below the top bar.
      if (top > 0 && (htmlEl.hasAttribute('data-studio-top') || style.top === '0px')) {
        htmlEl.style.top = `${top}px`
        htmlEl.setAttribute('data-studio-top', '')
      }
      else if (top === 0 && htmlEl.hasAttribute('data-studio-top')) {
        htmlEl.style.top = ''
        htmlEl.removeAttribute('data-studio-top')
      }
    }
  })
}

export function getHostStyles(shell?: { left: number, top: number } | null): Record<string, Record<string, string>> {
  const currentWidth = getSidebarWidth()
  return {
    'body[data-studio-active]': {
      transition: 'margin 0.2s ease',
    },
    'body[data-studio-active][data-expand-sidebar]': shell
      ? { marginLeft: `${shell.left}px`, marginTop: `${shell.top}px` }
      : { marginLeft: `${currentWidth}px` },
  }
}
