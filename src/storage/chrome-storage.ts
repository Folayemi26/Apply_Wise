import type { StateStorage } from 'zustand/middleware'

/**
 * A string key-value store backed by `chrome.storage.local`, shared by every
 * extension context (popup, side panel, service worker). Used for both the
 * Zustand persist middleware and the Supabase auth session.
 */
export const chromeLocalStorage: StateStorage & {
  getItem(name: string): Promise<string | null>
} = {
  async getItem(name) {
    const result = await chrome.storage.local.get(name)
    const value = result[name]
    return typeof value === 'string' ? value : null
  },
  async setItem(name, value) {
    await chrome.storage.local.set({ [name]: value })
  },
  async removeItem(name) {
    await chrome.storage.local.remove(name)
  },
}

/** Calls `listener` when another context writes `key` in chrome.storage.local. */
export function onStorageKeyChanged(key: string, listener: (newValue: unknown) => void) {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && key in changes) listener(changes[key]?.newValue)
  }
  chrome.storage.onChanged.addListener(handler)
  return () => chrome.storage.onChanged.removeListener(handler)
}
