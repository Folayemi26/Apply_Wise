import type { AiJobAnalysis } from '@shared/contract.ts'
import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import type { StoredResume } from '@/domain/resume'
import type { SavedJob } from '@/domain/saved-job'

export const INDEXED_DB_NAME = 'applywise'

export interface CachedAnalysis {
  key: string
  analysis: AiJobAnalysis
  createdAt: number
}

export interface ApplyWiseDB extends DBSchema {
  analyses: { key: string; value: CachedAnalysis }
  resumes: { key: string; value: StoredResume; indexes: { 'by-hash': string } }
  savedJobs: { key: string; value: SavedJob; indexes: { 'by-url': string } }
}

/**
 * v1: `analyses` (AI analysis cache).
 * v2: adds `resumes`.
 * v3: adds `savedJobs` (application tracker).
 * Each upgrade only adds stores, so everything saved earlier survives.
 */
export const DB_VERSION = 3

/** Another ApplyWise page still has the old version open, so the upgrade can't run yet. */
export class DatabaseBusyError extends Error {
  constructor() {
    super('ApplyWise is open in another window that is using an older version of its storage. Close other ApplyWise pages and try again.')
    this.name = 'DatabaseBusyError'
  }
}

/** True for a full disk, including browsers that report it as an aborted transaction. */
export function isQuotaError(error: unknown): boolean {
  if (!(error instanceof Error) && !(error instanceof DOMException)) return false
  if (error.name === 'QuotaExceededError') return true
  const cause = (error as { cause?: unknown }).cause
  return cause !== undefined && isQuotaError(cause)
}

let dbPromise: Promise<IDBPDatabase<ApplyWiseDB>> | null = null

export function db(): Promise<IDBPDatabase<ApplyWiseDB>> {
  if (dbPromise) return dbPromise
  let rejectBlocked: ((error: Error) => void) | undefined
  const blocked = new Promise<never>((_, reject) => {
    rejectBlocked = reject
  })
  const opening = openDB<ApplyWiseDB>(INDEXED_DB_NAME, DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1 && !database.objectStoreNames.contains('analyses')) {
        database.createObjectStore('analyses', { keyPath: 'key' })
      }
      if (oldVersion < 2 && !database.objectStoreNames.contains('resumes')) {
        const resumes = database.createObjectStore('resumes', { keyPath: 'id' })
        resumes.createIndex('by-hash', 'contentHash')
      }
      if (oldVersion < 3 && !database.objectStoreNames.contains('savedJobs')) {
        const saved = database.createObjectStore('savedJobs', { keyPath: 'id' })
        saved.createIndex('by-url', 'url', { unique: true })
      }
    },
    // An older connection elsewhere hasn't closed. Fail clearly instead of waiting forever;
    // the open request stays queued and completes on its own once that page closes.
    blocked() {
      rejectBlocked?.(new DatabaseBusyError())
    },
    // A newer version or "Delete all local data" is waiting on this page: step aside.
    blocking() {
      closeDb()
    },
    terminated() {
      dbPromise = null
    },
  })
  // Close a connection that finished opening after we already gave up on it.
  const promise = Promise.race([opening, blocked]).catch((error: unknown) => {
    if (dbPromise === promise) dbPromise = null
    void opening.then((open) => open.close()).catch(() => {})
    throw error
  })
  dbPromise = promise
  return promise
}

/** Closes this page's connection (if any), so deleting or upgrading the database isn't blocked by us. */
export function closeDb() {
  const current = dbPromise
  dbPromise = null
  void current?.then((open) => open.close()).catch(() => {})
}

export function resetDbForTests() {
  closeDb()
}
