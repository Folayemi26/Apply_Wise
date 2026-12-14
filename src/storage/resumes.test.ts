// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_RESUMES, ResumeError } from '@/domain/resume'
import type { ParsedResume } from '@/resume/parse'
import { db, resetDbForTests } from './db'
import { addResume, deleteResume, getResume, listResumes, renameResume } from './resumes'

function parsed(hash: string): ParsedResume {
  return {
    format: 'pdf',
    mimeType: 'application/pdf',
    text: 'Avery Chen\nSkills\nPython',
    pageCount: 1,
    sections: [{ kind: 'skills', heading: 'Skills', text: 'Python' }],
    contentHash: hash.padEnd(64, '0'),
  }
}

const file = (text = 'pdf bytes') => new Blob([text], { type: 'application/pdf' })

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    if (error instanceof ResumeError) return error.code
    throw error
  }
  return 'ok'
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  resetDbForTests()
})
afterEach(() => vi.restoreAllMocks())

describe('resume storage', () => {
  it('saves the file and its text, lists newest first, and never lists the file itself', async () => {
    await addResume({ file: file('first'), fileName: 'Avery Chen.pdf', parsed: parsed('a'), id: 'a', now: 1 })
    await addResume({ file: file('second'), fileName: 'data.pdf', parsed: parsed('b'), id: 'b', now: 2, name: 'Data roles' })

    const list = await listResumes()
    expect(list.map((r) => [r.id, r.name])).toEqual([
      ['b', 'Data roles'],
      ['a', 'Avery Chen'],
    ])
    expect(list[0]).not.toHaveProperty('file')

    const stored = await getResume('a')
    expect(await stored?.file.text()).toBe('first')
    expect(stored?.text).toContain('Python')
  })

  it('renames a version and validates the name', async () => {
    await addResume({ file: file(), fileName: 'a.pdf', parsed: parsed('a'), id: 'a' })
    expect((await renameResume('a', '  Software roles  ')).name).toBe('Software roles')
    expect((await getResume('a'))?.name).toBe('Software roles')
    expect(await codeOf(renameResume('a', '   '))).toBe('invalid_name')
    expect(await codeOf(renameResume('a', 'x'.repeat(81)))).toBe('invalid_name')
    expect(await codeOf(renameResume('missing', 'Name'))).toBe('not_found')
  })

  it('deletes the file and the extracted text together', async () => {
    await addResume({ file: file(), fileName: 'a.pdf', parsed: parsed('a'), id: 'a' })
    await deleteResume('a')
    expect(await getResume('a')).toBeUndefined()
    expect(await (await db()).count('resumes')).toBe(0)
    expect(await listResumes()).toEqual([])
  })

  it('refuses a duplicate file and names the saved copy', async () => {
    await addResume({ file: file(), fileName: 'a.pdf', parsed: parsed('a'), id: 'a', name: 'Main' })
    await expect(addResume({ file: file(), fileName: 'copy.pdf', parsed: parsed('a'), id: 'b' })).rejects.toThrow('already saved as “Main”')
    expect(await listResumes()).toHaveLength(1)
  })

  it(`keeps at most ${MAX_RESUMES} versions`, async () => {
    for (let i = 0; i < MAX_RESUMES; i++) {
      await addResume({ file: file(), fileName: `${i}.pdf`, parsed: parsed(String(i)), id: String(i) })
    }
    expect(await codeOf(addResume({ file: file(), fileName: 'x.pdf', parsed: parsed('x'), id: 'x' }))).toBe('limit_reached')
    expect(await listResumes()).toHaveLength(MAX_RESUMES)
  })

  it('reports a full disk clearly and leaves nothing behind', async () => {
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    const error = await addResume({ file: file(), fileName: 'a.pdf', parsed: parsed('a'), id: 'a' }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ResumeError)
    expect((error as ResumeError).code).toBe('quota')
    expect((error as ResumeError).message).toMatch(/out of storage space/)
    vi.restoreAllMocks()
    expect(await listResumes()).toEqual([])
  })
})
