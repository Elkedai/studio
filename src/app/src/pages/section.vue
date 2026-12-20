<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import { useElkedaiNav } from '../composables/useElkedaiNav'
import { findNavSection } from '../utils/elkedai-nav'

// Elkedai fork: overview of a main-nav section (Statamic-style: Collecties, Taxonomieën, Globals): its sub-items as
// a list; each opens its folder or data file.
const route = useRoute()
const { groups, open } = useElkedaiNav()

const section = computed(() => findNavSection(groups, String(route.params.label ?? '')))
</script>

<template>
  <div class="h-full flex flex-col">
    <ShellCrumbRow>
      <span class="text-sm font-medium text-highlighted px-1">{{ section?.label ?? route.params.label }}</span>
    </ShellCrumbRow>

    <div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
      <h2 class="flex items-center gap-2 text-base font-semibold text-highlighted">
        <UIcon
          v-if="section?.icon"
          :name="section.icon"
          class="size-5 text-muted"
        />
        {{ section?.label ?? route.params.label }}
      </h2>

      <p
        v-if="!section"
        class="text-sm text-muted"
      >
        Dit onderdeel bestaat niet (meer).
      </p>
      <ul
        v-else
        class="rounded-lg border border-default divide-y divide-default bg-default"
      >
        <li
          v-for="child in section.children"
          :key="child.label"
        >
          <button
            type="button"
            class="flex items-center justify-between gap-3 w-full min-h-11 px-3 text-sm font-medium text-left text-default cursor-pointer hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary first:rounded-t-lg last:rounded-b-lg"
            @click="child.action && open(child.action)"
          >
            {{ child.label }}
            <UIcon
              name="i-lucide-chevron-right"
              class="size-4 shrink-0 text-muted"
            />
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
