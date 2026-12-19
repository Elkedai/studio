<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStudio } from '../../composables/useStudio'
import { useStudioState } from '../../composables/useStudioState'
import { useShell } from '../../composables/useShell'
import { useUserMenu } from '../../composables/useUserMenu'
import ShellDeviceToggle from './ShellDeviceToggle.vue'

// Elkedai shell: top bar right of the main sidebar — panel toggle, breadcrumb, publish and view-site actions.

const { host, context } = useStudio()
const { devMode, preferences, updatePreference } = useStudioState()
const { navWidth, panelOpen, togglePanel, crumbTarget, isResizingNav } = useShell()
const { closeStudio } = useUserMenu()
const { t } = useI18n()

function setCrumbTarget(el: unknown) {
  crumbTarget.value = el instanceof HTMLElement ? el : undefined
}

const panelLabel = computed(() => panelOpen.value ? 'Bewerkpaneel verbergen' : 'Bewerkpaneel tonen')
// Fixed name with aria-pressed for the state; the tooltip says whether it is on.
const syncTooltip = computed(() => preferences.value.syncEditorAndRoute ? t('studio.tooltips.syncEditorOn') : t('studio.tooltips.syncEditorOff'))
const aiLabel = computed(() => preferences.value.enableAICompletion ? t('studio.tooltips.disableAICompletion') : t('studio.tooltips.enableAICompletion'))
</script>

<template>
  <header
    class="fixed top-0 right-0 h-14 flex items-center gap-2 pl-2 pr-3 bg-muted border-b border-default"
    :class="{ 'motion-safe:transition-[left] motion-safe:duration-200 motion-safe:ease-[ease]': !isResizingNav }"
    :style="{ left: `${navWidth}px` }"
  >
    <UTooltip :text="panelLabel">
      <UButton
        :icon="panelOpen ? 'i-lucide-panel-left-dashed' : 'i-lucide-panel-left'"
        color="neutral"
        variant="ghost"
        size="sm"
        :aria-label="panelLabel"
        :aria-expanded="panelOpen"
        @click="togglePanel"
      />
    </UTooltip>

    <!-- Pages teleport their breadcrumb in here; the item actions stay in the editor panel. -->
    <div
      :ref="setCrumbTarget"
      class="flex min-w-0 flex-1 items-center gap-2"
    />

    <div class="flex shrink-0 items-center gap-1">
      <ShellDeviceToggle class="mr-1" />
      <UTooltip :text="syncTooltip">
        <UButton
          :icon="preferences.syncEditorAndRoute ? 'i-lucide-link' : 'i-lucide-unlink'"
          variant="ghost"
          size="sm"
          :color="preferences.syncEditorAndRoute ? 'info' : 'neutral'"
          :aria-label="t('studio.tooltips.syncEditor')"
          :aria-pressed="preferences.syncEditorAndRoute"
          @click="updatePreference('syncEditorAndRoute', !preferences.syncEditorAndRoute)"
        />
      </UTooltip>
      <UTooltip
        v-if="host.meta.ai.enabled"
        :text="aiLabel"
      >
        <UButton
          icon="i-lucide-sparkles"
          variant="ghost"
          size="sm"
          :color="preferences.enableAICompletion ? 'info' : 'neutral'"
          :aria-label="aiLabel"
          :aria-pressed="preferences.enableAICompletion"
          @click="updatePreference('enableAICompletion', !preferences.enableAICompletion)"
        />
      </UTooltip>
      <UButton
        label="Bekijk site"
        icon="i-lucide-eye"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="closeStudio"
      />
      <UButton
        v-if="!devMode"
        :label="$t('studio.buttons.review')"
        color="primary"
        :variant="context.draftCount.value > 0 ? 'solid' : 'soft'"
        size="sm"
        to="/review"
        :disabled="context.draftCount.value === 0"
        icon="i-lucide-file-diff"
      >
        <template
          v-if="context.draftCount.value > 0"
          #trailing
        >
          <UBadge
            :label="context.draftCount.value.toString()"
            color="neutral"
            variant="soft"
            size="xs"
          />
        </template>
      </UButton>
    </div>
  </header>
</template>
