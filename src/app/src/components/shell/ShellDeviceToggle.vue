<script setup lang="ts">
import { useShell } from '../../composables/useShell'
import type { ShellDevice } from '../../utils/shell'

// Elkedai shell: device preview switch in the top bar. Toggle buttons (aria-pressed) in a labelled group.

const { device } = useShell()

const options: { value: ShellDevice, label: string, icon: string }[] = [
  { value: 'off', label: 'Geen apparaatvoorbeeld', icon: 'i-lucide-x' },
  { value: 'desktop', label: 'Voorbeeld op desktop', icon: 'i-lucide-monitor' },
  { value: 'tablet', label: 'Voorbeeld op tablet', icon: 'i-lucide-tablet' },
  { value: 'mobile', label: 'Voorbeeld op mobiel', icon: 'i-lucide-smartphone' },
]
</script>

<template>
  <div
    role="group"
    aria-label="Apparaatvoorbeeld"
    class="flex items-center gap-0.5 rounded-lg bg-accented/60 p-0.5"
  >
    <UTooltip
      v-for="option in options"
      :key="option.value"
      :text="option.label"
    >
      <UButton
        :icon="option.icon"
        color="neutral"
        :variant="device === option.value ? 'solid' : 'ghost'"
        size="xs"
        :aria-label="option.label"
        :aria-pressed="device === option.value"
        @click="device = option.value"
      />
    </UTooltip>
  </div>
</template>
