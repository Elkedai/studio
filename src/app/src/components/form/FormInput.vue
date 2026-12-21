<script setup lang="ts">
import type { FormItem, FormTree } from '../../types'
import type { PropType } from 'vue'
import { computed, nextTick, ref, watch } from 'vue'
import { formItemInputLabel, applyValueById, focusImageItem } from '../../utils/form'
import { useStudio } from '../../composables/useStudio'
import FormFocusPicker from './FormFocusPicker.vue'

const props = defineProps({
  formItem: {
    type: Object as PropType<FormItem>,
    required: true,
  },
})

const form = defineModel({ type: Object as PropType<FormTree>, default: () => ({}) })

const displayLabel = computed(() => formItemInputLabel(props.formItem))

// Initialize model value
const model = ref(computeValue(props.formItem))

// Elkedai: a list with a maximum shows "1 / 2" in the label row (design system "Knoppen 1 / 2").
const limitCount = computed(() => {
  if (props.formItem.type !== 'array' || props.formItem.maxItems === undefined) return undefined
  return `${Array.isArray(model.value) ? model.value.length : 0} / ${props.formItem.maxItems}`
})

// Sync changes back to parent form
watch(model, (newValue) => {
  if (newValue === props.formItem.value) {
    return
  }

  form.value = applyValueById(form.value, props.formItem.id, newValue)
}, { deep: true })

// Watch for external form item changes
watch(() => props.formItem, (newFormItem) => {
  model.value = computeValue(newFormItem)
}, { deep: true })

// Elkedai fork: focus point picker under `<name>Focus` fields that have an image field `<name>` (studio.elkedai.focusPoint).
const { host } = useStudio()
const focusOption = host.meta.elkedai?.focusPoint
const focusSuffix = focusOption ? (typeof focusOption === 'object' && focusOption.suffix) || 'Focus' : ''
const focusImage = computed(() => {
  if (!focusSuffix) return null
  const image = focusImageItem(form.value, props.formItem, focusSuffix)
  return image ? (typeof image.value === 'string' ? image.value.trim() : '') : null
})
const focusPickerOpen = ref(false)
const focusButton = ref<{ $el: HTMLElement } | null>(null)
// The picker is full screen: render it at the top of Studio's shadow root, outside the (transformed) popover,
// where position: fixed would be relative to the popover.
const focusPickerTarget = ref<HTMLElement | null>(null)

function openFocusPicker() {
  const root = focusButton.value?.$el.getRootNode()
  // (:scope does not match in a shadow root: take its first element child.)
  focusPickerTarget.value = root instanceof ShadowRoot ? [...root.children].find((el): el is HTMLElement => el instanceof HTMLDivElement) ?? null : document.body
  focusPickerOpen.value = true
}

async function closeFocusPicker(value: string | null) {
  focusPickerOpen.value = false
  if (value !== null) model.value = value
  await nextTick()
  focusButton.value?.$el.focus()
}

function computeValue(formItem: FormItem): unknown {
  const value = formItem.value

  switch (formItem.type) {
    case 'string':
    case 'date':
    case 'datetime':
    case 'icon':
    case 'media':
    case 'file':
    case 'textarea':
    case 'link':
      return typeof value === 'string' ? value : ''
    case 'boolean':
      return typeof value === 'boolean' ? value : false
    case 'number':
      return typeof value === 'number' ? value : 0
    case 'array':
      return Array.isArray(value) ? value : []
    case 'object':
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    default:
      return value ?? null
  }
}
</script>

<template>
  <StField
    :name="formItem.id"
    :label="displayLabel"
    :hint="formItem.description"
    :tooltip="formItem.tooltip"
    :count="limitCount"
    :class="{ 'st-field--switch': formItem.type === 'boolean' }"
  >
    <InputWrapper
      v-model="model"
      :form-item="formItem"
      :level="1"
    />
    <template v-if="focusImage !== null">
      <UButton
        ref="focusButton"
        class="justify-self-start"
        size="md"
        color="neutral"
        variant="outline"
        label="Focuspunt kiezen"
        :disabled="!focusImage"
        :title="focusImage ? undefined : 'Kies eerst een afbeelding'"
        @click="openFocusPicker"
      />
      <Teleport
        v-if="focusPickerOpen && focusImage && focusPickerTarget"
        :to="focusPickerTarget"
      >
        <FormFocusPicker
          :image="focusImage"
          :focus="typeof model === 'string' ? model : ''"
          @done="closeFocusPicker"
          @cancel="closeFocusPicker(null)"
        />
      </Teleport>
    </template>
  </StField>
</template>
