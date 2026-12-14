// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AiJobAnalysis } from '@shared/contract.ts'
import { getCachedAnalysis } from './analysis-cache'
import { DatabaseBusyError, DB_VERSION, db, INDEXED_DB_NAME, resetDbForTests } from './db'

const analysis = { summary: 'cached' } as unknown as AiJobAnalysis

/** The database exactly as v1 of ApplyWise created it. */
async function createV1WithAnalysis() {
  const v1 = await openDB(INDEXED_DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore('analyses', { keyPath: 'key' })
    },
  })
  await v1.put('analyses', { key: 'posting-1', analysis, createdAt: Date.now() })
  return v1
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  resetDbForTests()
})

describe('database v1 → v2', () => {
  it('keeps cached analyses and adds the resumes store', async () => {
    ;(await createV1WithAnalysis()).close()

    const upgraded = await db()
    expect(upgraded.version).toBe(DB_VERSION)
    expect([...upgraded.objectStoreNames].sort()).toEqual(['analyses', 'resumes'])
    expect(upgraded.transaction('resumes').store.indexNames.contains('by-hash')).toBe(true)
    expect((await getCachedAnalysis('posting-1'))?.analysis).toEqual(analysis)
  })

  it('creates both stores on a fresh install', async () => {
    const fresh = await db()
    expect([...fresh.objectStoreNames].sort()).toEqual(['analyses', 'resumes'])
  })

  it('reports a clear error when an older page blocks the upgrade, then recovers once it closes', async () => {
    const v1 = await createV1WithAnalysis() // held open, like an old tab that ignores versionchange

    await expect(db()).rejects.toBeInstanceOf(DatabaseBusyError)

    v1.close()
    // Give the queued upgrade a moment to finish, then a retry opens normally with the data intact.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect((await db()).version).toBe(DB_VERSION)
    expect((await getCachedAnalysis('posting-1'))?.analysis).toEqual(analysis)
  })

  it('closes its connection when another context deletes the database', async () => {
    const open = await db()
    await open.put('analyses', { key: 'k', analysis, createdAt: Date.now() })

    const outcome = await new Promise<string>((resolve) => {
      const request = indexedDB.deleteDatabase(INDEXED_DB_NAME)
      request.onsuccess = () => resolve('deleted')
      request.onblocked = () => resolve('blocked')
    })
    expect(outcome).toBe('deleted')

    // The next use reopens a fresh, empty database.
    expect(await getCachedAnalysis('k')).toBeNull()
  })
})
