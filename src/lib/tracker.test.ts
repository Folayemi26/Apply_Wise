import { describe, expect, it } from 'vitest'
import type { JobExtraction } from '@/domain/job'
import type { ApplicationStatus, SavedJob } from '@/domain/saved-job'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { newSavedJob } from '@/storage/saved-jobs'
import { loadFixture } from '@/test/fixtures'
import { checklistItems } from './summaries'
import {
  checklistProgress,
  comingUp,
  csvCell,
  csvFileName,
  daysUntil,
  deadlineCue,
  localIsoDate,
  overdue,
  savedJobsCsv,
  timelineEvents,
  viewSavedJobs,
} from './tracker'

const TODAY = '2027-01-10'

function greenhouse(): JobExtraction {
  const { href } = loadFixture('greenhouse-intern')
  return buildJobExtraction(capturePage(document, href, true))
}

const base = greenhouse()

function saved(
  id: string,
  {
    title = 'Engineer',
    company = 'Acme' as string | null,
    status = 'interested' as ApplicationStatus,
    deadline = null as string | null,
    notes = '',
    updatedAt = 0,
    checklist = [] as string[],
  } = {},
): SavedJob {
  const job: JobExtraction = {
    ...base,
    canonicalUrl: `https://jobs.example.com/${id}`,
    title: { ...base.title, value: title },
    company: { ...base.company, value: company },
  }
  return { ...newSavedJob(job, { id, now: updatedAt }), status, deadline, notes, checklist }
}

describe('dates', () => {
  it('counts calendar days, ignoring the time of day', () => {
    expect(daysUntil('2027-01-10', TODAY)).toBe(0)
    expect(daysUntil('2027-01-13', TODAY)).toBe(3)
    expect(daysUntil('2027-01-09', TODAY)).toBe(-1)
    expect(daysUntil('2027-03-15', '2027-03-13')).toBe(2) // across a daylight-saving change
    expect(daysUntil('2028-01-01', '2027-12-31')).toBe(1)
  })

  it("uses the user's own date, not UTC", () => {
    const zone = process.env.TZ
    process.env.TZ = 'America/Los_Angeles'
    try {
      // 11:30 pm in Los Angeles is already the next day in UTC.
      const lateEvening = new Date(2027, 0, 10, 23, 30).getTime()
      expect(new Date(lateEvening).toISOString().slice(0, 10)).toBe('2027-01-11')
      expect(localIsoDate(lateEvening)).toBe('2027-01-10')
      expect(csvFileName(lateEvening)).toBe('applywise-saved-jobs-2027-01-10.csv')
    } finally {
      if (zone === undefined) delete process.env.TZ
      else process.env.TZ = zone
    }
  })
})

describe('deadline cues', () => {
  const cue = (deadline: string | null, status: ApplicationStatus = 'interested') => deadlineCue({ deadline, status }, TODAY)

  it('counts down while the user is still preparing', () => {
    expect(cue('2027-01-09')).toEqual({ label: 'Deadline passed', tone: 'passed' })
    expect(cue('2027-01-10')).toEqual({ label: 'Due today', tone: 'urgent' })
    expect(cue('2027-01-11', 'preparing')).toEqual({ label: 'Due tomorrow', tone: 'urgent' })
    expect(cue('2027-01-13')).toEqual({ label: 'Due in 3 days', tone: 'urgent' })
    expect(cue('2027-01-14')).toEqual({ label: 'Due in 4 days', tone: 'soon' })
    expect(cue('2027-01-24')).toEqual({ label: 'Due in 14 days', tone: 'soon' })
    expect(cue('2027-01-25')).toEqual({ label: 'Apply by Jan 25, 2027', tone: 'neutral' })
    expect(cue(null)).toEqual({ label: 'No deadline', tone: 'neutral' })
  })

  it("doesn't flag deadlines once the user has applied or the job is closed", () => {
    for (const status of ['applied', 'online_assessment', 'interview', 'offer', 'rejected', 'withdrawn'] as const) {
      expect(cue('2027-01-09', status)).toEqual({ label: 'Apply by Jan 9, 2027', tone: 'neutral' })
      expect(cue('2027-01-10', status).tone).toBe('neutral')
    }
  })

  it('lists open deadlines in the next two weeks, soonest first, and counts the missed ones', () => {
    const jobs = [
      saved('later', { deadline: '2027-01-20' }),
      saved('today', { deadline: '2027-01-10', status: 'preparing' }),
      saved('far', { deadline: '2027-01-25' }),
      saved('applied', { deadline: '2027-01-11', status: 'applied' }),
      saved('missed', { deadline: '2027-01-02' }),
      saved('none'),
    ]
    expect(comingUp(jobs, TODAY).map((job) => job.id)).toEqual(['today', 'later'])
    expect(overdue(jobs, TODAY).map((job) => job.id)).toEqual(['missed'])
  })
})

