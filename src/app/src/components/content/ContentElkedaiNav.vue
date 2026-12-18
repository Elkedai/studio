<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useElkedaiNav } from '../../composables/useElkedaiNav'

const { groups, open, focusRequested } = useElkedaiNav()
const root = ref<HTMLElement>()

onMounted(async () => {
  if (!focusRequested.value) return
  focusRequested.value = false
  await nextTick()
  root.value?.querySelector<HTMLElement>('button')?.focus()
})

const itemClass = 'flex items-center gap-2.5 w-full min-h-9 px-2 py-1.5 rounded-lg text-sm font-medium text-left text-default'
const buttonClass = 'cursor-pointer hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary'
</script>

<template>
  <nav
    ref="root"
    data-elkedai-nav
    class="pt-1 pb-4"
    :aria-label="$t('studio.nav.content')"
  >
    <template
      v-for="group in groups"
      :key="group.label"
    >
      <h2 class="mt-5 first:mt-1 mb-1.5 px-2 text-[11px] leading-4 font-semibold tracking-[0.08em] uppercase text-muted">
        {{ group.label }}
      </h2>
      <ul>
        <li
          v-for="item in group.items"
          :key="item.label"
        >
          <template v-if="item.children?.length">
            <span :class="[itemClass, 'cursor-default']">
              <UIcon
                v-if="item.icon"
                :name="item.icon"
                class="size-[18px] shrink-0 text-muted"
              />
              <span>{{ item.label }}</span>
            </span>
            <ul class="mb-1">
              <li
                v-for="child in item.children"
                :key="child.label"
              >
                <button
                  type="button"
                  :class="[itemClass, buttonClass, 'min-h-8 pl-9 text-muted']"
                  @click="child.action && open(child.action)"
                >
                  {{ child.label }}
                </button>
              </li>
            </ul>
          </template>
          <button
            v-else
            type="button"
            :class="[itemClass, buttonClass]"
            @click="item.action && open(item.action)"
          >
            <UIcon
              v-if="item.icon"
              :name="item.icon"
              class="size-[18px] shrink-0 text-muted"
            />
            <span>{{ item.label }}</span>
          </button>
        </li>
      </ul>
    </template>
  </nav>
</template>
