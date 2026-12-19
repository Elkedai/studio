<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useStudio } from '../../composables/useStudio'
import { useStudioState } from '../../composables/useStudioState'
import { useElkedaiNav } from '../../composables/useElkedaiNav'
import { useShell } from '../../composables/useShell'
import { useUserMenu } from '../../composables/useUserMenu'
import { showsLocalFilesystemLabel } from '../../utils/login-mode'
import { isNavActionActive, SHELL_NAV_MAX_WIDTH, SHELL_NAV_MIN_WIDTH, SHELL_NAV_WIDTH } from '../../utils/shell'
import type { ElkedaiNavAction } from '../../types'

// Elkedai shell: main sidebar — site name, the studio.elkedai.nav groups, the account at the bottom.

const { host, context } = useStudio()
const { devMode, preferences, updatePreference } = useStudioState()
const { groups, open } = useElkedaiNav()
const { navCollapsed, canExpandNav, navWidth, toggleNav, isResizingNav, startNavResize, setNavWidth } = useShell()
const { user, userMenuItems } = useUserMenu()
// Elkedai fork: with the site's own login the account menu shows locally too.
const localLabel = computed(() => showsLocalFilesystemLabel({ devMode: devMode.value, customAuth: Boolean(host.meta.elkedai?.customAuth) }))
const route = useRoute()

const shellOption = host.meta.elkedai?.shell
const title = ref(typeof shellOption === 'object' && typeof shellOption.title === 'string' ? shellOption.title : window.location.hostname)

onMounted(async () => {
  const option = typeof shellOption === 'object' ? shellOption.title : undefined
  if (!option || typeof option === 'string') return
  const data = await host.document.db.get(option.file).catch(() => undefined) as Record<string, unknown> | undefined
  if (typeof data?.[option.field] === 'string') title.value = data[option.field] as string
})

const current = computed(() => ({
  route: String(route.name ?? ''),
  fsPath: context.activeTree.value.currentItem.value.fsPath,
}))

function isActive(action?: ElkedaiNavAction) {
  return action ? isNavActionActive(action, current.value) : false
}

/** Keyboard resizing of the main nav (WAI-ARIA window splitter): arrows step, Home/End jump to the limits. */
function onResizeKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 48 : 16
  const next = { ArrowLeft: navWidth.value - step, ArrowRight: navWidth.value + step, Home: SHELL_NAV_MIN_WIDTH, End: SHELL_NAV_MAX_WIDTH }[event.key]
  if (next === undefined) return
  event.preventDefault()
  setNavWidth(next)
}

const itemClass = 'flex items-center gap-2.5 w-full min-h-9 rounded-lg text-sm font-medium text-left text-default cursor-pointer hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary'
</script>

