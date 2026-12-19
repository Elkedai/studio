<script setup lang="ts">
import { computed } from 'vue'
import { useShell } from '../../composables/useShell'

// Elkedai: the breadcrumb row of a page. With the shell on it moves into the top bar (teleport).
const { enabled, crumbTarget } = useShell()
const inTopbar = computed(() => enabled.value && !!crumbTarget.value)
</script>

<template>
  <Teleport
    :to="crumbTarget ?? 'body'"
    :disabled="!inTopbar"
  >
    <div
      class="flex items-center justify-between gap-2"
      :class="inTopbar ? 'flex-1 min-w-0 rounded-lg bg-accented/60 px-2 py-0.5' : 'px-4 py-1 border-b-[0.5px] border-default bg-muted/70'"
    >
      <slot />
    </div>
  </Teleport>
</template>
