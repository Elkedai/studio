<script setup lang="ts">
/**
 * Elkedai fork: one field anatomy (design system `.f`): label, control, hint or error, 6px apart (st.css).
 * Built on UFormField so the label `for`, the input id and aria-describedby keep working. The hint is
 * UFormField's `help` (below the control, `<id>-help`); UFormField's own `hint` slot stays unused, because
 * InputLink announces its page summary through the free `<id>-hint` id (useLinkFormField).
 * The `<label>` holds only the label text (its accessible name = the label); "optional", the tooltip button
 * and the count sit next to it in UFormField's description slot (not referenced by aria-describedby: the
 * `description` prop stays unset).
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
    :label="label"
    :help="error ? undefined : hint"
    :error="error || false"
    class="st-field"
    :ui="{ wrapper: 'st-label-row', label: 'st-label', description: 'st-label-extra', help: 'st-hint', error: 'st-error' }"
  >
    <template
      v-if="optional || tooltip || count"
      #description
    >
      <span
        v-if="optional"
        class="st-label-opt"
      >{{ $t('studio.form.optional') }}</span>
      <UTooltip
        v-if="tooltip"
        :text="tooltip"
      >
        <button
          type="button"
          class="st-label-tip"
          :aria-label="$t('studio.form.tooltip', { label })"
        >
          <UIcon name="i-lucide-circle-help" />
        </button>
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
