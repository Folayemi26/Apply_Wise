import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'
import type { VerifiedAnalysis } from '@/ai/verify'
import type { JobExtraction } from '@/domain/job'
import { emptyProfile, type Profile, ProfileSchema } from '@/domain/profile'
import {
  type Consent,
  defaultConsent,
  defaultSettings,
  type SectionId,
  type Settings,
} from '@/domain/settings'
import { chromeLocalStorage, onStorageKeyChanged } from '@/storage/chrome-storage'
import { mergeSkills } from '@/resume/profile-skills'

// No React imports here: the service worker uses this store too.

export const STORE_KEY = 'applywise-app'
const STORE_VERSION = 1

export type ScanFailure = 'unsupported_page' | 'no_access' | 'not_a_job' | 'error'

/** The page currently shown in the popup and side panel. */
export interface CurrentScan {
  status: 'idle' | 'scanning' | 'ready' | 'failed'
  tabId: number | null
  url: string | null
  pageTitle: string | null
  updatedAt: string | null
  extraction: JobExtraction | null
  failure: { reason: ScanFailure; message: string } | null
  /** Set when the tab navigated after the scan, e.g. to the next application step. */
  staleUrl: string | null
  /** Optional AI analysis for `extraction`, verified against the posting. */
  ai: AiState
}

export interface AiState {
  status: 'idle' | 'running' | 'done' | 'error'
  /** Content hash of the extraction this result belongs to. */
  contentHash: string | null
  result: VerifiedAnalysis | null
  analyzedAt: string | null
  error: string | null
}

export const emptyAi: AiState = { status: 'idle', contentHash: null, result: null, analyzedAt: null, error: null }

/** State persisted to chrome.storage.local and shared by every extension context. */
export interface AppData {
  settings: Settings
  consent: Consent
  /** Optional applicant profile. Stays in this browser; never sent to the AI backend. */
  profile: Profile
  /** `savedJobId`: the saved job open in the Saved tab, or null for the list. */
  ui: { section: SectionId; settingsOpen: boolean; profileOpen: boolean; savedJobId: string | null }
  current: CurrentScan
}

export interface AppActions {
  updateSettings: (patch: Partial<Settings>) => void
  acceptPageAnalysis: () => void
  setCloudAiConsent: (accepted: boolean) => void
  showSection: (section: SectionId) => void
  setSettingsOpen: (open: boolean) => void
  setProfileOpen: (open: boolean) => void
  /** Shows the Saved tab with one saved job open, or the list when `id` is null. */
  openSavedJob: (id: string | null) => void
  updateProfile: (profile: Profile) => void
  clearProfile: () => void
  /** Adds skills to the profile, keeping every existing one. Returns how many were new. */
  addProfileSkills: (skills: string[]) => number
  startScan: (tab: { id: number; url: string; title: string }) => void
  finishScan: (tabId: number, result: { extraction: JobExtraction } | { failure: NonNullable<CurrentScan['failure']> }) => void
  markStale: (tabId: number, url: string) => void
  /** Ignored unless `contentHash` still matches the current extraction. */
  setAi: (contentHash: string, patch: Partial<Omit<AiState, 'contentHash'>>) => void
  resetAllData: () => void
}

export type AppState = AppData & AppActions

export const emptyScan: CurrentScan = {
  status: 'idle',
  tabId: null,
  url: null,
  pageTitle: null,
  updatedAt: null,
  extraction: null,
  failure: null,
  staleUrl: null,
  ai: emptyAi,
}

export const initialData: AppData = {
  settings: defaultSettings,
  consent: defaultConsent,
  profile: emptyProfile,
  ui: { section: 'overview', settingsOpen: false, profileOpen: false, savedJobId: null },
  current: emptyScan,
}

/** Fills keys added in newer versions so old saved data keeps working. */
function mergePersisted(persisted: unknown, current: AppState): AppState {
  const saved = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<AppData>
  const merged = { ...current } as AppState
  for (const key of Object.keys(initialData) as (keyof AppData)[]) {
    const value = saved[key]
    if (value === undefined) continue
    const base = current[key]
    ;(merged as unknown as Record<string, unknown>)[key] =
      base && typeof base === 'object' && !Array.isArray(base) && value && typeof value === 'object'
        ? { ...base, ...value }
        : value
  }
  return merged
}

/**
 * Each extension context (popup, side panel, service worker) holds its own
 * copy of this store. Writes persist to chrome.storage.local, and the other
 * contexts rehydrate when they see the change, so every interface shows the
 * same state and nothing is lost when the popup closes.
 */
