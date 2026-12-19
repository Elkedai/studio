import type { ComputedRef } from 'vue'
import { computed, inject, provide } from 'vue'
import { formFieldInjectionKey } from '@nuxt/ui/composables/useFormField'

/**
 * Elkedai fork: InputLink inside a UFormField. Nuxt UI sets the input's aria-describedby from the surrounding
 * UFormField (`<ariaId>-error|hint|description|help`) and that wins over ours, so the link summary is announced
 * through the field's unused hint id (merged with the field's own description/error). Outside a form field
 * `viaFieldHint` is false and the caller sets aria-describedby itself.
 */
export function useLinkFormField(hasSummary: () => boolean) {
  const formField = inject(formFieldInjectionKey, undefined)
  const viaFieldHint = computed(() => Boolean(formField?.value) && !formField?.value?.hint)
  // Only re-provide inside a UFormField: Nuxt UI inputs read `formField.value.*` unguarded once anything is
  // provided, so an empty context crashes them (TipTap link popover).
  if (formField?.value) {
    provide(formFieldInjectionKey, computed(() => formField.value && viaFieldHint.value && hasSummary()
      ? { ...formField.value, hint: 'link-summary' }
      : formField.value) as ComputedRef<NonNullable<typeof formField>['value']>)
  }
  return { formField, viaFieldHint }
}
