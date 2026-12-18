import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import type { JobExtraction } from '@/domain/job'
import { MAX_NOTES, MAX_SAVED_JOBS, SavedJobError, SavedJobSchema } from '@/domain/saved-job'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { FIXTURE_URLS, GREENHOUSE_REVISIONS, loadFixture, loadHtml, readFixture, revise } from '@/test/fixtures'
import { db, resetDbForTests } from './db'
import {
  deleteSavedJob,
  findSavedJob,
  getSavedJob,
  keepSavedCopy,
  listSavedJobs,
  newSavedJob,
  onSavedJobsChanged,
  saveJob,
  setChecklistItem,
  updateSavedCopy,
  updateSavedJob,
} from './saved-jobs'

function greenhouse(): JobExtraction {
  const { href } = loadFixture('greenhouse-intern')
  return buildJobExtraction(capturePage(document, href, true))
}

function withDeadline(job: JobExtraction, value: string | null): JobExtraction {
  return {
    ...job,
    deadline: value ? { ...job.deadline, value, status: 'found' } : { ...job.deadline, value: null, status: 'not_found', evidence: [] },
  }
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    if (error instanceof SavedJobError) return error.code
    throw error
  }
  return 'ok'
}

const edit = { status: 'interested', deadline: null, notes: '', resume: null } as const

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  resetDbForTests()
})

describe('saving a job', () => {
  it('keeps a full copy of the analysis, starts as Interested, and takes the posting deadline', async () => {
    const job = greenhouse()
    expect(job.deadline.value).toBe('2027-01-31')

    const saved = await saveJob(job, { id: 'a', now: 1000 })
    expect(saved).toMatchObject({
      id: 'a',
      url: job.canonicalUrl,
      status: 'interested',
      history: [{ status: 'interested', at: 1000 }],
      deadline: '2027-01-31',
      deadlineSource: 'posting',
      notes: '',
      resume: null,
      savedAt: 1000,
      updatedAt: 1000,
    })
    expect(saved.job).toEqual(job)
    expect(SavedJobSchema.parse(await getSavedJob('a'))).toEqual(saved)
  })

  it('leaves the deadline empty when the posting has none or states an impossible date', () => {
    expect(newSavedJob(withDeadline(greenhouse(), null)).deadline).toBeNull()
    const impossible = newSavedJob(withDeadline(greenhouse(), '2027-02-30'))
    expect(impossible.deadline).toBeNull()
    expect(impossible.deadlineSource).toBeNull()
  })

  it('saves a posting only once, even if Save is pressed twice', async () => {
    const job = greenhouse()
    const [first, second] = await Promise.all([saveJob(job, { id: 'a' }), saveJob(job, { id: 'b' })])
    expect(second.id).toBe(first.id)
    expect(await listSavedJobs()).toHaveLength(1)
    expect((await findSavedJob(job.canonicalUrl))?.id).toBe(first.id)
  })

  it(`stops at ${MAX_SAVED_JOBS} saved jobs and writes nothing`, async () => {
    const database = await db()
    const template = newSavedJob(greenhouse())
    for (let i = 0; i < MAX_SAVED_JOBS; i++) {
      await database.put('savedJobs', { ...template, id: `j${i}`, url: `https://example.com/jobs/${i}` })
    }
    expect(await codeOf(saveJob(greenhouse()))).toBe('limit_reached')
    expect(await database.count('savedJobs')).toBe(MAX_SAVED_JOBS)
  })

  it('lists the most recently changed first', async () => {
    const job = greenhouse()
    await saveJob(job, { id: 'old', now: 1 })
    await saveJob({ ...job, canonicalUrl: 'https://example.com/other' }, { id: 'new', now: 2 })
    expect((await listSavedJobs()).map((saved) => saved.id)).toEqual(['new', 'old'])
    await updateSavedJob('old', { ...edit, notes: 'touched' }, 3)
    expect((await listSavedJobs()).map((saved) => saved.id)).toEqual(['old', 'new'])
  })
})

