<script setup lang="ts">
import { computed } from 'vue'
import { useShell } from '../../composables/useShell'

// Elkedai: the breadcrumb row of a page. With the shell on, the breadcrumb moves into the top bar (teleport)
// and the item actions (#actions) stay in the editor panel: next to Page Settings, or in a row at the top.
const { enabled, crumbTarget, actionsTarget } = useShell()
const inTopbar = computed(() => enabled.value && !!crumbTarget.value)
</script>

<template>
  <template v-if="inTopbar">
    <Teleport :to="crumbTarget!">
      <div class="min-w-0 max-w-full flex items-center rounded-lg bg-accented/60 px-2 py-1">
        <slot />
      </div>
    </Teleport>
    <!-- Page editor: next to Page Settings (outside its card). Elsewhere: a slim row at the top of the panel. -->
    <Teleport
      v-if="$slots.actions && actionsTarget"
      :to="actionsTarget"
    >
      <slot name="actions" />
    </Teleport>
    <div
      v-else-if="$slots.actions"
      class="flex items-center justify-end gap-1 px-4 pt-2 -mb-1"
    >
      <slot name="actions" />
    </div>
  </template>
  <div
    v-else
    class="flex items-center justify-between gap-2 px-4 py-1 border-b-[0.5px] border-default bg-muted/70"
  >
    <slot />
    <slot name="actions" />
  </div>
</template>
