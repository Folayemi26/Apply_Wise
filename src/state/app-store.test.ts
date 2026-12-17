import { describe, expect, it, vi } from 'vitest'
import { emptyProfile } from '@/domain/profile'
import { createAppStore, STORE_KEY, whenHydrated } from './app-store'

async function readPersisted() {
  const raw = (await chrome.storage.local.get(STORE_KEY))[STORE_KEY]
  return typeof raw === 'string' ? JSON.parse(raw).state : null
}

describe('app store', () => {
  it('persists changes to chrome.storage.local', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().updateSettings({ theme: 'dark' })

    await vi.waitFor(async () => expect((await readPersisted())?.settings.theme).toBe('dark'))
  })

  it('keeps every extension context in sync (popup -> side panel and back)', async () => {
    const popup = createAppStore()
    const sidePanel = createAppStore()
    await Promise.all([whenHydrated(popup), whenHydrated(sidePanel)])

    popup.getState().showSection('checklist')
    await vi.waitFor(() => expect(sidePanel.getState().ui.section).toBe('checklist'))

    sidePanel.getState().acceptPageAnalysis()
    await vi.waitFor(() => expect(popup.getState().consent.pageAnalysisAcceptedAt).not.toBeNull())
  })

  it('restores saved state in a new context (popup reopened, browser restarted)', async () => {
    const first = createAppStore()
    await whenHydrated(first)
    first.getState().acceptPageAnalysis()
    first.getState().showSection('saved')
    await vi.waitFor(async () => expect((await readPersisted())?.ui.section).toBe('saved'))
    first.stopSync()

    const reopened = createAppStore()
    await whenHydrated(reopened)
    expect(reopened.getState().ui.section).toBe('saved')
    expect(reopened.getState().consent.pageAnalysisAcceptedAt).not.toBeNull()
  })

  it('fills in settings added after data was saved', async () => {
    await chrome.storage.local.set({
      [STORE_KEY]: JSON.stringify({ state: { settings: { theme: 'light' } }, version: 1 }),
    })
    const store = createAppStore()
    await whenHydrated(store)
    expect(store.getState().settings).toEqual({ theme: 'light', aiMode: 'local', scanOnPopupOpen: true })
  })

  it('saves the profile, syncs it to other contexts, and clears it', async () => {
    const sidePanel = createAppStore()
    const popup = createAppStore()
    await Promise.all([whenHydrated(sidePanel), whenHydrated(popup)])

    sidePanel.getState().updateProfile({ ...emptyProfile, degreeLevel: 'bachelor', skills: ['Python'] })
    await vi.waitFor(() => expect(popup.getState().profile.degreeLevel).toBe('bachelor'))
    expect((await readPersisted())?.profile.skills).toEqual(['Python'])

    sidePanel.getState().clearProfile()
    await vi.waitFor(() => expect(popup.getState().profile).toEqual(emptyProfile))
  })

  it('adds skills to the profile without removing or duplicating any, and persists them', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().updateProfile({ ...emptyProfile, degreeLevel: 'master', skills: ['Python', 'Linux'] })

    expect(store.getState().addProfileSkills(['python', 'SQL', 'Git'])).toBe(2)
    expect(store.getState().profile).toMatchObject({ degreeLevel: 'master', skills: ['Python', 'Linux', 'SQL', 'Git'] })
    await vi.waitFor(async () => expect((await readPersisted())?.profile.skills).toEqual(['Python', 'Linux', 'SQL', 'Git']))

    const before = store.getState().profile
    expect(store.getState().addProfileSkills([])).toBe(0)
    expect(store.getState().addProfileSkills(['GIT'])).toBe(0)
    expect(store.getState().profile).toBe(before)
  })

  it('loads data saved before profiles existed', async () => {
    await chrome.storage.local.set({
      [STORE_KEY]: JSON.stringify({ state: { settings: { theme: 'dark' }, ui: { section: 'eligibility', settingsOpen: false } }, version: 1 }),
    })
    const store = createAppStore()
    await whenHydrated(store)
    expect(store.getState().profile).toEqual(emptyProfile)
    expect(store.getState().ui).toEqual({ section: 'eligibility', settingsOpen: false, profileOpen: false, savedJobId: null })
  })

  it('opens the profile and settings views one at a time', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().setSettingsOpen(true)
    store.getState().setProfileOpen(true)
    expect(store.getState().ui).toMatchObject({ profileOpen: true, settingsOpen: false })
    store.getState().showSection('overview')
    expect(store.getState().ui).toMatchObject({ profileOpen: false, settingsOpen: false })
  })

  it('opens a saved job in the Saved tab, closing other full-panel views', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().setSettingsOpen(true)
    store.getState().openSavedJob('job-1')
    expect(store.getState().ui).toMatchObject({ section: 'saved', savedJobId: 'job-1', settingsOpen: false, profileOpen: false })
    store.getState().openSavedJob(null)
    expect(store.getState().ui).toMatchObject({ section: 'saved', savedJobId: null })
  })

  it('records cloud AI consent and switches back to local-only when withdrawn', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().setCloudAiConsent(true)
    expect(store.getState().settings.aiMode).toBe('cloud')
    expect(store.getState().consent.cloudAiAcceptedAt).not.toBeNull()

    store.getState().setCloudAiConsent(false)
    expect(store.getState().settings.aiMode).toBe('local')
    expect(store.getState().consent.cloudAiAcceptedAt).toBeNull()
  })
})
