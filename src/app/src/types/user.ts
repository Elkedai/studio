import type { GitProviderType } from './git'

export interface StudioUser {
  providerId?: string
  accessToken: string
  name: string
  avatar?: string
  email: string
  provider: GitProviderType | 'google'
  /** Elkedai fork: the site's own role (set by the site's login), used to hide nav items. */
  role?: string
}
