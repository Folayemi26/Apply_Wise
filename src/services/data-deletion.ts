import { appStore } from '@/state/app-store'
import { closeDb, INDEXED_DB_NAME } from '@/storage/db'
import { announceSavedJobsChanged } from '@/storage/saved-jobs'

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    // Another context has the DB open; deletion completes once it closes.
    request.onblocked = () => resolve()
  })
}

/** Removes every piece of ApplyWise data stored in this browser, including resume files, their text, and saved jobs. */
export async function deleteAllLocalData(): Promise<void> {
  await chrome.storage.local.clear()
  // Close our own connection first so it can't block the deletion.
  closeDb()
  await deleteDatabase(INDEXED_DB_NAME)
  appStore.getState().resetAllData()
  announceSavedJobsChanged()
}
