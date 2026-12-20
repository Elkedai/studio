<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue'
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import { AccountError, useElkedaiAccount, type ElkedaiAccount } from '../composables/useElkedaiAccount'

// Elkedai fork: Gebruikers → Mijn account (nav action `{ type: 'account' }`). Every role: own name, own password
// (with the current one), and logging out other devices. The site stores it (studio.elkedai.account.endpoint).
const { account, loadError, load, rename, changePassword, logoutOthers } = useElkedaiAccount()

const ROLE_LABELS: Record<ElkedaiAccount['role'], string> = { superadmin: 'Beheerder (Elkedai)', admin: 'Beheerder', editor: 'Redacteur' }

const status = ref('')
const statusEl = ref<HTMLElement>()
async function announce(message: string) {
  status.value = message
  await nextTick()
  statusEl.value?.focus()
}

// Name
const name = ref('')
const nameError = ref('')
const nameBusy = ref(false)
async function submitName() {
  nameError.value = ''
  nameBusy.value = true
  try {
    await rename(name.value)
    name.value = account.value?.name ?? name.value
    await announce('Je naam is opgeslagen.')
  }
  catch (error) {
    nameError.value = (error as Error).message
  }
  nameBusy.value = false
}

// Password
const passwords = reactive({ current: '', password: '', repeat: '' })
const passwordErrors = reactive({ current: '', password: '', repeat: '' })
const passwordBusy = ref(false)
async function submitPassword() {
  Object.assign(passwordErrors, { current: '', password: '', repeat: '' })
  if (!passwords.current) passwordErrors.current = 'Vul je huidige wachtwoord in.'
  if (!passwords.password) passwordErrors.password = 'Vul een nieuw wachtwoord in.'
  else if (passwords.password !== passwords.repeat) passwordErrors.repeat = 'De wachtwoorden zijn niet gelijk.'
  if (passwordErrors.current || passwordErrors.password || passwordErrors.repeat) return

  passwordBusy.value = true
  try {
    await changePassword(passwords.current, passwords.password)
    Object.assign(passwords, { current: '', password: '', repeat: '' })
    await announce('Je wachtwoord is gewijzigd. Op je andere apparaten ben je uitgelogd; je krijgt hierover een e-mail.')
  }
  catch (error) {
    const field = error instanceof AccountError ? error.field : undefined
    if (field === 'current' || field === 'password') passwordErrors[field] = (error as Error).message
    else await announce((error as Error).message)
  }
  passwordBusy.value = false
}

// Other devices
const logoutBusy = ref(false)
async function onLogoutOthers() {
  logoutBusy.value = true
  try {
    await logoutOthers()
    await announce('Je bent uitgelogd op al je andere apparaten. Hier blijf je ingelogd.')
  }
  catch (error) {
    await announce((error as Error).message)
  }
  logoutBusy.value = false
}

onMounted(async () => {
  await load()
  name.value = account.value?.name ?? ''
})
</script>

<template>
  <div class="h-full flex flex-col">
    <ShellCrumbRow>
      <span class="text-sm font-medium text-highlighted px-1">Mijn account</span>
    </ShellCrumbRow>

    <div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-6 max-w-xl">
      <div>
        <h2 class="text-base font-semibold text-highlighted">
          Mijn account
        </h2>
        <p
          v-if="account"
          class="text-sm text-muted"
        >
          {{ account.email }} · {{ ROLE_LABELS[account.role] }}
        </p>
      </div>

      <p
        v-if="status"
        ref="statusEl"
        role="status"
        tabindex="-1"
        class="text-sm rounded-md border border-default bg-muted px-3 py-2 text-highlighted"
      >
        {{ status }}
      </p>

      <p
        v-if="loadError"
        role="alert"
        class="text-sm text-error"
      >
        {{ loadError }}
      </p>

      <template v-else-if="account">
        <section aria-labelledby="elk-account-name">
          <h3
            id="elk-account-name"
            class="text-sm font-semibold text-highlighted mb-2"
          >
            Naam
          </h3>
          <form
            class="flex flex-col gap-3"
            novalidate
            @submit.prevent="submitName"
          >
            <UFormField
              label="Je naam"
              description="Zichtbaar bij Gebruikers en Activiteit."
              :error="nameError || undefined"
              required
            >
              <UInput
                v-model="name"
                autocomplete="name"
                maxlength="100"
                class="w-full"
              />
            </UFormField>
            <div>
              <UButton
                type="submit"
                label="Naam opslaan"
                :loading="nameBusy"
              />
            </div>
          </form>
        </section>

        <section aria-labelledby="elk-account-password">
          <h3
            id="elk-account-password"
            class="text-sm font-semibold text-highlighted mb-2"
          >
            Wachtwoord wijzigen
          </h3>
          <form
            class="flex flex-col gap-3"
            novalidate
            @submit.prevent="submitPassword"
          >
            <!-- For password managers: the account the new password belongs to. -->
            <input
              type="email"
              name="username"
              autocomplete="username"
              :value="account.email"
              class="sr-only"
              tabindex="-1"
              aria-hidden="true"
              readonly
            >
            <UFormField
              label="Huidig wachtwoord"
              :error="passwordErrors.current || undefined"
              required
            >
              <UInput
                v-model="passwords.current"
                type="password"
                autocomplete="current-password"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Nieuw wachtwoord"
              description="Minimaal 12 tekens. Een zin van een paar woorden werkt goed."
              :error="passwordErrors.password || undefined"
              required
            >
              <UInput
                v-model="passwords.password"
                type="password"
                autocomplete="new-password"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Herhaal nieuw wachtwoord"
              :error="passwordErrors.repeat || undefined"
              required
            >
              <UInput
                v-model="passwords.repeat"
                type="password"
                autocomplete="new-password"
                class="w-full"
              />
            </UFormField>
            <div>
              <UButton
                type="submit"
                label="Wachtwoord wijzigen"
                :loading="passwordBusy"
              />
            </div>
          </form>
        </section>

        <section aria-labelledby="elk-account-devices">
          <h3
            id="elk-account-devices"
            class="text-sm font-semibold text-highlighted mb-1"
          >
            Andere apparaten
          </h3>
          <p class="text-sm text-muted mb-3">
            Ben je ergens ingelogd gebleven, bijvoorbeeld op een gedeelde computer? Log daar op afstand uit. Op dit
            apparaat blijf je ingelogd.
          </p>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-log-out"
            label="Uitloggen op andere apparaten"
            :loading="logoutBusy"
            @click="onLogoutOthers"
          />
        </section>
      </template>

      <p
        v-else
        class="text-sm text-muted"
      >
        Gegevens laden…
      </p>
    </div>
  </div>
</template>
