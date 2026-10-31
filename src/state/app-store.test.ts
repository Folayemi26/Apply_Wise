import { describe, expect, it, vi } from 'vitest'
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
