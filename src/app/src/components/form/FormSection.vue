<script lang="ts" setup>
import type { FormItem, FormTree } from '../../types'
import type { PropType } from 'vue'
import { computed } from 'vue'

const props = defineProps({
  formItem: {
    type: Object as PropType<FormItem>,
    required: true,
  },
})

const form = defineModel({ type: Object as PropType<FormTree>, default: () => ({}) })

const visibleChildren = computed(() => {
  if (!props.formItem.children) return []
  return Object.keys(props.formItem.children).filter(key => !props.formItem.children![key].hidden)
})

const sectionLabel = computed(() => {
  const custom = props.formItem.label?.trim()
  if (custom) {
    return custom
  }

  return props.formItem.title
})
</script>

<template>
  <StCard
    v-if="formItem.children"
    :title="sectionLabel"
    :badge="visibleChildren.length > 0 ? $t('studio.form.section.propertyCount', visibleChildren.length) : undefined"
    default-open
  >
    <div class="st-fields">
      <FormSection
        v-for="childKey in visibleChildren"
        :key="formItem.children[childKey].id"
        v-model="form"
        :form-item="formItem.children[childKey]"
      />
    </div>
  </StCard>

  <FormInput
    v-else
    v-model="form"
    :form-item="formItem"
  />
</template>
