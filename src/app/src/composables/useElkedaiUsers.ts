import { ref } from 'vue'
import { useStudio } from './useStudio'

/** Elkedai fork: one row of the site's user list (`studio.elkedai.users.endpoint`). */
export interface ElkedaiUserRow {
  email: string
  name: string
  role: 'admin' | 'editor'
  status: 'invited' | 'active'
}

/** The site's error text (`data.message`), else a general one. */
async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...init.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { data?: { message?: string } } | null
    throw new Error(body?.data?.message ?? 'Er ging iets mis. Probeer het opnieuw.')
  }
  return (response.status === 204 ? null : await response.json()) as T
}

/** User management against the site's API (GET list, POST invite, POST resend, DELETE). */
export function useElkedaiUsers() {
  const { host } = useStudio()
  const endpoint = host.meta.elkedai?.users?.endpoint ?? '/api/studio/users'

  const users = ref<ElkedaiUserRow[]>([])
  const me = ref('')
  const loading = ref(false)
  const loadError = ref('')

  async function load() {
    loading.value = true
    loadError.value = ''
    try {
      const result = await request<{ users: ElkedaiUserRow[], me: string }>(endpoint)
      users.value = result.users
      me.value = result.me
    }
    catch (error) {
      loadError.value = (error as Error).message
    }
    loading.value = false
  }

  async function invite(user: { email: string, name: string, role: ElkedaiUserRow['role'] }) {
    await request(endpoint, { method: 'POST', body: JSON.stringify(user) })
    await load()
  }

  async function resend(email: string) {
    await request(`${endpoint}/resend`, { method: 'POST', body: JSON.stringify({ email }) })
  }

  async function remove(email: string) {
    await request(endpoint, { method: 'DELETE', body: JSON.stringify({ email }) })
    await load()
  }

  return { users, me, loading, loadError, load, invite, resend, remove }
}
