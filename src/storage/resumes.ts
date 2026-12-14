import { MAX_RESUMES, ResumeError, ResumeNameSchema, type ResumeSummary, type StoredResume } from '@/domain/resume'
import type { ParsedResume } from '@/resume/parse'
import { DatabaseBusyError, db } from './db'

function isQuotaError(error: unknown): boolean {
  if (!(error instanceof Error) && !(error instanceof DOMException)) return false
  if (error.name === 'QuotaExceededError') return true
  // Some browsers report a full disk as a transaction abort whose cause is the quota error.
  const cause = (error as { cause?: unknown }).cause
  return cause !== undefined && isQuotaError(cause)
}

/** Turns storage failures into messages the user can act on. */
function storageError(error: unknown): unknown {
  if (error instanceof ResumeError) return error
  if (error instanceof DatabaseBusyError) return new ResumeError('storage_busy', error.message, { cause: error })
  if (isQuotaError(error)) {
    return new ResumeError(
      'quota',
      'Your browser is out of storage space for ApplyWise, so this resume wasn’t saved. Delete an older resume version or free up disk space, then try again.',
      { cause: error },
    )
  }
  return error
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    throw storageError(error)
  }
}

function summary({ file: _file, ...rest }: StoredResume): ResumeSummary {
  return rest
}

/** Every saved version, newest first, without the files themselves. */
export function listResumes(): Promise<ResumeSummary[]> {
  return guard(async () => {
    const all = await (await db()).getAll('resumes')
    return all.map(summary).sort((a, b) => b.uploadedAt - a.uploadedAt)
  })
}

/** One saved version including its original file. */
export function getResume(id: string): Promise<StoredResume | undefined> {
  return guard(async () => (await db()).get('resumes', id))
}

function defaultName(fileName: string) {
  const base = fileName.replace(/\.(pdf|docx)$/i, '').trim() || 'Resume'
  return base.slice(0, 80)
}

export interface NewResume {
  file: Blob
  fileName: string
  parsed: ParsedResume
  name?: string
  id?: string
  now?: number
}

/**
 * Saves the original file and what was read from it as one record. The duplicate and limit checks
 * happen in the same transaction as the write, so two quick uploads can't both slip through.
 */
export function addResume({ file, fileName, parsed, name, id = crypto.randomUUID(), now = Date.now() }: NewResume): Promise<ResumeSummary> {
  return guard(async () => {
    const record: StoredResume = {
      id,
      name: ResumeNameSchema.parse(name ?? defaultName(fileName)),
      fileName,
      format: parsed.format,
      mimeType: parsed.mimeType,
      size: file.size,
      contentHash: parsed.contentHash,
      uploadedAt: now,
      pageCount: parsed.pageCount,
      text: parsed.text,
      sections: parsed.sections,
      file,
    }
    const tx = (await db()).transaction('resumes', 'readwrite')
    try {
      const existing = await tx.store.index('by-hash').get(parsed.contentHash)
      if (existing) {
        throw new ResumeError('duplicate', `This file is already saved as “${existing.name}”.`)
      }
      if ((await tx.store.count()) >= MAX_RESUMES) {
        throw new ResumeError('limit_reached', `You can keep up to ${MAX_RESUMES} resume versions. Delete one to add another.`)
      }
      await tx.store.add(record)
      await tx.done
    } catch (error) {
      // Make sure nothing from a failed save is left behind.
      try {
        tx.abort()
      } catch {
        // Already finished or aborted.
      }
      await tx.done.catch(() => {})
      throw error
    }
    return summary(record)
  })
}

export function renameResume(id: string, name: string): Promise<ResumeSummary> {
  return guard(async () => {
    const parsedName = ResumeNameSchema.safeParse(name)
    if (!parsedName.success) throw new ResumeError('invalid_name', parsedName.error.issues[0]?.message ?? 'Enter a name.')
    const tx = (await db()).transaction('resumes', 'readwrite')
    const record = await tx.store.get(id)
    if (!record) throw new ResumeError('not_found', 'This resume version no longer exists.')
    const updated = { ...record, name: parsedName.data }
    await tx.store.put(updated)
    await tx.done
    return summary(updated)
  })
}

/** Removes the original file and its extracted text together (they're one record). */
export function deleteResume(id: string): Promise<void> {
  return guard(async () => {
    await (await db()).delete('resumes', id)
  })
}
