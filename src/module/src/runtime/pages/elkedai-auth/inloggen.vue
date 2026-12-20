<script setup lang="ts">
import { computed, navigateTo, nextTick, ref, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import { safeRedirect } from '../../auth/origin'
import { authPaths } from '../../auth/paths'
import AuthLayout from './AuthLayout.vue'
import AuthPasswordField from './AuthPasswordField.vue'

const paths = authPaths((useRuntimeConfig().public.studio as { route: string }).route)
useSeoMeta({ title: 'Inloggen' })

const route = useRoute()
const redirect = computed(() => safeRedirect(route.query.redirect))

/** Step 1: e-mail + password. Step 2: the 6-digit code from the e-mail. */
const step = ref<'password' | 'code'>('password')
const email = ref('')
const password = ref('')
const code = ref('')
const error = ref('')
const busy = ref(false)
const errorEl = ref<HTMLElement>()
const codeHeading = ref<HTMLElement>()
// Local development only: the code is always 123456 (a production build never shows or accepts this).
const devCode = import.meta.dev

const messageOf = (e: unknown, fallback: string) => (e as { data?: { data?: { message?: string } } }).data?.data?.message ?? fallback

async function showError(message: string) {
  error.value = message
  busy.value = false
  await nextTick()
  errorEl.value?.focus()
}

async function submitPassword() {
  error.value = ''
  busy.value = true
  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { email: email.value, password: password.value, redirect: redirect.value },
    })
    password.value = ''
    step.value = 'code'
    busy.value = false
    await nextTick()
    codeHeading.value?.focus()
  }
  catch (e) {
    await showError(messageOf(e, 'Inloggen is niet gelukt. Probeer het opnieuw.'))
  }
}

async function submitCode() {
  error.value = ''
  busy.value = true
  try {
    const result = await $fetch<{ redirect: string }>('/api/auth/code', { method: 'POST', body: { code: code.value } })
    await navigateTo(result.redirect, { external: true })
  }
  catch (e) {
    const status = (e as { status?: number }).status
    code.value = ''
    // Expired or too many wrong codes: back to step 1 for a fresh code.
    if (status === 400) step.value = 'password'
    await showError(messageOf(e, 'Inloggen is niet gelukt. Probeer het opnieuw.'))
  }
}

function startOver() {
  step.value = 'password'
  code.value = ''
  error.value = ''
}
</script>

<template>
  <AuthLayout>
    <template v-if="step === 'password'">
      <h1 class="sa-title">
        Inloggen
      </h1>
      <form
        class="sa-form"
        novalidate
        @submit.prevent="submitPassword"
      >
        <p
          v-if="error"
          id="login-error"
          ref="errorEl"
          class="sa-summary"
          role="alert"
          tabindex="-1"
        >
          {{ error }}
        </p>
        <div class="sa-field">
          <label
            class="sa-label"
            for="login-email"
          >E-mailadres</label>
          <input
            id="login-email"
            v-model="email"
            class="sa-input"
            type="email"
            autocomplete="username"
            required
            :aria-invalid="error ? true : undefined"
            :aria-describedby="error ? 'login-error' : undefined"
          >
        </div>
        <AuthPasswordField
          v-model="password"
          label="Wachtwoord"
          autocomplete="current-password"
          :invalid="Boolean(error)"
          :describedby="error ? 'login-error' : undefined"
        />
        <button
          class="sa-submit"
          type="submit"
          :disabled="busy"
        >
          {{ busy ? 'Bezig met inloggen…' : 'Inloggen' }}
        </button>
      </form>
      <p class="sa-links">
        <NuxtLink :to="paths.forgot">Wachtwoord vergeten?</NuxtLink>
      </p>
    </template>

    <template v-else>
      <h1
        ref="codeHeading"
        class="sa-title"
        tabindex="-1"
      >
        Vul je inlogcode in
      </h1>
      <p class="sa-intro">
        We hebben een code van 6 cijfers gestuurd naar {{ email }}. De code is 10 minuten geldig.
      </p>
      <form
        class="sa-form"
        novalidate
        @submit.prevent="submitCode"
      >
        <p
          v-if="error"
          id="code-error"
          ref="errorEl"
          class="sa-summary"
          role="alert"
          tabindex="-1"
        >
          {{ error }}
        </p>
        <div class="sa-field">
          <label
            class="sa-label"
            for="login-code"
          >Code uit de e-mail</label>
          <input
            id="login-code"
            v-model="code"
            class="sa-input sa-code"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            pattern="[0-9]*"
            maxlength="6"
            required
            :aria-invalid="error ? true : undefined"
            :aria-describedby="error ? 'code-error code-help' : 'code-help'"
          >
          <p
            id="code-help"
            class="sa-help"
          >
            Geen e-mail ontvangen? Kijk in je spamfolder of log opnieuw in voor een nieuwe code.
            <template v-if="devCode">
              Lokaal is de code altijd 123456.
            </template>
          </p>
        </div>
        <button
          class="sa-submit"
          type="submit"
          :disabled="busy"
        >
          {{ busy ? 'Bezig met controleren…' : 'Inloggen' }}
        </button>
      </form>
      <p class="sa-links">
        <button
          type="button"
          class="sa-link-button"
          @click="startOver"
        >
          Opnieuw inloggen
        </button>
      </p>
    </template>
  </AuthLayout>
</template>
