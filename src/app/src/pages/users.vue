<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue'
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import { useElkedaiUsers, type ElkedaiUserRow } from '../composables/useElkedaiUsers'

// Elkedai fork: Tools → Gebruikers (nav action `{ type: 'users' }`). Admins invite, re-invite and remove the people
// who may log in; the site stores them and sends the mails (studio.elkedai.users.endpoint).
const { users, me, loading, loadError, load, invite, resend, remove } = useElkedaiUsers()

const ROLE_LABELS: Record<ElkedaiUserRow['role'], string> = { admin: 'Beheerder', editor: 'Redacteur' }
const ROLE_ITEMS = [
  { label: 'Redacteur — bewerkt content', value: 'editor' },
  { label: 'Beheerder — bewerkt content en beheert gebruikers', value: 'admin' },
]

const status = ref('')
const statusEl = ref<HTMLElement>()

async function announce(message: string) {
  status.value = message
  await nextTick()
  statusEl.value?.focus()
}

// Invite dialog
const inviteOpen = ref(false)
const inviteBusy = ref(false)
const inviteError = ref('')
const form = reactive({ email: '', name: '', role: 'editor' as ElkedaiUserRow['role'] })

function openInvite() {
  Object.assign(form, { email: '', name: '', role: 'editor' })
  inviteError.value = ''
  inviteOpen.value = true
}

async function submitInvite() {
  inviteError.value = ''
  inviteBusy.value = true
  try {
    await invite({ ...form })
    inviteOpen.value = false
    await announce(`Uitnodiging verstuurd naar ${form.email.trim().toLowerCase()}.`)
  }
  catch (error) {
    inviteError.value = (error as Error).message
  }
  inviteBusy.value = false
}

// Row actions
const busyEmail = ref('')
const removeTarget = ref<ElkedaiUserRow | null>(null)

async function onResend(user: ElkedaiUserRow) {
  busyEmail.value = user.email
  try {
    await resend(user.email)
    await announce(`Nieuwe uitnodiging verstuurd naar ${user.email}.`)
  }
  catch (error) {
    await announce((error as Error).message)
  }
  busyEmail.value = ''
}

async function confirmRemove() {
  const user = removeTarget.value
  if (!user) return
  busyEmail.value = user.email
  try {
    await remove(user.email)
    removeTarget.value = null
    await announce(`${user.name || user.email} is verwijderd en kan niet meer inloggen.`)
  }
  catch (error) {
    removeTarget.value = null
    await announce((error as Error).message)
  }
  busyEmail.value = ''
}

onMounted(load)
</script>

<template>
  <div class="h-full flex flex-col">
    <ShellCrumbRow>
      <span class="text-sm font-medium text-highlighted px-1">Gebruikers</span>
    </ShellCrumbRow>

    <div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted">
            Gebruikers
          </h2>
          <p class="text-sm text-muted">
            Wie kan inloggen om de website te bewerken. Nieuwe gebruikers kiezen zelf een wachtwoord via de uitnodiging.
          </p>
        </div>
        <UButton
          icon="i-lucide-user-plus"
          label="Uitnodigen"
          class="shrink-0"
          @click="openInvite"
        />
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
      <p
        v-else-if="loading && !users.length"
        class="text-sm text-muted"
      >
        Gebruikers laden…
      </p>
      <p
        v-else-if="!users.length"
        class="text-sm text-muted"
      >
        Nog geen gebruikers. Nodig iemand uit.
      </p>

      <table
        v-else
        class="w-full text-sm border-collapse"
      >
        <caption class="sr-only">
          Gebruikers met hun rol en status
        </caption>
        <thead>
          <tr class="text-left text-muted border-b border-default">
            <th
              scope="col"
              class="py-2 pr-3 font-medium"
            >
              Naam
            </th>
            <th
              scope="col"
              class="py-2 pr-3 font-medium"
            >
              Rol
            </th>
            <th
              scope="col"
              class="py-2 pr-3 font-medium"
            >
              Status
            </th>
            <th
              scope="col"
              class="py-2 font-medium"
            >
              <span class="sr-only">Acties</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="user in users"
            :key="user.email"
            class="border-b border-default align-top"
          >
            <td class="py-2 pr-3">
              <div class="font-medium text-highlighted">
                {{ user.name || user.email }}<span
                  v-if="user.email === me"
                  class="text-muted font-normal"
                > (jij)</span>
              </div>
              <div
                v-if="user.name"
                class="text-muted break-all"
              >
                {{ user.email }}
              </div>
            </td>
            <td class="py-2 pr-3">
              {{ ROLE_LABELS[user.role] }}
            </td>
            <td class="py-2 pr-3">
              <UBadge
                :label="user.status === 'active' ? 'Actief' : 'Uitgenodigd'"
                :icon="user.status === 'active' ? 'i-lucide-check' : 'i-lucide-mail'"
                :color="user.status === 'active' ? 'success' : 'neutral'"
                variant="subtle"
              />
            </td>
            <td class="py-2">
              <div class="flex justify-end gap-1">
                <UButton
                  v-if="user.status === 'invited'"
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-send"
                  :loading="busyEmail === user.email"
                  :aria-label="`Uitnodiging opnieuw sturen naar ${user.email}`"
                  label="Opnieuw sturen"
                  @click="onResend(user)"
                />
                <UButton
                  v-if="user.email !== me"
                  size="sm"
                  color="error"
                  variant="ghost"
                  icon="i-lucide-trash-2"
                  :aria-label="`${user.name || user.email} verwijderen`"
                  @click="removeTarget = user"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UModal
      v-model:open="inviteOpen"
      title="Gebruiker uitnodigen"
      description="De gebruiker krijgt een e-mail met een link (7 dagen geldig) om een wachtwoord te kiezen."
    >
      <template #body>
        <form
          id="elk-invite-form"
          class="flex flex-col gap-4"
          novalidate
          @submit.prevent="submitInvite"
        >
          <p
            v-if="inviteError"
            id="elk-invite-error"
            role="alert"
            class="text-sm text-error"
          >
            {{ inviteError }}
          </p>
          <UFormField
            label="E-mailadres"
            required
          >
            <UInput
              v-model="form.email"
              type="email"
              autocomplete="off"
              class="w-full"
              :aria-invalid="inviteError ? true : undefined"
              :aria-describedby="inviteError ? 'elk-invite-error' : undefined"
            />
          </UFormField>
          <UFormField label="Naam">
            <UInput
              v-model="form.name"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Rol">
            <USelect
              v-model="form.role"
              :items="ROLE_ITEMS"
              class="w-full"
            />
          </UFormField>
        </form>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="ghost"
            label="Annuleren"
            @click="inviteOpen = false"
          />
          <UButton
            type="submit"
            form="elk-invite-form"
            icon="i-lucide-send"
            label="Uitnodiging versturen"
            :loading="inviteBusy"
          />
        </div>
      </template>
    </UModal>

    <UModal
      :open="!!removeTarget"
      title="Gebruiker verwijderen?"
      :description="removeTarget ? `${removeTarget.name || removeTarget.email} kan daarna niet meer inloggen. Een Studio dat bij die persoon al openstaat, werkt tot de pagina herlaadt.` : ''"
      @update:open="(value: boolean) => !value && (removeTarget = null)"
    >
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="ghost"
            label="Annuleren"
            @click="removeTarget = null"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            label="Verwijderen"
            :loading="!!removeTarget && busyEmail === removeTarget.email"
            @click="confirmRemove"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