describe('editing a saved job', () => {
  it('records each new status in the history, and only when it changes', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1 })
    await updateSavedJob('a', { ...edit, status: 'applied', deadline: '2027-01-31' }, 2)
    await updateSavedJob('a', { ...edit, status: 'applied', deadline: '2027-01-31', notes: 'Referred by Sam' }, 3)
    const saved = await updateSavedJob('a', { ...edit, status: 'interview', deadline: '2027-01-31' }, 4)
    expect(saved.history).toEqual([
      { status: 'interested', at: 1 },
      { status: 'applied', at: 2 },
      { status: 'interview', at: 4 },
    ])
    expect(saved.updatedAt).toBe(4)
  })

  it("marks a changed deadline as the user's, and a cleared one as none", async () => {
    await saveJob(greenhouse(), { id: 'a' })
    const kept = await updateSavedJob('a', { ...edit, deadline: '2027-01-31' })
    expect(kept.deadlineSource).toBe('posting')
    const moved = await updateSavedJob('a', { ...edit, deadline: '2027-02-15' })
    expect(moved).toMatchObject({ deadline: '2027-02-15', deadlineSource: 'user' })
    const cleared = await updateSavedJob('a', edit)
    expect(cleared).toMatchObject({ deadline: null, deadlineSource: null })
  })

  it('stores notes and the resume used', async () => {
    await saveJob(greenhouse(), { id: 'a' })
    const saved = await updateSavedJob('a', { ...edit, notes: 'Recruiter: Dana', resume: { id: 'r1', name: 'Tech resume' } })
    expect(saved).toMatchObject({ notes: 'Recruiter: Dana', resume: { id: 'r1', name: 'Tech resume' } })
  })

  it('refuses invalid edits without changing anything', async () => {
    const original = await saveJob(greenhouse(), { id: 'a' })
    expect(await codeOf(updateSavedJob('a', { ...edit, notes: 'x'.repeat(MAX_NOTES + 1) }))).toBe('invalid')
    expect(await codeOf(updateSavedJob('a', { ...edit, deadline: '2027-13-01' }))).toBe('invalid')
    expect(await codeOf(updateSavedJob('a', { ...edit, status: 'hired' as never }))).toBe('invalid')
    expect(await getSavedJob('a')).toEqual(original)
  })

  it('reports a job that was deleted elsewhere', async () => {
    expect(await codeOf(updateSavedJob('missing', edit))).toBe('not_found')
  })
})

describe('checklist ticks', () => {
  it('ticks and unticks items, and keeps them through a form edit', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    expect((await getSavedJob('a'))!.checklist).toEqual([])

    await setChecklistItem('a', 'form-0', true, 2000)
    await setChecklistItem('a', 'posting-Cover letter', true, 3000)
    const ticked = await getSavedJob('a')
    expect(ticked).toMatchObject({ checklist: ['form-0', 'posting-Cover letter'], updatedAt: 3000 })

    await updateSavedJob('a', { ...edit, notes: 'Started' }, 4000)
    expect((await getSavedJob('a'))!.checklist).toEqual(['form-0', 'posting-Cover letter'])

    await setChecklistItem('a', 'form-0', false, 5000)
    expect((await getSavedJob('a'))!.checklist).toEqual(['posting-Cover letter'])
  })

  it('does nothing when the item is already in that state', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    await setChecklistItem('a', 'form-0', true, 2000)
    const again = await setChecklistItem('a', 'form-0', true, 3000)
    expect(again).toMatchObject({ checklist: ['form-0'], updatedAt: 2000 })
    await setChecklistItem('a', 'form-9', false, 4000)
    expect(await getSavedJob('a')).toMatchObject({ checklist: ['form-0'], updatedAt: 2000 })
  })

  it('refuses empty ids and missing jobs', async () => {
    await saveJob(greenhouse(), { id: 'a' })
    expect(await codeOf(setChecklistItem('a', '', true))).toBe('invalid')
    expect(await codeOf(setChecklistItem('a', 'x'.repeat(201), true))).toBe('invalid')
    expect(await codeOf(setChecklistItem('missing', 'form-0', true))).toBe('not_found')
  })

  it('reads jobs saved before ticks existed as having none', async () => {
    const job = greenhouse()
    const { checklist: _, ...legacy } = newSavedJob(job, { id: 'old', now: 1000 })
    await (await db()).put('savedJobs', legacy as never)

    expect((await getSavedJob('old'))!.checklist).toEqual([])
    expect((await findSavedJob(job.canonicalUrl))!.checklist).toEqual([])
    expect((await listSavedJobs())[0]!.checklist).toEqual([])
    expect((await saveJob(job)).checklist).toEqual([])
    await updateSavedJob('old', edit, 2000)
    expect(SavedJobSchema.parse(await (await db()).get('savedJobs', 'old')).checklist).toEqual([])
    await setChecklistItem('old', 'form-1', true, 3000)
    expect((await getSavedJob('old'))!.checklist).toEqual(['form-1'])
  })
})

