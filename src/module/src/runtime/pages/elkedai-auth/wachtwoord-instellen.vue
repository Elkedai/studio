<script setup lang="ts">
import { navigateTo, nextTick, onMounted, ref, useRuntimeConfig, useSeoMeta } from '#imports'
import { authPaths } from '../../auth/paths'
import AuthLayout from './AuthLayout.vue'
import AuthPasswordField from './AuthPasswordField.vue'

const paths = authPaths((useRuntimeConfig().public.studio as { route: string }).route)
useSeoMeta({ title: 'Wachtwoord instellen' })

// The token arrives after `#` (never sent to the server). Read it once, then take it out of the address bar and
// history, so it does not linger on a shared computer.
const token = ref('')
const ready = ref(false)
onMounted(() => {
  token.value = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
  if (window.location.hash) history.replaceState(history.state, '', window.location.pathname)
  ready.value = true
})

const password = ref('')
const error = ref('')
const busy = ref(false)
const errorEl = ref<HTMLElement>()

async function submit() {
  error.value = ''
  busy.value = true
  try {
    const result = await $fetch<{ redirect: string }>('/api/auth/password', {
      method: 'POST',
      body: { token: token.value, password: password.value },
    })
    // Full page load, so Studio starts with the new session.
    await navigateTo(result.redirect, { external: true })
  }
  catch (e) {
    error.value = (e as { data?: { data?: { message?: string } } }).data?.data?.message ?? 'Opslaan is niet gelukt. Probeer het opnieuw.'
    busy.value = false
    await nextTick()
    errorEl.value?.focus()
  }
}
</script>

<template>
  <AuthLayout>
    <h1 class="sa-title">
      Wachtwoord instellen
    </h1>
    <template v-if="!ready" />
    <template v-else-if="token">
      <form
        class="sa-form"
        novalidate
        @submit.prevent="submit"
      >
        <p
          v-if="error"
          id="password-error"
          ref="errorEl"
          class="sa-summary"
          role="alert"
          tabindex="-1"
        >
          {{ error }}
        </p>
        <AuthPasswordField
          v-model="password"
          label="Nieuw wachtwoord"
          autocomplete="new-password"
          :invalid="Boolean(error)"
          :describedby="error ? 'password-error password-help' : 'password-help'"
        />
        <p
          id="password-help"
          class="sa-help"
        >
          Minimaal 12 tekens. Een zin van een paar woorden is sterk en makkelijk te onthouden.
        </p>
        <button
          class="sa-submit"
          type="submit"
          :disabled="busy"
        >
          {{ busy ? 'Bezig met opslaan…' : 'Opslaan en inloggen' }}
        </button>
      </form>
    </template>
    <p
      v-else
      class="sa-notice"
      role="status"
    >
      Deze link is niet compleet. Open de link uit de e-mail opnieuw, of vraag een nieuwe aan.
    </p>
    <p class="sa-links">
      <NuxtLink :to="paths.forgot">Nieuwe link aanvragen</NuxtLink>
    </p>
  </AuthLayout>
</template>
