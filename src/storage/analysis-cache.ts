import type { AiJobAnalysis } from '@shared/contract.ts'
import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { INDEXED_DB_NAME } from '@/services/data-deletion'

interface CachedAnalysis {
  key: string
  analysis: AiJobAnalysis
  createdAt: number
}

interface ApplyWiseDB extends DBSchema {
  analyses: { key: string; value: CachedAnalysis }
}

const TTL_MS = 7 * 24 * 60 * 60 * 1000
let dbPromise: Promise<IDBPDatabase<ApplyWiseDB>> | null = null

function db() {
  dbPromise ??= openDB<ApplyWiseDB>(INDEXED_DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains('analyses')) database.createObjectStore('analyses', { keyPath: 'key' })
    },
    // Let "Delete all local data" remove the database while a page is open.
    blocking() {
      void dbPromise?.then((open) => open.close())
      dbPromise = null
    },
  })
  return dbPromise
}

export function resetAnalysisCacheForTests() {
  dbPromise = null
}

/** Raw AI output keyed by posting content, so unchanged postings aren't re-sent. */
export async function getCachedAnalysis(key: string, now = Date.now()): Promise<{ analysis: AiJobAnalysis; createdAt: number } | null> {
  const entry = await (await db()).get('analyses', key)
  if (!entry) return null
  if (now - entry.createdAt > TTL_MS) {
    await (await db()).delete('analyses', key)
    return null
  }
  return { analysis: entry.analysis, createdAt: entry.createdAt }
}

export async function putCachedAnalysis(key: string, analysis: AiJobAnalysis, createdAt = Date.now()): Promise<void> {
  await (await db()).put('analyses', { key, analysis, createdAt })
}
