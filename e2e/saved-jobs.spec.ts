import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { GREENHOUSE_REVISIONS, revise } from '../src/test/fixtures'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const LEVER = 'https://jobs.lever.co/harbor-analytics/8f3c2a10-5b7e-4d2a-9c1e-2f4b6d8a0c11'
const ASHBY = 'https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22'
const RESUMES = path.resolve(import.meta.dirname, '../fixtures/resumes')

/** The side panel renders the job header twice (narrow and wide layouts); only one is visible. */
const saveButton = (page: Page) => page.locator('[data-testid="save-job"]:visible')

/** Records anything an extension page sends outside the extension. */
function recordOutbound(page: Page, outbound: string[]) {
  page.on('request', (request) => {
    const url = request.url()
    if (!/^(chrome-extension|data|blob):/.test(url)) outbound.push(url)
  })
}

test('save a job from the popup, track it in the side panel, edit, and delete it, all locally', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const tabId = await tabIdFor(serviceWorker, GREENHOUSE)
  const outbound: string[] = []

  const panel = await openExtensionPage('sidepanel', tabId)
  // More than two weeks before the posting's Jan 31 deadline, so it shows as a plain date.
  await panel.clock.setSystemTime(new Date(2026, 11, 1, 10))
  recordOutbound(panel, outbound)
  await acceptConsent(panel)
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(panel.getByText('No saved applications yet')).toBeVisible()
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByTestId('save-current')).toContainText('Software Engineering Intern, Summer 2027')

  // Saving in the popup updates the open side panel without a reload.
  const popup = await openExtensionPage('popup', tabId)
  recordOutbound(popup, outbound)
  await expect(popup.getByTestId('popup-job-title')).toBeVisible()
  await popup.getByTestId('save-job').click()
  await expect(popup.getByTestId('save-job')).toHaveAttribute('data-saved', 'true')
  await expect(popup.getByTestId('save-job')).toHaveText('Saved')

  const rows = panel.getByTestId('saved-job-row')
  await expect(rows).toHaveCount(1)
  await expect(panel.getByTestId('save-current')).toHaveCount(0)
  await expect(rows.first()).toContainText('Northwind Robotics · Boston, MA (Hybrid)')
  await expect(rows.first().getByTestId('saved-job-status')).toHaveText('Interested')
  await expect(rows.first()).toContainText('Apply by Jan 31, 2027')
  await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')

  // Saving the same posting again (scan bar) can't create a second record.
  await panel.getByRole('tab', { name: 'Overview' }).click()
  await saveButton(panel).click()
  await expect(panel.getByTestId('saved-job-detail')).toBeVisible()
  await expect(panel.getByRole('tab', { name: 'Saved' })).toHaveAttribute('aria-selected', 'true')

  // Edit status, deadline, and notes.
  const detail = panel.getByTestId('saved-job-detail')
  await expect(detail.getByTestId('saved-job-title')).toHaveText('Software Engineering Intern, Summer 2027')
  await expect(detail.getByText('Sponsorship explicitly unavailable')).toBeVisible()
  await expect(detail.getByText('From the posting.')).toBeVisible()
  await detail.getByLabel('Status', { exact: true }).selectOption('applied')
  await detail.getByLabel('Deadline', { exact: true }).fill('2027-02-15')
  await expect(detail.getByText('The posting says Jan 31, 2027.')).toBeVisible()
  await detail.getByLabel('Notes', { exact: true }).fill('Referred by Sam. Follow up after two weeks.')
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')
  await expect(detail.getByText('Added by you.')).toBeVisible()

  await detail.getByRole('button', { name: 'All saved jobs' }).click()
  await expect(rows.first().getByTestId('saved-job-status')).toHaveText('Applied')
  await expect(rows.first()).toContainText('Apply by Feb 15, 2027')

  // Everything survives a reload of the panel.
  await panel.reload()
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await rows.first().click()
  await expect(detail.getByLabel('Status', { exact: true })).toHaveValue('applied')
  await expect(detail.getByLabel('Deadline', { exact: true })).toHaveValue('2027-02-15')
  await expect(detail.getByLabel('Notes', { exact: true })).toHaveValue('Referred by Sam. Follow up after two weeks.')

  // Deleting asks once more, then removes it everywhere.
  await detail.getByRole('button', { name: 'Delete', exact: true }).click()
  await detail.getByRole('button', { name: 'Keep it' }).click()
  await expect(detail).toBeVisible()
  await detail.getByRole('button', { name: 'Delete', exact: true }).click()
  await detail.getByRole('button', { name: 'Delete this job' }).click()
  await expect(panel.getByText('No saved applications yet')).toBeVisible()
  await expect(popup.getByTestId('save-job')).toHaveAttribute('data-saved', 'false')

  expect(outbound).toEqual([])
})

