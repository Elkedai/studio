<script setup lang="ts">
/**
 * Elkedai fork: one field anatomy (design system `.f`): label, control, hint or error, 6px apart (st.css).
 * Built on UFormField so the label `for`, the input id and aria-describedby keep working. The hint is
 * UFormField's `help` (below the control, `<id>-help`); UFormField's own `hint` slot stays unused, because
 * InputLink announces its page summary through the free `<id>-hint` id (useLinkFormField).
 */
defineProps<{
  label: string
  hint?: string
  tooltip?: string
  optional?: boolean
  count?: string
  error?: string
  name?: string
}>()
</script>

<template>
  <UFormField
    :name="name"
    :help="error ? undefined : hint"
    :error="error || false"
    class="st-field"
    :ui="{ label: 'st-label', help: 'st-hint', error: 'st-error' }"
  >
    <template #label>
      <span class="st-label-text">{{ label }}</span>
      <span
        v-if="optional"
        class="st-label-opt"
      >{{ $t('studio.form.optional') }}</span>
      <UTooltip
        v-if="tooltip"
        :text="tooltip"
      >
        <UIcon
          name="i-lucide-circle-help"
          class="st-label-tip"
        />
      </UTooltip>
      <span
        v-if="count"
        class="st-label-count"
      >{{ count }}</span>
    </template>
    <slot />
    <template
      v-if="error"
      #error
    >
      <UIcon
        name="i-lucide-circle-alert"
        class="st-error-icon"
      />
      <span>{{ error }}</span>
    </template>
  </UFormField>
</template>
