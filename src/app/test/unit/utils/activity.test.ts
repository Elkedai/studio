import { describe, it, expect } from 'vitest'
import { activityFile, activityWhen } from '../../../src/utils/activity'

describe('activityWhen (Elkedai fork: Activiteit dates in Dutch)', () => {
  const now = new Date(2026, 11, 20, 10, 30)

  it('says vandaag / gisteren with the time', () => {
    expect(activityWhen(new Date(2026, 11, 20, 9, 5).toISOString(), now)).toBe('vandaag 09:05')
    expect(activityWhen(new Date(2026, 11, 19, 14, 2).toISOString(), now)).toBe('gisteren 14:02')
  })

  it('uses day and month this year, and adds the year before that', () => {
    expect(activityWhen(new Date(2026, 10, 3, 8, 0).toISOString(), now)).toBe('3 nov 08:00')
    expect(activityWhen(new Date(2025, 0, 15, 17, 45).toISOString(), now)).toBe('15 jan 2025 17:45')
  })

  it('is empty for a missing or broken date', () => {
    expect(activityWhen('', now)).toBe('')
    expect(activityWhen('nope', now)).toBe('')
  })
})

describe('activityFile', () => {
  it('names a content file by its file name and gives its Studio path', () => {
    expect(activityFile('content/collections/diensten/nl/web.md')).toEqual({ label: 'web', folder: 'collections/diensten/nl', fsPath: 'collections/diensten/nl/web.md' })
    expect(activityFile('content/settings.yml')).toEqual({ label: 'settings', folder: '', fsPath: 'settings.yml' })
  })

  it('names a media file with its extension and has no Studio path', () => {
    expect(activityFile('public/img/team/anna.jpg')).toEqual({ label: 'anna.jpg', folder: 'img/team', fsPath: null })
  })
})