test('the resume used is remembered, even after that version is deleted; Delete all local data clears saved jobs', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await acceptConsent(panel)

  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByTestId('resume-file-input').setInputFiles(path.join(RESUMES, 'resume-text.pdf'))
  await expect(panel.getByTestId('resume-name').getByText('resume-text', { exact: true })).toBeVisible()

  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await saveButton(panel).click()
  await saveButton(panel).click()
  const detail = panel.getByTestId('saved-job-detail')
  await detail.getByLabel('Resume used', { exact: true }).selectOption({ label: 'resume-text' })
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')

  // Delete that resume version; the saved job still names it.
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByRole('button', { name: 'Delete resume-text' }).click()
  await panel.getByRole('button', { name: 'Delete version' }).click()
  await expect(panel.getByTestId('resume-name')).toHaveCount(0)
  // The Saved tab reopens on the job that was open.
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(detail.getByLabel('Resume used', { exact: true }).locator('option:checked')).toHaveText('resume-text (deleted)')

  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  await panel.getByRole('button', { name: 'Delete all local data' }).click()
  await panel.getByRole('button', { name: 'Delete everything' }).click()
  await acceptConsent(panel)
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(panel.getByText('No saved applications yet')).toBeVisible()
})

test('tick the checklist, find jobs by search, status, and sort, see deadlines coming up, and export a CSV', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  await serveFixture(context, LEVER, 'lever-newgrad.html')
  await serveFixture(context, ASHBY, 'ashby-research.html')
  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  // Two days before the Greenhouse posting's Jan 31 deadline.
  await panel.clock.setSystemTime(new Date(2027, 0, 29, 10))
  const outbound: string[] = []
  recordOutbound(panel, outbound)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()

  // The Checklist tab offers ticks once the job is saved.
  await panel.getByRole('tab', { name: 'Checklist' }).click()
  const items = panel.getByTestId('checklist-items')
  await expect(items.getByTestId('checklist-tick')).toHaveCount(0)
  await panel.getByTestId('checklist-save-prompt').getByTestId('save-job').click()
  await expect(panel.getByTestId('checklist-save-prompt')).toHaveCount(0)
  await panel.getByRole('tab', { name: 'Checklist' }).click()
  await expect(items.getByTestId('checklist-tick')).toHaveCount(9)
  await expect(panel.getByTestId('checklist-progress')).toHaveText('0 of 9 done')
  await items.getByTestId('checklist-tick').nth(0).check()
  await items.getByTestId('checklist-tick').nth(2).check()
  await expect(panel.getByTestId('checklist-progress')).toHaveText('2 of 9 done')
  await expect(panel.getByTestId('section-badge').or(panel.locator('[data-slot="badge"]', { hasText: 'of 9 done' }))).toHaveText('2 of 9 done')

  // The saved job shows the same ticks; ticking there keeps unsaved typing in the form.
  await panel.getByRole('button', { name: 'Open it in Saved' }).click()
  const detail = panel.getByTestId('saved-job-detail')
  const checklist = detail.getByTestId('saved-job-checklist')
  await expect(checklist.getByTestId('checklist-progress')).toHaveText('2 of 9 done')
  await expect(detail.getByTestId('saved-job-cue')).toHaveText('Due in 2 days')
  await detail.getByLabel('Notes', { exact: true }).fill('Draft cover letter tonight')
  await checklist.getByTestId('checklist-tick').nth(2).uncheck()
  await checklist.getByTestId('checklist-tick').nth(5).check()
  await expect(checklist.getByTestId('checklist-progress')).toHaveText('2 of 9 done')
  await expect(detail.getByLabel('Notes', { exact: true })).toHaveValue('Draft cover letter tonight')
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')

  // Ticks survive a reload, in both places.
  await panel.reload()
  await panel.clock.setSystemTime(new Date(2027, 0, 29, 10))
  await panel.getByRole('tab', { name: 'Checklist' }).click()
  await expect(items.getByTestId('checklist-tick').nth(0)).toBeChecked()
  await expect(items.getByTestId('checklist-tick').nth(2)).not.toBeChecked()
  await expect(items.getByTestId('checklist-tick').nth(5)).toBeChecked()

  // Save two more jobs from the same tab.
  for (const url of [LEVER, ASHBY]) {
    await job.goto(url)
    await panel.getByRole('button', { name: 'Re-analyze page' }).click()
    await expect(panel.getByTestId('job-chip').filter({ visible: true })).toContainText(url === LEVER ? 'Harbor Analytics' : 'Cobalt Aerospace')
    await expect(saveButton(panel)).toHaveAttribute('data-saved', 'false')
    await saveButton(panel).click()
    await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')
  }
  // The Saved tab reopens on the job that was open; mark the Lever job as applied.
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await detail.getByRole('button', { name: 'All saved jobs' }).click()
  const rows = panel.getByTestId('saved-job-row')
  const titles = () => rows.locator('span.font-semibold.truncate')
  await expect(rows).toHaveCount(3)
  await rows.filter({ hasText: 'Harbor Analytics' }).click()
  await detail.getByLabel('Status', { exact: true }).selectOption('applied')
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')
  await detail.getByRole('button', { name: 'All saved jobs' }).click()

  // Deadline cues: Greenhouse is due in 2 days; the Ashby posting said Dec 1, 2026.
  const comingUp = panel.getByTestId('coming-up')
  await expect(comingUp).toContainText('Due in 2 days')
  await expect(comingUp).toContainText('Software Engineering Intern, Summer 2027 · Northwind Robotics')
  await expect(comingUp).toContainText('1 deadline has passed on jobs you haven’t applied to yet.')
  const greenhouseRow = rows.filter({ hasText: 'Northwind Robotics' })
  await expect(greenhouseRow.getByTestId('saved-job-deadline')).toHaveText('Due in 2 days')
  await expect(greenhouseRow.getByTestId('saved-job-checklist')).toContainText('2/9')
  await expect(rows.filter({ hasText: 'Cobalt Aerospace' }).getByTestId('saved-job-deadline')).toHaveText('Deadline passed')
  await expect(rows.filter({ hasText: 'Harbor Analytics' }).getByTestId('saved-job-deadline')).toHaveText('No deadline')

  // Search covers title, company, and notes.
  const search = panel.getByLabel('Search saved jobs')
  await search.fill('harbor')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Data Analyst, New Grad 2027')
  await expect(panel.getByTestId('saved-job-count')).toHaveText('Showing 1 of 3')
  await search.fill('cover letter')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Northwind Robotics')
  await search.fill('nothing like this')
  await expect(panel.getByText('No saved jobs match')).toBeVisible()
  await panel.getByRole('button', { name: 'Clear search and filter' }).click()
  await expect(rows).toHaveCount(3)

  // Filter by status; each option shows its count.
  const filter = panel.getByLabel('Filter by status')
  await expect(filter.locator('option[value="applied"]')).toHaveText('Applied (1)')
  await filter.selectOption('applied')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Data Analyst, New Grad 2027')
  await filter.selectOption('all')

  // Sort by company, then by deadline (jobs without one last).
  await panel.getByLabel('Sort').selectOption('company')
  await expect(titles()).toHaveText(['Machine Learning Research Intern', 'Data Analyst, New Grad 2027', 'Software Engineering Intern, Summer 2027'])
  await panel.getByLabel('Sort').selectOption('deadline')
  await expect(titles()).toHaveText(['Machine Learning Research Intern', 'Software Engineering Intern, Summer 2027', 'Data Analyst, New Grad 2027'])

  // Export every saved job as a CSV file.
  const download = panel.waitForEvent('download')
  await panel.getByRole('button', { name: 'Export CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('applywise-saved-jobs-2027-01-29.csv')
  const csv = readFileSync((await file.path())!, 'utf8').replace(/^\uFEFF/, '').split('\r\n')
  expect(csv[0]).toBe('Job title,Company,Location,Status,Deadline,Resume used,Checklist done,Notes,Saved on,Last updated,Posting link')
  expect(csv.filter(Boolean)).toHaveLength(4)
  const greenhouseLine = csv.find((line) => line.startsWith('"Software Engineering Intern, Summer 2027"'))
  expect(greenhouseLine).toContain('Northwind Robotics,')
  expect(greenhouseLine).toContain(',Interested,2027-01-31,,2 of 9,Draft cover letter tonight,2027-01-29,2027-01-29,')
  expect(greenhouseLine?.endsWith(GREENHOUSE)).toBe(true)
  expect(csv.find((line) => line.startsWith('"Data Analyst, New Grad 2027"'))).toContain(',Applied,')

  expect(outbound).toEqual([])
})

test('a saved posting that changed says what changed; keep the old copy or update it, and see the history', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  const original = readFileSync(path.resolve(import.meta.dirname, '../fixtures/pages/greenhouse-intern.html'), 'utf8')
  let html = original
  await context.route(GREENHOUSE, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: html }))
  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await panel.clock.setSystemTime(new Date(2027, 0, 10, 9))
  const outbound: string[] = []
  recordOutbound(panel, outbound)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await saveButton(panel).click()
  await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')
  const changes = panel.getByTestId('page-changes')
  await expect(changes).toHaveCount(0)

  // Apply, write a note, and tick an item before the employer edits the posting.
  await saveButton(panel).click()
  const detail = panel.getByTestId('saved-job-detail')
  await detail.getByLabel('Status', { exact: true }).selectOption('applied')
  await detail.getByLabel('Notes', { exact: true }).fill('Applied through the careers site.')
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')
  await detail.getByTestId('saved-job-checklist').getByTestId('checklist-tick').first().check()

  // The posting changes; re-analyzing it shows what changed, on any tab.
  html = revise(original, GREENHOUSE_REVISIONS)
  await job.reload()
  await panel.getByRole('tab', { name: 'Overview' }).click()
  await panel.getByRole('button', { name: 'Re-analyze page' }).click()
  await expect(changes).toContainText('This posting changed since you saved it')
  await expect(changes).toContainText('3 changes: Deadline changed; Sponsorship changed; …')
  await changes.getByRole('button', { name: 'Show what changed' }).click()
  const items = changes.getByTestId('page-change')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText('Deadline changed')
  await expect(items.nth(0)).toContainText('Jan 31, 2027 → Feb 14, 2027')
  await expect(items.nth(0)).toContainText('Saved copyApplications close on January 31, 2027.')
  await expect(items.nth(0)).toContainText('Page nowApplications close on February 14, 2027.')
  await expect(items.nth(1)).toContainText('Sponsorship explicitly unavailable → Sponsorship explicitly available')
  await expect(items.nth(2)).toContainText('Requirements: 1 requirement added, 1 requirement removed')
  await expect(items.nth(2)).toContainText('Experience with SQL databases')

  // Keep the old one: not asked again for this version, even after a reload.
  await changes.getByRole('button', { name: 'Keep the old one' }).click()
  await expect(changes).toHaveCount(0)
  await expect(panel.getByTestId('page-changes-done')).toHaveText('Kept the saved copy.')
  await panel.reload()
  await panel.clock.setSystemTime(new Date(2027, 0, 12, 9))
  await panel.getByRole('button', { name: /Scan current tab|Re-analyze page/ }).first().click()
  await expect(panel.getByTestId('job-chip').filter({ visible: true })).toBeVisible()
  await expect(changes).toHaveCount(0)

  // Another edit to the page asks again; this time update the saved copy.
  html = revise(html, [['<p>Applications close', '<p>Interviews start in February.</p>\n      <p>Applications close']])
  await job.reload()
  await panel.getByRole('button', { name: 'Re-analyze page' }).click()
  await expect(changes).toContainText('4 changes')
  await changes.getByRole('button', { name: 'Update saved copy' }).click()
  await expect(changes).toHaveCount(0)
  await expect(panel.getByTestId('page-changes-done')).toHaveText('Saved copy updated.')

  // The saved job now has the new details; the user's own status, notes, and ticks stay.
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(detail.getByText('Sponsorship explicitly available')).toBeVisible()
  await expect(detail.getByLabel('Deadline', { exact: true })).toHaveValue('2027-02-14')
  await expect(detail.getByText('From the posting.')).toBeVisible()
  await expect(detail.getByLabel('Status', { exact: true })).toHaveValue('applied')
  await expect(detail.getByLabel('Notes', { exact: true })).toHaveValue('Applied through the careers site.')
  await expect(detail.getByTestId('saved-job-checklist').getByTestId('checklist-progress')).toHaveText('1 of 9 done')
  await expect(detail).toContainText('Saved Jan 10, 2027 from Greenhouse, saved copy updated Jan 12, 2027.')

  // History, oldest first.
  const events = detail.getByTestId('timeline-event')
  await expect(events).toHaveCount(3)
  await expect(events.nth(0)).toContainText('Saved as Interested')
  await expect(events.nth(0)).toContainText('Jan 10, 2027')
  await expect(events.nth(1)).toContainText('Status: Applied')
  await expect(events.nth(2)).toContainText('Saved copy updated from the posting')
  await expect(events.nth(2)).toContainText('Jan 12, 2027')

  expect(outbound).toEqual([])
})