<template>
  <div
    class="fixed top-0 bottom-0 left-0 flex flex-col overflow-x-clip bg-muted border-r border-default"
    :class="{ 'motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-[ease]': !isResizingNav }"
    :style="{ width: `${navWidth}px` }"
  >
    <div
      v-if="!navCollapsed"
      role="separator"
      aria-orientation="vertical"
      aria-label="Breedte hoofdmenu"
      :aria-valuenow="navWidth"
      :aria-valuemin="SHELL_NAV_MIN_WIDTH"
      :aria-valuemax="SHELL_NAV_MAX_WIDTH"
      tabindex="0"
      title="Sleep om de breedte aan te passen, dubbelklik voor de standaardbreedte"
      class="absolute top-0 bottom-0 right-0 z-10 w-2 cursor-col-resize touch-none group"
      @pointerdown="startNavResize"
      @dblclick="setNavWidth(SHELL_NAV_WIDTH)"
      @keydown="onResizeKey"
    >
      <div
        class="absolute inset-y-0 right-0 w-0.5 bg-transparent transition-colors duration-200 group-hover:bg-accented group-focus-visible:bg-primary"
        :class="{ 'bg-primary!': isResizingNav }"
      />
    </div>
    <div
      class="flex items-center h-14 shrink-0 gap-2"
      :class="navCollapsed ? 'justify-center px-2' : 'justify-between pl-4 pr-2'"
    >
      <span
        v-if="!navCollapsed"
        class="truncate text-[15px] font-semibold text-highlighted"
      >{{ title }}</span>
      <UTooltip
        v-if="canExpandNav"
        :text="navCollapsed ? 'Menu uitklappen' : 'Menu inklappen'"
      >
        <UButton
          :icon="navCollapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="navCollapsed ? 'Menu uitklappen' : 'Menu inklappen'"
          :aria-expanded="!navCollapsed"
          @click="toggleNav"
        />
      </UTooltip>
    </div>

    <nav
      class="flex-1 overflow-y-auto px-2 pb-4"
      aria-label="Hoofdmenu Studio"
    >
      <template
        v-for="group in groups"
        :key="group.label"
      >
        <h2
          v-if="!navCollapsed"
          class="mt-4 first:mt-1 mb-1 px-2 text-[11px] leading-4 font-semibold tracking-[0.08em] uppercase text-muted"
        >
          {{ group.label }}
        </h2>
        <hr
          v-else
          class="my-2 mx-2 border-default first:hidden"
        >
        <ul>
          <template
            v-for="item in group.items"
            :key="item.label"
          >
            <li
              v-for="entry in (item.children?.length ? item.children.map(child => ({ ...child, icon: child.icon ?? item.icon, parent: item.label })) : [{ ...item, parent: undefined }])"
              :key="entry.label"
            >
              <UTooltip
                :text="entry.parent ? `${entry.parent}: ${entry.label}` : entry.label"
                :disabled="!navCollapsed"
                :content="{ side: 'right' }"
              >
                <button
                  type="button"
                  :class="[itemClass, navCollapsed ? 'justify-center px-0' : 'px-2.5', isActive(entry.action) && 'bg-accented text-highlighted font-semibold']"
                  :aria-current="isActive(entry.action) ? 'page' : undefined"
                  :aria-label="navCollapsed ? (entry.parent ? `${entry.parent}: ${entry.label}` : entry.label) : undefined"
                  @click="entry.action && open(entry.action)"
                >
                  <UIcon
                    v-if="entry.icon"
                    :name="entry.icon"
                    class="size-[18px] shrink-0 text-muted"
                  />
                  <span v-if="!navCollapsed">{{ entry.label }}</span>
                </button>
              </UTooltip>
            </li>
          </template>
        </ul>
      </template>
    </nav>

    <div
      class="shrink-0 border-t border-default p-2"
      :class="navCollapsed && 'flex justify-center'"
    >
      <span
        v-if="localLabel && !navCollapsed"
        class="block px-2 py-1.5 text-xs text-muted"
      >
        {{ $t('studio.footer.localFilesystem') }}
      </span>
      <UDropdownMenu
        v-else-if="!localLabel"
        :portal="false"
        :items="userMenuItems"
        :content="{ side: 'top', align: 'start' }"
      >
        <template #debug-mode>
          <div
            class="w-full"
            @click.stop
          >
            <USwitch
              :model-value="preferences.debug"
              :label="$t('studio.footer.debugMode')"
              size="xs"
              :ui="{ root: 'w-full flex-row-reverse justify-between', wrapper: 'ms-0' }"
              @update:model-value="updatePreference('debug', $event)"
            />
          </div>
        </template>
        <UButton
          color="neutral"
          variant="ghost"
          :avatar="{ src: user?.avatar, alt: user?.name, size: 'sm' }"
          class="w-full px-2 py-1.5 font-medium"
          :class="navCollapsed && 'justify-center'"
          :label="navCollapsed ? undefined : user?.name"
          :aria-label="navCollapsed ? user?.name : undefined"
          trailing-icon="i-lucide-chevrons-up-down"
          :ui="{ trailingIcon: navCollapsed ? 'hidden' : 'ms-auto size-4 text-muted' }"
        />
      </UDropdownMenu>
    </div>
  </div>
</template>
