import { type JobExtraction, JobExtractionSchema } from '@/domain/job'
import {
  IsoDateSchema,
  MAX_CHECKLIST_TICKS,
  MAX_SAVED_JOBS,
  type SavedJob,
  type SavedJobEdit,
  SavedJobEditSchema,
  SavedJobError,
  SavedJobSchema,
} from '@/domain/saved-job'
import { DatabaseBusyError, db, isQuotaError } from './db'

/** Tells every open ApplyWise page (popup, side panel) that saved jobs changed. */
const CHANNEL = 'applywise-saved-jobs'

export function announceSavedJobsChanged() {
  try {
    const channel = new BroadcastChannel(CHANNEL)
    channel.postMessage('changed')
    channel.close()
  } catch {
    // No BroadcastChannel (some test environments): nothing else to notify.
  }
}

/** Calls `listener` when another page changes saved jobs. Returns an unsubscribe function. */
export function onSavedJobsChanged(listener: () => void): () => void {
  try {
    const channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = () => listener()
    return () => channel.close()
  } catch {
    return () => {}
  }
}

function storageError(error: unknown): unknown {
  if (error instanceof SavedJobError) return error
  if (error instanceof DatabaseBusyError) return new SavedJobError('storage_busy', error.message, { cause: error })
  if (isQuotaError(error)) {
    return new SavedJobError(
      'quota',
      'Your browser is out of storage space for ApplyWise, so this change wasn’t saved. Delete a saved job or free up disk space, then try again.',
      { cause: error },
    )
  }
  return error
}

async function guard<T>(run: () => Promise<T>, { announce = false } = {}): Promise<T> {
  try {
    const result = await run()
    if (announce) announceSavedJobsChanged()
    return result
  } catch (error) {
    throw storageError(error)
  }
}

/** Fills fields added after a record was written (6.1 records: no ticks; 6.2 records: no copy updates). */
function withDefaults(record: SavedJob): SavedJob
function withDefaults(record: SavedJob | undefined): SavedJob | undefined
function withDefaults(record: SavedJob | undefined) {
  return (
    record && {
      ...record,
      checklist: Array.isArray(record.checklist) ? record.checklist : [],
      copyUpdates: Array.isArray(record.copyUpdates) ? record.copyUpdates : [],
      keptVersion: typeof record.keptVersion === 'string' ? record.keptVersion : null,
    }
  )
}

/** Every saved job, most recently changed first. */
export function listSavedJobs(): Promise<SavedJob[]> {
  return guard(async () => {
    const all = await (await db()).getAll('savedJobs')
    return all.map((record) => withDefaults(record)).sort((a, b) => b.updatedAt - a.updatedAt)
  })
}

/** The saved record for a posting, if it was saved. */
export function findSavedJob(url: string): Promise<SavedJob | undefined> {
  return guard(async () => withDefaults(await (await db()).getFromIndex('savedJobs', 'by-url', url)))
}

export function getSavedJob(id: string): Promise<SavedJob | undefined> {
  return guard(async () => withDefaults(await (await db()).get('savedJobs', id)))
}

/** A new record for `job`: status Interested, the posting's deadline if it states one. */
export function newSavedJob(job: JobExtraction, { id = crypto.randomUUID() as string, now = Date.now() }: { id?: string; now?: number } = {}): SavedJob {
  const stated = job.deadline.status === 'found' ? IsoDateSchema.safeParse(job.deadline.value) : null
  const deadline = stated?.success ? stated.data : null
  return SavedJobSchema.parse({
    id,
    url: job.canonicalUrl,
    savedAt: now,
    updatedAt: now,
    status: 'interested',
    history: [{ status: 'interested', at: now }],
    deadline,
    deadlineSource: deadline ? 'posting' : null,
    notes: '',
    resume: null,
    job,
  })
}

/**
 * Saves the analyzed posting. Saving one that's already saved returns the existing record unchanged,
 * so a double click can't create two. The check and the write share one transaction.
 */
export function saveJob(job: JobExtraction, options: { id?: string; now?: number } = {}): Promise<SavedJob> {
  return guard(
    async () => {
      const record = newSavedJob(job, options)
      const tx = (await db()).transaction('savedJobs', 'readwrite')
      try {
        const existing = await tx.store.index('by-url').get(record.url)
        if (existing) {
          await tx.done
          return withDefaults(existing)
        }
        if ((await tx.store.count()) >= MAX_SAVED_JOBS) {
          throw new SavedJobError('limit_reached', `You can keep up to ${MAX_SAVED_JOBS} saved jobs. Delete one to save another.`)
        }
        await tx.store.add(record)
        await tx.done
        return record
      } catch (error) {
        try {
          tx.abort()
        } catch {
          // Already finished or aborted.
        }
        await tx.done.catch(() => {})
        throw error
      }
    },
    { announce: true },
  )
}

