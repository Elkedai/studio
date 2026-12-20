<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useRuntimeConfig, useSeoMeta } from '#imports'
import { authPaths } from '../../auth/paths'
import AuthLayout from './AuthLayout.vue'
import { loadTurnstile } from './turnstile'

const paths = authPaths((useRuntimeConfig().public.studio as { route: string }).route)
useSeoMeta({ title: 'Wachtwoord vergeten' })

const email = ref('')
const error = ref('')
const sent = ref('')
const busy = ref(false)
const messageEl = ref<HTMLElement>()

// Spam check (Cloudflare Turnstile), unless the site turned it off (`elkedai.auth.turnstile: false`).
const runtimePublic = useRuntimeConfig().public as { turnstile?: { siteKey?: string }, studio: { elkedai?: { auth?: { turnstile?: boolean } } } }
const siteKey = runtimePublic.turnstile?.siteKey
const turnstileOn = runtimePublic.studio.elkedai?.auth?.turnstile !== false
const turnstileEl = ref<HTMLElement>()
let widgetId: string | undefined
let token = ''

onMounted(async () => {
  if (!turnstileOn || !turnstileEl.value) return
  if (!siteKey) {
    error.value = 'De spamcontrole is niet ingesteld; aanvragen is nu niet mogelijk.'
    return
  }
  try {
    const turnstile = await loadTurnstile()
    widgetId = turnstile.render(turnstileEl.value, {
      'sitekey': siteKey,
      'language': 'nl',
      'callback': (t: string) => { token = t },
      'expired-callback': () => { token = '' },
      'error-callback': () => { token = '' },
    })
  }
  catch {
    error.value = 'De spamcontrole kon niet laden. Controleer je verbinding of adblocker en herlaad de pagina.'
  }
})

onBeforeUnmount(() => {
  if (widgetId) window.turnstile?.remove(widgetId)
})

async function focusMessage() {
  await nextTick()
  messageEl.value?.focus()
}

async function submit() {
  error.value = ''
  if (turnstileOn && !token) {
    error.value = 'Wacht tot de spamcontrole klaar is en probeer het opnieuw.'
    return focusMessage()
  }
  busy.value = true
  try {
    const result = await $fetch<{ message: string }>('/api/auth/forgot', {
      method: 'POST',
      body: { email: email.value, turnstileToken: token },
    })
    sent.value = result.message
  }
  catch (e) {
    error.value = (e as { data?: { data?: { message?: string } } }).data?.data?.message ?? 'Aanvragen is niet gelukt. Probeer het opnieuw.'
    if (widgetId) window.turnstile?.reset(widgetId)
    token = ''
  }
  busy.value = false
  focusMessage()
}
</script>

<template>
  <AuthLayout>
    <h1 class="sa-title">
      Wachtwoord vergeten
    </h1>
    <p
      v-if="sent"
      ref="messageEl"
      class="sa-notice"
      role="status"
      tabindex="-1"
    >
      {{ sent }}
    </p>
    <template v-else>
      <p class="sa-intro">
        Vul je e-mailadres in. Je krijgt een link om een nieuw wachtwoord te kiezen.
      </p>
      <form
        class="sa-form"
        novalidate
        @submit.prevent="submit"
      >
        <p
          v-if="error"
          id="forgot-error"
          ref="messageEl"
          class="sa-summary"
          role="alert"
          tabindex="-1"
        >
          {{ error }}
        </p>
        <div class="sa-field">
          <label
            class="sa-label"
            for="forgot-email"
          >E-mailadres</label>
          <input
            id="forgot-email"
            v-model="email"
            class="sa-input"
            type="email"
            autocomplete="username"
            required
            :aria-invalid="error ? true : undefined"
            :aria-describedby="error ? 'forgot-error' : undefined"
          >
        </div>
        <div
          v-if="turnstileOn"
          ref="turnstileEl"
          class="sa-turnstile"
        />
        <button
          class="sa-submit"
          type="submit"
          :disabled="busy"
        >
          {{ busy ? 'Bezig…' : 'Link aanvragen' }}
        </button>
      </form>
    </template>
    <p class="sa-links">
      <NuxtLink :to="paths.login">Terug naar inloggen</NuxtLink>
    </p>
  </AuthLayout>
</template>
