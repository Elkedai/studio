<script setup lang="ts">
import { computed } from 'vue'
import type { FormTree } from '../../types'
import type { PropType } from 'vue'
import type { Draft07 } from '@nuxt/content'
import { useI18n } from 'vue-i18n'
import { buildFormTreeFromSchema, applyValuesToFormTree, getUpdatedTreeItem, pickFormItems, withFallbackPlaceholders } from '../../utils/form'
import { applyValueByPath } from '../../utils/object'

const props = defineProps({
  collectionName: {
    type: String,
    required: true,
  },
  schema: {
    type: Object as PropType<Draft07>,
    required: true,
  },
  // Top-level keys to show, in this order; unset shows all.
  fields: {
    type: Array as PropType<string[]>,
    default: undefined,
  },
})

const model = defineModel<Record<string, unknown>>({ required: true })

const formTree = computed<FormTree>(() => {
  return buildFormTreeFromSchema(props.collectionName, props.schema)
})

const formTreeWithValues = computed({
  get: () => {
    if (!model.value || !formTree.value) {
      return null
    }

    return applyValuesToFormTree(formTree.value, { [props.collectionName]: model.value })
  },
  set: (newFormTree) => {
    const updatedItem = getUpdatedTreeItem(formTreeWithValues.value!, newFormTree!)
    if (!updatedItem) {
      return
    }

    // Strip the collection name from the id ("#authors/title" → "title"
    const pathSegments = updatedItem.id.split('/')
    pathSegments.shift()
    const jsonContentCopy = JSON.parse(JSON.stringify(model.value))
    model.value = applyValueByPath(jsonContentCopy, pathSegments.join('/'), updatedItem.value)
  },
})

const { t } = useI18n()
// Elkedai: a field with `fallback` shows "Empty = <value of that field>" as its placeholder.
const visibleItems = computed(() => withFallbackPlaceholders(
  pickFormItems(formTreeWithValues.value?.[props.collectionName]?.children, props.fields),
  model.value,
  value => t('studio.form.fallback', { value }),
))
</script>

<template>
  <!-- Elkedai: one stack, fields and groups 16px apart (st.css). -->
  <div
    v-if="formTreeWithValues"
    class="st-fields"
  >
    <FormSection
      v-for="formItem in visibleItems"
      :key="formItem.id"
      v-model="formTreeWithValues"
      :form-item="formItem"
    />
  </div>
</template>