/** Applies the user's edits. A new status is added to the history; an edited deadline becomes the user's. */
export function updateSavedJob(id: string, edit: SavedJobEdit, now = Date.now()): Promise<SavedJob> {
  return guard(
    async () => {
      const parsed = SavedJobEditSchema.safeParse(edit)
      if (!parsed.success) throw new SavedJobError('invalid', parsed.error.issues[0]?.message ?? 'Check the highlighted fields.')
      const tx = (await db()).transaction('savedJobs', 'readwrite')
      const record = withDefaults(await tx.store.get(id))
      if (!record) throw new SavedJobError('not_found', 'This saved job no longer exists.')
      const { status, deadline, notes, resume } = parsed.data
      const updated: SavedJob = {
        ...record,
        status,
        history: status === record.status ? record.history : [...record.history, { status, at: now }],
        deadline,
        deadlineSource: deadline === record.deadline ? record.deadlineSource : deadline ? 'user' : null,
        notes,
        resume,
        updatedAt: now,
      }
      await tx.store.put(updated)
      await tx.done
      return updated
    },
    { announce: true },
  )
}

/** Ticks or unticks one checklist item. Saved at once, apart from the edit form. */
export function setChecklistItem(id: string, itemId: string, done: boolean, now = Date.now()): Promise<SavedJob> {
  return guard(
    async () => {
      if (!itemId || itemId.length > 200) throw new SavedJobError('invalid', 'That checklist item can’t be saved.')
      const tx = (await db()).transaction('savedJobs', 'readwrite')
      const record = withDefaults(await tx.store.get(id))
      if (!record) throw new SavedJobError('not_found', 'This saved job no longer exists.')
      const ticked = record.checklist.includes(itemId)
      if (ticked === done) {
        await tx.done
        return record
      }
      if (done && record.checklist.length >= MAX_CHECKLIST_TICKS) {
        throw new SavedJobError('invalid', 'This job has too many ticked items to save another.')
      }
      const updated: SavedJob = {
        ...record,
        checklist: done ? [...record.checklist, itemId] : record.checklist.filter((tick) => tick !== itemId),
        updatedAt: now,
      }
      await tx.store.put(updated)
      await tx.done
      return updated
    },
    { announce: true },
  )
}

/**
 * Replaces the saved copy with `job`, the same posting as it is now. A deadline that came from the
 * posting follows the new posting; one the user entered stays. Status, notes, ticks, and the resume stay.
 */
export function updateSavedCopy(id: string, job: JobExtraction, now = Date.now()): Promise<SavedJob> {
  return guard(
    async () => {
      const parsed = JobExtractionSchema.safeParse(job)
      if (!parsed.success) throw new SavedJobError('invalid', 'This page’s analysis can’t be saved. Re-analyze the page and try again.')
      const tx = (await db()).transaction('savedJobs', 'readwrite')
      const record = withDefaults(await tx.store.get(id))
      if (!record) throw new SavedJobError('not_found', 'This saved job no longer exists.')
      if (parsed.data.canonicalUrl !== record.url) throw new SavedJobError('invalid', 'This page is a different posting from the saved job.')
      const fresh = newSavedJob(parsed.data, { id, now })
      const followPosting = record.deadlineSource !== 'user'
      const updated: SavedJob = {
        ...record,
        job: parsed.data,
        deadline: followPosting ? fresh.deadline : record.deadline,
        deadlineSource: followPosting ? fresh.deadlineSource : record.deadlineSource,
        copyUpdates: [...record.copyUpdates, now],
        keptVersion: null,
        updatedAt: now,
      }
      await tx.store.put(updated)
      await tx.done
      return updated
    },
    { announce: true },
  )
}

/** Remembers that the user kept the saved copy rather than this version of the page. */
export function keepSavedCopy(id: string, version: string): Promise<SavedJob> {
  return guard(
    async () => {
      if (!version || version.length > 64) throw new SavedJobError('invalid', 'This choice can’t be saved.')
      const tx = (await db()).transaction('savedJobs', 'readwrite')
      const record = withDefaults(await tx.store.get(id))
      if (!record) throw new SavedJobError('not_found', 'This saved job no longer exists.')
      const updated: SavedJob = { ...record, keptVersion: version }
      await tx.store.put(updated)
      await tx.done
      return updated
    },
    { announce: true },
  )
}

export function deleteSavedJob(id: string): Promise<void> {
  return guard(
    async () => {
      await (await db()).delete('savedJobs', id)
    },
    { announce: true },
  )
}
