<script setup lang="ts">
import { useShell } from '../../composables/useShell'
import type { ShellDevice } from '../../utils/shell'

// Elkedai shell: device preview switch in the top bar (design system `.seg`, st.css). Toggle buttons
// (aria-pressed, which also draws the pressed look) in a labelled group.

const { device, orientation } = useShell()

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
    class="st-seg"
  >
    <UTooltip
      v-for="option in options"
      :key="option.value"
      :text="option.label"
    >
      <UButton
        :icon="option.icon"
        color="neutral"
        variant="ghost"
        class="st-seg-btn"
        :aria-label="option.label"
        :aria-pressed="device === option.value"
        @click="device = option.value"
      />
    </UTooltip>
    <template v-if="device === 'tablet' || device === 'mobile'">
      <span
        class="st-seg-sep"
        aria-hidden="true"
      />
      <UTooltip :text="orientation === 'landscape' ? 'Staand tonen' : 'Liggend tonen'">
        <UButton
          icon="i-lucide-rotate-ccw-square"
          color="neutral"
          variant="ghost"
          class="st-seg-btn"
          aria-label="Liggende stand"
          :aria-pressed="orientation === 'landscape'"
          @click="orientation = orientation === 'landscape' ? 'portrait' : 'landscape'"
        />
      </UTooltip>
    </template>
  </div>
</template>
