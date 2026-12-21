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
import { openNavSection } from '../../utils/elkedai-nav'
import type { ElkedaiNavAction, ElkedaiNavItem } from '../../types'

// Elkedai shell: main sidebar — site name, the studio.elkedai.nav groups, the account at the bottom.

const { host, context } = useStudio()
const { devMode, preferences, updatePreference } = useStudioState()
const { groups, open, openSection } = useElkedaiNav()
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
  param: route.name === 'menu' ? String(route.params.name ?? '') : undefined,
}))

function isActive(action?: ElkedaiNavAction) {
  return action ? isNavActionActive(action, current.value) : false
}

/** Statamic-style: only the current section (its overview or one of its sub-items) shows its sub-items. */
const overview = computed(() => route.name === 'section' ? String(route.params.label ?? '') : undefined)
const expanded = computed(() => openNavSection(groups, isActive, overview.value))

/** An item opens its own target; a section without one opens its overview (the list of its sub-items). */
function openItem(item: ElkedaiNavItem) {
  if (item.action) return open(item.action)
  if (item.children?.length) return openSection(item.label)
}

/** Highlighted: an item's own target is open, or a section is current. */
function isItemCurrent(item: ElkedaiNavItem) {
  return isActive(item.action) || (!!item.children?.length && expanded.value === item.label)
}

/** Keyboard resizing of the main nav (WAI-ARIA window splitter): arrows step, Home/End jump to the limits. */
function onResizeKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 48 : 16
  const next = { ArrowLeft: navWidth.value - step, ArrowRight: navWidth.value + step, Home: SHELL_NAV_MIN_WIDTH, End: SHELL_NAV_MAX_WIDTH }[event.key]
  if (next === undefined) return
  event.preventDefault()
  setNavWidth(next)
}

/** Account row: initials in the avatar, the site role below the name (design system `.nav-foot`). */
const ROLE_LABELS: Record<string, string> = { superadmin: 'Superbeheerder', admin: 'Beheerder', editor: 'Redacteur' }
const initials = computed(() => (user?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join(''))
const roleLabel = computed(() => user?.role ? (ROLE_LABELS[user.role] ?? user.role) : undefined)
</script>

<template>
  <div
    class="st-nav fixed top-0 bottom-0 left-0 flex flex-col overflow-x-clip"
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
      class="st-nav-head"
      :class="navCollapsed && 'st-nav-head--collapsed'"
    >
      <span
        v-if="!navCollapsed"
        class="st-nav-logo"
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
      class="st-nav-body"
      aria-label="Hoofdmenu Studio"
    >
      <template
        v-for="group in groups"
        :key="group.label"
      >
        <h2
          v-if="!navCollapsed"
          class="st-nav-group"
        >
          {{ group.label }}
        </h2>
        <hr
          v-else
          class="my-2 mx-2 border-default first:hidden"
        >
        <ul>
          <li
            v-for="item in group.items"
            :key="item.label"
          >
            <UTooltip
              :text="item.label"
              :disabled="!navCollapsed"
              :content="{ side: 'right' }"
            >
              <button
                type="button"
                class="st-nav-item"
                :class="{ 'st-nav-item--collapsed': navCollapsed, 'is-current': isItemCurrent(item) }"
                :aria-current="(overview === item.label || isActive(item.action)) ? 'page' : undefined"
                :aria-expanded="item.children?.length && !navCollapsed ? expanded === item.label : undefined"
                :aria-label="navCollapsed ? item.label : undefined"
                @click="openItem(item)"
              >
                <UIcon
                  v-if="item.icon"
                  :name="item.icon"
                  class="st-nav-icon"
                />
                <span v-if="!navCollapsed">{{ item.label }}</span>
              </button>
            </UTooltip>
            <ul
              v-if="item.children?.length && !navCollapsed && expanded === item.label"
              class="st-nav-subs"
            >
              <li
                v-for="child in item.children"
                :key="child.label"
              >
                <button
                  type="button"
                  class="st-nav-sub"
                  :aria-current="isActive(child.action) ? 'page' : undefined"
                  @click="child.action && open(child.action)"
                >
                  {{ child.label }}
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </template>
    </nav>

    <div
      class="st-nav-foot"
      :class="navCollapsed && 'st-nav-foot--collapsed'"
    >
      <span
        v-if="localLabel && !navCollapsed"
        class="st-nav-local"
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
        <button
          type="button"
          class="st-nav-account"
          :aria-label="navCollapsed ? user?.name : undefined"
        >
          <img
            v-if="user?.avatar"
            :src="user.avatar"
            alt=""
            class="st-nav-avatar"
          >
          <span
            v-else
            class="st-nav-avatar"
            aria-hidden="true"
          >{{ initials }}</span>
          <span
            v-if="!navCollapsed"
            class="st-nav-who"
          >
            <b>{{ user?.name }}</b>
            <small v-if="roleLabel">{{ roleLabel }}</small>
          </span>
          <UIcon
            v-if="!navCollapsed"
            name="i-lucide-chevrons-up-down"
            class="st-nav-account-chev"
            aria-hidden="true"
          />
        </button>
      </UDropdownMenu>
    </div>
  </div>
</template>
