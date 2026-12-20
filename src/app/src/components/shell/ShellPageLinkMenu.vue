<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStudio } from '../../composables/useStudio'
import { chooseLinkAction, editPageTarget, linkMenuKeys, linkMenuTarget, placeLinkMenu } from '../../composables/usePageSelect'

// Click-to-edit: a click on a link (or a button with a target) on the page opens this menu at the link:
// "Bewerken" (the editor on that spot) or "Naar pagina" (follow the link; the editor follows the route as usual).
// Keyboard (WAI-ARIA menu): focus on "Bewerken" when it opens, ArrowUp/ArrowDown/Home/End move, Enter/Space
// choose, Escape/Tab close. Closing without a choice returns focus to what had it when the menu opened: the
// clicked link where the browser focused it on click (Chrome; a keyboard Enter on a link always), else the page
// (focus goes back to the document body). It also closes on a click elsewhere, a scroll or resize of the
// previewed page, a new page click, a route change and when Studio closes.

const { t } = useI18n()
const { host, context, documentTree, ui } = useStudio()

const menu = ref<HTMLElement>()
const active = ref(0)
const position = ref<{ left: number, top: number } | null>(null)

type Focusable = Element & { focus: (options?: FocusOptions) => void }
/** What had focus when the menu opened (see the top comment). */
let origin: Focusable | null = null
let unlisten: (() => void) | null = null

/** The focused element, through shadow roots and same-origin iframes (the device preview). */
function deepActiveElement(): Focusable | null {
  let element: Element | null = document.activeElement
  while (element) {
    const shadow = element.shadowRoot?.activeElement
    if (shadow) {
      element = shadow
      continue
    }
    if (element.tagName === 'IFRAME') {
      const inner = (element as HTMLIFrameElement).contentDocument?.activeElement
      if (inner && inner !== inner.ownerDocument.body) {
        element = inner
        continue
      }
    }
    break
  }
  if (!element || element === document.body || !('focus' in element)) return null
  return element as Focusable
}

function focusItem(index: number) {
  active.value = index
  // By data-index: a v-for ref array is not guaranteed to follow the item order.
  menu.value?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)?.focus({ preventScroll: true })
}

function close(restoreFocus: boolean) {
  if (!linkMenuTarget.value) return
  const root = menu.value?.getRootNode()
  const focused = root instanceof ShadowRoot ? root.activeElement : document.activeElement
  const menuHadFocus = Boolean(focused && menu.value?.contains(focused))
  linkMenuTarget.value = null
  if (!restoreFocus || !menuHadFocus) return
  if (origin?.isConnected) origin.focus({ preventScroll: true })
  else (document.activeElement as HTMLElement | null)?.blur?.()
}

/** Documents the menu closes for: the page and the device preview iframes (same origin). */
function previewWindows(): Window[] {
  const root = menu.value?.getRootNode()
  const frames = root instanceof ShadowRoot ? Array.from(root.querySelectorAll('iframe')) : []
  const windows: Window[] = [window]
  for (const frame of frames) {
    try {
      if (frame.contentWindow?.document) windows.push(frame.contentWindow)
    }
    catch {
      // Cross-origin frame: not a preview of this site.
    }
  }
  return windows
}

function listen() {
  unlisten?.()
  const onPointerDown = (event: Event) => {
    if (menu.value && event.composedPath().includes(menu.value)) return
    close(false)
  }
  const onScrollOrResize = () => close(true)
  const windows = previewWindows()
  for (const win of windows) {
    win.document.addEventListener('pointerdown', onPointerDown, true)
    win.addEventListener('scroll', onScrollOrResize, true)
    win.addEventListener('resize', onScrollOrResize)
  }
  unlisten = () => {
    for (const win of windows) {
      win.document.removeEventListener('pointerdown', onPointerDown, true)
      win.removeEventListener('scroll', onScrollOrResize, true)
      win.removeEventListener('resize', onScrollOrResize)
    }
    unlisten = null
  }
}

watch(linkMenuTarget, async (target) => {
  if (!target) {
    unlisten?.()
    position.value = null
    return
  }
  // A new link click while open: keep the first origin only when focus is in the menu.
  const focused = deepActiveElement()
  if (!menu.value || !focused || !menu.value.contains(focused)) origin = focused
  // Render off-screen first to measure, then place it at the link.
  position.value = { left: -9999, top: -9999 }
  await nextTick()
  if (linkMenuTarget.value !== target || !menu.value) return
  const { width, height } = menu.value.getBoundingClientRect()
  position.value = placeLinkMenu(target.rect, { width, height }, { width: window.innerWidth, height: window.innerHeight })
  focusItem(0)
  listen()
})

watch(ui.isOpen, (open) => {
  if (!open) close(false)
})
// host.on.routeChange adds a router.afterEach that is never removed: register it once per page load,
// not once per mount (the component can remount with the app), so closes do not stack up.
if (!routeChangeRegistered) {
  routeChangeRegistered = true
  host.on.routeChange(() => {
    linkMenuTarget.value = null
  })
}

onBeforeUnmount(() => {
  unlisten?.()
  linkMenuTarget.value = null
})

async function choose(index: number) {
  const target = linkMenuTarget.value
  if (!target) return
  // "Bewerken" puts focus in the editor and navigating replaces the page; an external link keeps this page.
  close(index === 1)
  await chooseLinkAction(index, target, {
    edit: payload => editPageTarget(payload, { context, documentTree, ui }),
    navigateTo: host.app.navigateTo,
    open: (url, name, features) => window.open(url, name, features),
    base: window.location.href,
  }).catch((error: unknown) => console.error('[nuxt-studio] click-to-edit link menu failed', error))
}

function onKeydown(event: KeyboardEvent) {
  // An IME composition (Enter/Escape commit or cancel it) is not a menu command.
  if (event.isComposing) return
  const action = linkMenuKeys(event.key, active.value)
  if (!action) return
  event.preventDefault()
  event.stopPropagation()
  if ('index' in action) focusItem(action.index)
  else if ('choose' in action) choose(action.choose)
  else close(true)
}

const options = [
  { key: 'edit', icon: 'i-lucide-pencil' },
  { key: 'navigate', icon: 'i-lucide-arrow-up-right' },
] as const
</script>

<script lang="ts">
/** Module scope: survives remounts of the component (see the routeChange registration). */
let routeChangeRegistered = false
</script>

<template>
  <div
    v-if="linkMenuTarget && position"
    ref="menu"
    role="menu"
    :aria-label="t('studio.pageSelect.menuLabel')"
    class="fixed z-[60] min-w-40 rounded-md border border-default bg-default p-1 shadow-lg"
    :style="{ left: `${position.left}px`, top: `${position.top}px` }"
    @keydown="onKeydown"
  >
    <button
      v-for="(option, index) in options"
      :key="option.key"
      :data-index="index"
      type="button"
      role="menuitem"
      :tabindex="index === active ? 0 : -1"
      class="flex min-h-8 w-full items-center gap-2 rounded-sm px-2.5 text-left text-sm text-default hover:bg-elevated focus:bg-elevated focus:outline-2 focus:-outline-offset-2 focus:outline-(--ui-text-highlighted)"
      @click="choose(index)"
      @focus="active = index"
    >
      <UIcon
        :name="option.icon"
        class="size-4 shrink-0"
        aria-hidden="true"
      />
      {{ t(`studio.pageSelect.${option.key}`) }}
    </button>
  </div>
</template>
