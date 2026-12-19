<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStudio } from '../composables/useStudio'
import { useStudioState } from '../composables/useStudioState'
import { useUserMenu } from '../composables/useUserMenu'
import { showsLocalFilesystemLabel } from '../utils/login-mode'

const { host } = useStudio()
const { devMode, preferences, updatePreference } = useStudioState()
// Elkedai fork: with the site's own login the account menu shows locally too.
const localLabel = computed(() => showsLocalFilesystemLabel({ devMode: devMode.value, customAuth: Boolean(host.meta.elkedai?.customAuth) }))
const { t } = useI18n()
const { user, userMenuItems, closeStudio } = useUserMenu()

const syncTooltipText = computed(() => {
  return preferences.value.syncEditorAndRoute
    ? t('studio.tooltips.unlinkEditor')
    : t('studio.tooltips.linkEditor')
})

const aiCompletionTooltipText = computed(() => {
  return preferences.value.enableAICompletion
    ? t('studio.tooltips.disableAICompletion')
    : t('studio.tooltips.enableAICompletion')
})
</script>

<template>
  <div
    class="bg-muted/50 border-default border-t-[0.5px] flex items-center justify-between gap-1.5 px-2 py-2"
  >
    <span
      v-if="localLabel"
      class="ml-2 text-xs text-muted"
    >
      {{ $t('studio.footer.localFilesystem') }}
    </span>
    <UDropdownMenu
      v-else
      :portal="false"
      :items="userMenuItems"
      :ui="{ content: 'w-full' }"
    >
      <!-- <template #view-mode>
        <div
          class="w-full"
          @click.stop
        >
          <USwitch
            v-model="showTechnicalMode"
            :label="$t('studio.footer.developer_view')"
            size="xs"
            :ui="{ root: 'w-full flex-row-reverse justify-between', wrapper: 'ms-0' }"
          />
        </div>
      </template> -->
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
        size="sm"
        :avatar="{ src: user?.avatar, alt: user?.name, size: '2xs' }"
        class="px-2 py-1 font-medium"
        :label="user?.name"
      />
    </UDropdownMenu>

    <div class="flex items-center">
      <UTooltip
        :text="syncTooltipText"
        :delay-duration="0"
      >
        <UButton
          icon="i-lucide-arrow-left-right"
          variant="ghost"
          :color="preferences.syncEditorAndRoute ? 'info' : 'neutral'"
          :class="!preferences.syncEditorAndRoute && 'opacity-50'"
          @click="updatePreference('syncEditorAndRoute', !preferences.syncEditorAndRoute)"
        />
      </UTooltip>
      <UTooltip
        v-if="host.meta.ai.enabled"
        :text="aiCompletionTooltipText"
        :delay-duration="0"
      >
        <UButton
          icon="i-lucide-sparkles"
          variant="ghost"
          :color="preferences.enableAICompletion ? 'info' : 'neutral'"
          :class="!preferences.enableAICompletion && 'opacity-50'"
          @click="updatePreference('enableAICompletion', !preferences.enableAICompletion)"
        />
      </UTooltip>
      <UButton
        icon="i-lucide-panel-left-close"
        variant="ghost"
        color="neutral"
        @click="closeStudio"
      />
    </div>
  </div>
</template>
