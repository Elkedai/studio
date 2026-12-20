<script setup lang="ts">
import { ref, useId } from 'vue'

/**
 * Password input with a show/hide toggle. The button's label says what it does ("Toon/Verberg wachtwoord"); no
 * aria-pressed on top, a screen reader would read it double. `describedby`: id of the error or help text.
 */
defineProps<{
  label: string
  autocomplete: 'current-password' | 'new-password'
  invalid?: boolean
  describedby?: string
}>()
const model = defineModel<string>({ required: true })
const id = useId()
const visible = ref(false)
</script>

<template>
  <div class="sa-field">
    <label
      class="sa-label"
      :for="id"
    >{{ label }}</label>
    <div class="sa-password">
      <input
        :id="id"
        v-model="model"
        class="sa-input"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedby"
        required
        spellcheck="false"
        autocapitalize="off"
      >
      <button
        type="button"
        class="sa-toggle"
        :aria-controls="id"
        @click="visible = !visible"
      >
        {{ visible ? 'Verberg' : 'Toon' }}<span class="sa-visually-hidden"> wachtwoord</span>
      </button>
    </div>
  </div>
</template>
