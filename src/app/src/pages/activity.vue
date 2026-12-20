<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import { useStudio } from '../composables/useStudio'
import { useStudioState } from '../composables/useStudioState'
import { useElkedaiNav } from '../composables/useElkedaiNav'
import { activityFile, activityWhen } from '../utils/activity'
import { resolveNavTarget } from '../utils/elkedai-nav'

// Elkedai fork: Gebruikers → Activiteit (nav action `{ type: 'activity' }`). The latest publications on the branch:
// who, when, what. Read through the server (`/__nuxt_studio/git/commits`, needs `serverGit`); the token stays there.
interface ActivityItem {
  sha: string
  url: string
  date: string
  message: string
  editor: string | null
  author: string
  files: { path: string, status: 'created' | 'updated' | 'deleted' }[]
}

const { host, documentTree } = useStudio()
const { devMode } = useStudioState()
const { open } = useElkedaiNav()

const STATUS_LABELS = { created: 'nieuw', updated: 'gewijzigd', deleted: 'verwijderd' } as const

const unavailable = computed(() => devMode.value
  ? 'Lokaal schrijft Studio bestanden direct weg, zonder te publiceren. Publicaties verschijnen hier zodra Studio via git publiceert.'
  : !host.meta.elkedai?.serverGit
      ? 'Activiteit werkt alleen als Studio via de server publiceert (serverGit).'
      : '')

const commits = ref<ActivityItem[]>([])
const loading = ref(false)
const loadError = ref('')
const now = new Date()

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const response = await fetch('/__nuxt_studio/git/commits', { credentials: 'same-origin' })
    const body = await response.json().catch(() => null) as { commits?: ActivityItem[], data?: { message?: string } } | null
    if (!response.ok) throw new Error(body?.data?.message ?? 'De activiteit kon niet worden geladen. Probeer het opnieuw.')
    commits.value = body?.commits ?? []
  }
  catch (error) {
    loadError.value = (error as Error).message
  }
  loading.value = false
}

/** A content file that still exists opens in Studio; others (deleted, media) are plain text. */
function canOpen(fsPath: string | null, status: string): fsPath is string {
  return Boolean(fsPath) && status !== 'deleted'
    && resolveNavTarget({ type: 'file', name: fsPath! }, documentTree.root.value) !== null
}

onMounted(() => {
  if (!unavailable.value) load()
})
</script>

<template>
  <div class="h-full flex flex-col">
    <ShellCrumbRow>
      <span class="text-sm font-medium text-highlighted px-1">Activiteit</span>
    </ShellCrumbRow>

    <div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted">
            Activiteit
          </h2>
          <p class="text-sm text-muted">
            De laatste publicaties: wie wat wanneer heeft gepubliceerd.
          </p>
        </div>
        <UButton
          v-if="!unavailable"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          label="Vernieuwen"
          class="shrink-0"
          :loading="loading"
          @click="load"
        />
      </div>

      <p
        v-if="unavailable"
        class="text-sm rounded-md border border-default bg-muted px-3 py-2 text-default"
      >
        {{ unavailable }}
      </p>
      <p
        v-else-if="loadError"
        role="alert"
        class="text-sm text-error"
      >
        {{ loadError }}
      </p>
      <p
        v-else-if="loading && !commits.length"
        role="status"
        class="text-sm text-muted"
      >
        Activiteit laden…
      </p>
      <p
        v-else-if="!commits.length"
        class="text-sm text-muted"
      >
        Nog niets gepubliceerd.
      </p>

      <table
        v-else
        class="w-full text-sm border-collapse"
      >
        <caption class="sr-only">
          Laatste publicaties, nieuwste eerst
        </caption>
        <thead>
          <tr class="text-left text-muted border-b border-default">
            <th
              scope="col"
              class="py-2 pr-3 font-medium whitespace-nowrap"
            >
              Wanneer
            </th>
            <th
              scope="col"
              class="py-2 pr-3 font-medium"
            >
              Wie
            </th>
            <th
              scope="col"
              class="py-2 font-medium"
            >
              Wat
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in commits"
            :key="item.sha"
            class="border-b border-default align-top"
          >
            <td class="py-2.5 pr-3 whitespace-nowrap text-muted">
              <time :datetime="item.date">{{ activityWhen(item.date, now) }}</time>
            </td>
            <td class="py-2.5 pr-3 text-highlighted font-medium">
              {{ item.editor ?? item.author }}
              <span
                v-if="!item.editor"
                class="block text-xs font-normal text-muted"
              >buiten Studio</span>
            </td>
            <td class="py-2.5">
              <span class="text-default">{{ item.message }}</span>
              <ul
                v-if="item.files.length"
                class="mt-1 flex flex-col gap-0.5"
              >
                <li
                  v-for="file in item.files"
                  :key="file.path"
                  class="text-xs text-muted"
                >
                  <button
                    v-if="canOpen(activityFile(file.path).fsPath, file.status)"
                    type="button"
                    class="font-medium text-highlighted underline underline-offset-2 cursor-pointer hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary rounded-sm"
                    @click="open({ type: 'file', name: activityFile(file.path).fsPath! })"
                  >
                    {{ activityFile(file.path).label }}
                  </button>
                  <span
                    v-else
                    class="font-medium text-default"
                  >{{ activityFile(file.path).label }}</span>
                  <span v-if="activityFile(file.path).folder"> · {{ activityFile(file.path).folder }}</span>
                  · {{ STATUS_LABELS[file.status] }}
                </li>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
