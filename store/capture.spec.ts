import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from '../e2e/fixtures'
import { promoTilePage, screenshotPage } from './compose'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const LEVER = 'https://jobs.lever.co/harbor-analytics/8f3c2a10-5b7e-4d2a-9c1e-2f4b6d8a0c11'
const ASHBY = 'https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22'
const RESUMES = path.resolve(import.meta.dirname, '../fixtures/resumes')
const OUT = path.resolve(import.meta.dirname)

const saveButton = (panel: Page) => panel.locator('[data-testid="save-job"]:visible')

test('store images', async ({ context, serviceWorker, openExtensionPage }) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  await serveFixture(context, LEVER, 'lever-newgrad.html')
  await serveFixture(context, ASHBY, 'ashby-research.html')

  const job = await context.newPage()
  await job.setViewportSize({ width: 820, height: 564 })
  await job.goto(GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await panel.setViewportSize({ width: 400, height: 640 })
  await panel.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await panel.clock.setSystemTime(new Date(2026, 10, 20, 10))
  await acceptConsent(panel)

  // The store version has no AI features.
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(panel.getByLabel(/AI analysis/)).toHaveCount(0)
  await panel.getByRole('button', { name: 'Back' }).click()

  // A profile and two resume versions, as a student would set them up.
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Your profile' }).click()
  await panel.getByLabel('Highest degree (completed or in progress)').selectOption('bachelor')
  await panel.getByLabel('Currently enrolled').selectOption('yes')
  await panel.getByLabel('Field of study').fill('Computer Science')
  await panel.getByLabel('Graduation (expected or actual)').fill('2028-05')
  await panel.getByLabel('GPA', { exact: true }).fill('3.6')
  await panel.getByLabel('Skills').fill('python, java, C++, Linux, git, ROS')
  await panel.getByLabel('Status in the U.S.').selectOption('f1_cpt_opt')
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await panel.getByRole('button', { name: 'Back' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByTestId('resume-file-input').setInputFiles(path.join(RESUMES, 'resume-text.pdf'))
  await expect(panel.getByTestId('resume-version')).toHaveCount(1)
  await panel.getByTestId('resume-file-input').setInputFiles(path.join(RESUMES, 'resume-data.docx'))
  await expect(panel.getByTestId('resume-version')).toHaveCount(2)

  await panel.getByRole('tab', { name: 'Overview' }).click()
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(saveButton(panel)).toBeVisible()

  /**
   * Composes one screenshot. `scrollTo` names text in the panel to scroll to the top of the view:
   * the card that holds it, or with `row`, the text itself.
   */
  async function shoot(file: string, tab: string, title: string, subtitle: string, { url = GREENHOUSE, scrollTo = '', row = false } = {}) {
    await panel.getByRole('tab', { name: tab }).click()
    await panel.evaluate(() => window.scrollTo(0, 0))
    if (scrollTo) {
      await panel
        .getByText(scrollTo, { exact: true })
        .first()
        .evaluate((el, row) => {
          const target = row ? el : (el.closest('[data-slot="card"]') ?? el)
          window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - (row ? 140 : 12))
        }, row)
    }
    await panel.waitForTimeout(300)
    const composed = await context.newPage()
    await composed.setViewportSize({ width: 1280, height: 800 })
    await composed.setContent(screenshotPage({ title, subtitle, url, page: await job.screenshot(), panel: await panel.screenshot() }))
    await composed.evaluate(() => document.fonts.ready)
    await composed.screenshot({ path: path.join(OUT, 'screenshots', file) })
    await composed.close()
  }

  await shoot(
    '1-overview.png',
    'Overview',
    'Know a job before you apply',
    'Requirements, pay, and deadline from the posting, each with the quote it came from.',
  )
  await shoot(
    '2-eligibility.png',
    'Eligibility',
    'See how you compare',
    "Your optional profile, checked against the posting's requirements, including what it says about visa sponsorship.",
    { scrollTo: 'Visa sponsorship', row: true },
  )
  await shoot(
    '3-resume.png',
    'Resume',
    'Pick the right resume',
    'Keyword coverage for each resume version, and which one fits this posting best.',
    { scrollTo: 'Skill-coverage recommendation' },
  )

  await panel.getByRole('tab', { name: 'Overview' }).click()
  await saveButton(panel).click()
  await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')
  await panel.getByRole('tab', { name: 'Checklist' }).click()
  const ticks = panel.getByTestId('checklist-items').getByTestId('checklist-tick')
  await ticks.nth(0).check()
  await ticks.nth(1).check()
  await shoot(
    '4-checklist.png',
    'Checklist',
    'Have everything ready',
    'A checklist of the documents and questions this application asks for.',
  )

  // Two more saved jobs, one already applied to.
  for (const url of [LEVER, ASHBY]) {
    await job.goto(url)
    await panel.getByRole('tab', { name: 'Overview' }).click()
    await panel.getByRole('button', { name: 'Re-analyze page' }).click()
    await expect(saveButton(panel)).toHaveAttribute('data-saved', 'false')
    await saveButton(panel).click()
    await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')
  }
  await panel.getByRole('tab', { name: 'Saved' }).click()
  const detail = panel.getByTestId('saved-job-detail')
  if (await detail.isVisible()) await detail.getByRole('button', { name: 'All saved jobs' }).click()
  await panel.getByTestId('saved-job-row').filter({ hasText: 'Harbor Analytics' }).click()
  await detail.getByLabel('Status', { exact: true }).selectOption('applied')
  await detail.getByRole('button', { name: 'Save changes' }).click()
  await expect(detail.getByRole('status')).toHaveText('Saved')
  await detail.getByRole('button', { name: 'All saved jobs' }).click()
  await expect(panel.getByTestId('saved-job-row')).toHaveCount(3)
  await shoot(
    '5-saved.png',
    'Saved',
    'Track every application',
    'Status, deadline, notes, and checklist progress for each job you save. Stored only in your browser.',
    { url: ASHBY, scrollTo: 'Coming up' },
  )

  const tile = await context.newPage()
  await tile.setViewportSize({ width: 440, height: 280 })
  await tile.setContent(promoTilePage())
  await tile.evaluate(() => document.fonts.ready)
  await tile.screenshot({ path: path.join(OUT, 'promo-tile-440x280.png') })
})
