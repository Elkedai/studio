/** Elkedai fork: display helpers for Studio → Activiteit (pages/activity.vue). */

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

/** "vandaag 09:05", "gisteren 14:02", "3 nov 08:00", "15 jan 2025 17:45" (local time); "" when the date is unusable. */
export function activityWhen(iso: string, now = new Date()): string {
  const date = new Date(iso)
  if (!iso || Number.isNaN(date.getTime())) return ''
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKey(date) === dayKey(now)) return `vandaag ${time}`
  if (dayKey(date) === dayKey(yesterday)) return `gisteren ${time}`
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year} ${time}`
}

/** A changed file as shown in the list; `fsPath` (content files only) is its path in Studio's content tree. */
export function activityFile(path: string): { label: string, folder: string, fsPath: string | null } {
  const isContent = path.startsWith('content/')
  const rest = path.replace(/^(content|public)\//, '')
  const slash = rest.lastIndexOf('/')
  const file = rest.slice(slash + 1)
  return {
    label: isContent ? file.replace(/\.[^.]+$/, '') : file,
    folder: slash === -1 ? '' : rest.slice(0, slash),
    fsPath: isContent ? rest : null,
  }
}
