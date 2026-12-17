import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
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
  await detail.getByLabel('Status').selectOption('applied')
  await detail.getByLabel('Deadline').fill('2027-02-15')
  await expect(detail.getByText('The posting says Jan 31, 2027.')).toBeVisible()
  await detail.getByLabel('Notes').fill('Referred by Sam. Follow up after two weeks.')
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
  await expect(detail.getByLabel('Status')).toHaveValue('applied')
  await expect(detail.getByLabel('Deadline')).toHaveValue('2027-02-15')
  await expect(detail.getByLabel('Notes')).toHaveValue('Referred by Sam. Follow up after two weeks.')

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
  await detail.getByLabel('Resume used').selectOption({ label: 'resume-text' })
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')

  // Delete that resume version; the saved job still names it.
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByRole('button', { name: 'Delete resume-text' }).click()
  await panel.getByRole('button', { name: 'Delete version' }).click()
  await expect(panel.getByTestId('resume-name')).toHaveCount(0)
  // The Saved tab reopens on the job that was open.
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(detail.getByLabel('Resume used').locator('option:checked')).toHaveText('resume-text (deleted)')

  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  await panel.getByRole('button', { name: 'Delete all local data' }).click()
  await panel.getByRole('button', { name: 'Delete everything' }).click()
  await acceptConsent(panel)
  await panel.getByRole('tab', { name: 'Saved' }).click()
  await expect(panel.getByText('No saved applications yet')).toBeVisible()
})
