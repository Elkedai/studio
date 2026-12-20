import { ref } from 'vue'
import { useStudio } from './useStudio'

/** Elkedai fork: the logged-in user's own details (`studio.elkedai.account.endpoint`). */
export interface ElkedaiAccount {
  email: string
  name: string
  role: 'superadmin' | 'admin' | 'editor'
}

/** The site's error: its text (`data.message`) and, for form errors, which field (`data.field`). */
export class AccountError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message)
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...init.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { data?: { message?: string, field?: string } } | null
    throw new AccountError(body?.data?.message ?? 'Er ging iets mis. Probeer het opnieuw.', body?.data?.field)
  }
  return (response.status === 204 ? null : await response.json()) as T
}

/** Mijn account against the site's API: GET/PATCH details, POST password, POST logout-others. */
export function useElkedaiAccount() {
  const { host } = useStudio()
  const endpoint = host.meta.elkedai?.account?.endpoint ?? '/api/studio/account'

  const account = ref<ElkedaiAccount | null>(null)
  const loadError = ref('')

  async function load() {
    loadError.value = ''
    try {
      account.value = await request<ElkedaiAccount>(endpoint)
    }
    catch (error) {
      loadError.value = (error as Error).message
    }
  }

  async function rename(name: string) {
    account.value = await request<ElkedaiAccount>(endpoint, { method: 'PATCH', body: JSON.stringify({ name }) })
    // The shell shows the session user's name; keep it in step without a reload.
    const user = host.user.get() as { name?: string } | undefined
    if (user) user.name = account.value.name
  }

  async function changePassword(current: string, password: string) {
    await request(`${endpoint}/password`, { method: 'POST', body: JSON.stringify({ current, password }) })
  }

  async function logoutOthers() {
    await request(`${endpoint}/logout-others`, { method: 'POST' })
  }

  return { account, loadError, load, rename, changePassword, logoutOthers }
}