describe('updating or keeping the saved copy', () => {
  function revisedGreenhouse(): JobExtraction {
    const { href } = loadHtml(revise(readFixture('greenhouse-intern'), GREENHOUSE_REVISIONS), FIXTURE_URLS['greenhouse-intern'])
    return buildJobExtraction(capturePage(document, href, true))
  }

  it('replaces the snapshot and follows the posting’s new deadline, keeping everything the user set', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    await updateSavedJob('a', { status: 'preparing', deadline: '2027-01-31', notes: 'Ask Sam', resume: { id: 'r', name: 'CV' } }, 2000)
    await setChecklistItem('a', 'form-0', true, 3000)
    await keepSavedCopy('a', 'older-version')

    const revised = revisedGreenhouse()
    const updated = await updateSavedCopy('a', revised, 4000)
    expect(updated).toMatchObject({
      status: 'preparing',
      notes: 'Ask Sam',
      resume: { id: 'r', name: 'CV' },
      checklist: ['form-0'],
      deadline: '2027-02-14',
      deadlineSource: 'posting',
      copyUpdates: [4000],
      keptVersion: null,
      updatedAt: 4000,
      savedAt: 1000,
    })
    expect(updated.job.contentHash).toBe(revised.contentHash)
    expect(updated.history.map((h) => h.status)).toEqual(['interested', 'preparing'])
    expect(SavedJobSchema.parse(await getSavedJob('a'))).toEqual(updated)
  })

  it('keeps a deadline the user entered', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    await updateSavedJob('a', { ...edit, deadline: '2027-01-20' }, 2000)
    const updated = await updateSavedCopy('a', revisedGreenhouse(), 3000)
    expect(updated).toMatchObject({ deadline: '2027-01-20', deadlineSource: 'user' })
  })

  it('refuses a different posting or a missing job, and changes nothing', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    const before = await getSavedJob('a')
    const other = { ...revisedGreenhouse(), canonicalUrl: 'https://jobs.example.com/other' }
    expect(await codeOf(updateSavedCopy('a', other))).toBe('invalid')
    expect(await codeOf(updateSavedCopy('a', { ...greenhouse(), title: 'not a field' } as never))).toBe('invalid')
    expect(await codeOf(updateSavedCopy('missing', greenhouse()))).toBe('not_found')
    expect(await getSavedJob('a')).toEqual(before)
  })

  it('remembers the version the user chose to keep, without counting it as an edit', async () => {
    await saveJob(greenhouse(), { id: 'a', now: 1000 })
    const kept = await keepSavedCopy('a', 'v123')
    expect(kept).toMatchObject({ keptVersion: 'v123', updatedAt: 1000, copyUpdates: [] })
    expect(await codeOf(keepSavedCopy('a', ''))).toBe('invalid')
    expect(await codeOf(keepSavedCopy('missing', 'v1'))).toBe('not_found')
  })

  it('reads jobs saved before 6.3 as never updated or kept', async () => {
    const { copyUpdates: _a, keptVersion: _b, ...legacy } = newSavedJob(greenhouse(), { id: 'old', now: 1000 })
    await (await db()).put('savedJobs', legacy as never)
    expect(await getSavedJob('old')).toMatchObject({ copyUpdates: [], keptVersion: null })
    expect((await updateSavedCopy('old', greenhouse(), 2000)).copyUpdates).toEqual([2000])
  })
})

describe('deleting and change notices', () => {
  it('deletes the whole record', async () => {
    const job = greenhouse()
    await saveJob(job, { id: 'a' })
    await deleteSavedJob('a')
    expect(await getSavedJob('a')).toBeUndefined()
    expect(await findSavedJob(job.canonicalUrl)).toBeUndefined()
  })

  it('tells other open pages when saved jobs change', async () => {
    let notices = 0
    const stop = onSavedJobsChanged(() => notices++)
    await saveJob(greenhouse(), { id: 'a' })
    await updateSavedJob('a', edit)
    await setChecklistItem('a', 'form-0', true)
    await updateSavedCopy('a', greenhouse())
    await keepSavedCopy('a', 'v1')
    await deleteSavedJob('a')
    await new Promise((resolve) => setTimeout(resolve, 20))
    stop()
    expect(notices).toBe(6)
  })
})
