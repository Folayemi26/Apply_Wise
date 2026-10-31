import { appStore } from '@/state/app-store'

export const INDEXED_DB_NAME = 'applywise'

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    // Another context has the DB open; deletion completes once it closes.
    request.onblocked = () => resolve()
  })
}

/** Removes every piece of ApplyWise data stored in this browser. */
export async function deleteAllLocalData(): Promise<void> {
  await chrome.storage.local.clear()
  await deleteDatabase(INDEXED_DB_NAME)
  appStore.getState().resetAllData()
}