export function createAppStore() {
  let lastSeen: string | null = null
  const syncedStorage: StateStorage = {
    async getItem(name) {
      lastSeen = await chromeLocalStorage.getItem(name)
      return lastSeen
    },
    async setItem(name, value) {
      // Skipping identical writes also stops rehydrate -> write -> change loops.
      if (value === lastSeen) return
      lastSeen = value
      await chromeLocalStorage.setItem(name, value)
    },
    async removeItem(name) {
      lastSeen = null
      await chromeLocalStorage.removeItem(name)
    },
  }

  const store = createStore<AppState>()(
    persist(
      (set, get) => ({
        ...initialData,

        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

        acceptPageAnalysis: () =>
          set((s) => ({ consent: { ...s.consent, pageAnalysisAcceptedAt: new Date().toISOString() } })),

        setCloudAiConsent: (accepted) =>
          set((s) => ({
            consent: { ...s.consent, cloudAiAcceptedAt: accepted ? new Date().toISOString() : null },
            settings: { ...s.settings, aiMode: accepted ? 'cloud' : 'local' },
          })),

        showSection: (section) => set((s) => ({ ui: { ...s.ui, section, settingsOpen: false, profileOpen: false } })),

        // Settings and the profile are full-panel views, so opening one closes the other.
        setSettingsOpen: (settingsOpen) =>
          set((s) => ({ ui: { ...s.ui, settingsOpen, profileOpen: settingsOpen ? false : s.ui.profileOpen } })),

        setProfileOpen: (profileOpen) =>
          set((s) => ({ ui: { ...s.ui, profileOpen, settingsOpen: profileOpen ? false : s.ui.settingsOpen } })),

        openSavedJob: (savedJobId) =>
          set((s) => ({ ui: { ...s.ui, section: 'saved', savedJobId, settingsOpen: false, profileOpen: false } })),

        updateProfile: (profile) => set({ profile }),

        clearProfile: () => set({ profile: emptyProfile }),

        addProfileSkills: (skills) => {
          const current = get().profile
          const merged = ProfileSchema.shape.skills.safeParse(mergeSkills(current.skills, skills))
          if (!merged.success) return 0
          const added = merged.data.length - current.skills.length
          if (added > 0) set({ profile: { ...current, skills: merged.data } })
          return added
        },

        startScan: (tab) =>
          set((s) => ({
            current: {
              ...s.current,
              status: 'scanning',
              tabId: tab.id,
              url: tab.url,
              pageTitle: tab.title,
              updatedAt: new Date().toISOString(),
              failure: null,
              staleUrl: null,
              // Keep showing the previous result for the same tab while rescanning.
              extraction: s.current.tabId === tab.id ? s.current.extraction : null,
            },
          })),

        finishScan: (tabId, result) =>
          set((s) => {
            // A newer scan of another tab wins.
            if (s.current.tabId !== tabId) return s
            const updatedAt = new Date().toISOString()
            if (!('extraction' in result)) {
              return { current: { ...s.current, status: 'failed', extraction: null, failure: result.failure, updatedAt, ai: emptyAi } }
            }
            // Keep an AI result only while the posting text is unchanged.
            const ai = s.current.ai.contentHash === result.extraction.contentHash ? s.current.ai : emptyAi
            return { current: { ...s.current, status: 'ready', extraction: result.extraction, failure: null, updatedAt, ai } }
          }),

        setAi: (contentHash, patch) =>
          set((s) =>
            s.current.extraction?.contentHash === contentHash
              ? { current: { ...s.current, ai: { ...s.current.ai, ...patch, contentHash } } }
              : s,
          ),

        markStale: (tabId, url) =>
          set((s) => (s.current.tabId === tabId && s.current.url !== url ? { current: { ...s.current, staleUrl: url } } : s)),

        resetAllData: () => set({ ...initialData }),
      }),
      {
        name: STORE_KEY,
        version: STORE_VERSION,
        storage: createJSONStorage(() => syncedStorage),
        partialize: (state): AppData => {
          const data = {} as Record<string, unknown>
          for (const key of Object.keys(initialData)) data[key] = state[key as keyof AppData]
          return data as unknown as AppData
        },
        merge: mergePersisted,
      },
    ),
  )

  const stopSync = onStorageKeyChanged(STORE_KEY, (value) => {
    if (typeof value === 'string' && value !== lastSeen) void store.persist.rehydrate()
  })

  return Object.assign(store, { stopSync })
}

export type AppStore = ReturnType<typeof createAppStore>

export const appStore = createAppStore()

/** Resolves once the store has loaded from chrome.storage. */
export function whenHydrated(store: AppStore = appStore): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve()
  return new Promise((resolve) => {
    const unsubscribe = store.persist.onFinishHydration(() => {
      unsubscribe()
      resolve()
    })
  })
}