describe('search, filter, and sort', () => {
  const jobs = [
    saved('a', { title: 'Data Analyst', company: 'Zenith', status: 'applied', deadline: '2027-02-01', updatedAt: 3, notes: 'Referral from Priya' }),
    saved('b', { title: 'Software Intern', company: 'acme', status: 'interested', deadline: null, updatedAt: 5 }),
    saved('c', { title: 'Nurse Residency', company: null, status: 'interested', deadline: '2027-01-15', updatedAt: 1 }),
    saved('d', { title: 'Product Designer', company: 'Bloom', status: 'interview', deadline: '2027-01-15', updatedAt: 4 }),
  ]
  const ids = (list: SavedJob[]) => list.map((job) => job.id)
  const view = (overrides = {}) => viewSavedJobs(jobs, { query: '', status: 'all', sort: 'updated', ...overrides })

  it('sorts by last update, by deadline with undated jobs last, and by company A to Z', () => {
    expect(ids(view())).toEqual(['b', 'd', 'a', 'c'])
    expect(ids(view({ sort: 'deadline' }))).toEqual(['d', 'c', 'a', 'b'])
    expect(ids(view({ sort: 'company' }))).toEqual(['b', 'd', 'a', 'c'])
  })

  it('searches title, company, and notes, ignoring case and word order', () => {
    expect(ids(view({ query: 'INTERN' }))).toEqual(['b'])
    expect(ids(view({ query: 'zenith' }))).toEqual(['a'])
    expect(ids(view({ query: 'priya referral' }))).toEqual(['a'])
    expect(ids(view({ query: 'analyst bloom' }))).toEqual([])
    expect(ids(view({ query: '   ' }))).toEqual(['b', 'd', 'a', 'c'])
  })

  it('filters by status, together with search', () => {
    expect(ids(view({ status: 'interested' }))).toEqual(['b', 'c'])
    expect(ids(view({ status: 'interested', query: 'nurse' }))).toEqual(['c'])
    expect(ids(view({ status: 'offer' }))).toEqual([])
  })

  it("doesn't reorder the list it was given", () => {
    const before = ids(jobs)
    view({ sort: 'company' })
    expect(ids(jobs)).toEqual(before)
  })
})

describe('checklist progress', () => {
  it('counts ticks for items in the saved posting only', () => {
    const items = checklistItems(base)
    expect(items.length).toBeGreaterThan(2)
    const job = saved('a', { checklist: [items[0]!.id, items[1]!.id, 'form-999'] })
    expect(checklistProgress(job)).toEqual({ done: 2, total: items.length })
    expect(checklistProgress(saved('b'))).toEqual({ done: 0, total: items.length })
  })
})

describe('history timeline', () => {
  it('starts with the save, then each status change and saved-copy update, oldest first', () => {
    const job: SavedJob = {
      ...saved('a', { updatedAt: 1000 }),
      history: [
        { status: 'interested', at: 1000 },
        { status: 'applied', at: 3000 },
        { status: 'interview', at: 5000 },
      ],
      copyUpdates: [4000],
    }
    expect(timelineEvents(job)).toEqual([
      { at: 1000, label: 'Saved as Interested', kind: 'saved', status: 'interested' },
      { at: 3000, label: 'Status: Applied', kind: 'status', status: 'applied' },
      { at: 4000, label: 'Saved copy updated from the posting', kind: 'copy' },
      { at: 5000, label: 'Status: Interview', kind: 'status', status: 'interview' },
    ])
  })
})

describe('CSV export', () => {
  it('quotes commas, quotes, and line breaks', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('Boston, MA')).toBe('"Boston, MA"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('line 1\nline 2')).toBe('"line 1\nline 2"')
    expect(csvCell(' padded ')).toBe('" padded "')
    expect(csvCell(null)).toBe('')
  })

  it("stops a spreadsheet from running a cell as a formula", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell('+1 555')).toBe("'+1 555")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@cmd')).toBe("'@cmd")
  })

  it('writes a header and one row per job, readable by Excel', () => {
    const items = checklistItems(base)
    const job = {
      ...saved('a', { status: 'applied', deadline: '2027-02-01', notes: 'Called, left "voicemail"', checklist: [items[0]!.id] }),
      resume: { id: 'r1', name: 'Resume – data' },
      savedAt: new Date(2027, 0, 2, 9).getTime(),
      updatedAt: new Date(2027, 0, 5, 9).getTime(),
    }
    const csv = savedJobsCsv([job])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe(
      'Job title,Company,Location,Status,Deadline,Resume used,Checklist done,Notes,Saved on,Last updated,Posting link',
    )
    expect(lines[1]).toBe(
      `Engineer,Acme,"${base.location.value}",Applied,2027-02-01,Resume – data,1 of ${items.length},"Called, left ""voicemail""",2027-01-02,2027-01-05,https://jobs.example.com/a`,
    )
    expect(lines[2]).toBe('')
    expect(savedJobsCsv([])).toBe(`\uFEFF${lines[0]}\r\n`)
  })
})
