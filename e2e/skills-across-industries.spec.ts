import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const ASHBY = 'https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22'
const fixture = (name: string) => path.resolve(import.meta.dirname, '../fixtures/resumes', name)

async function openProfile(panel: Page) {
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Your profile' }).click()
  await expect(panel.getByRole('heading', { name: 'Your profile' })).toBeVisible()
}

test('requirements without a recognized skill are flagged for review, and unknown profile skills are kept', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, ASHBY, 'ashby-research.html')
  const page = await context.newPage()
  await page.goto(ASHBY)
  const tabId = await tabIdFor(serviceWorker, ASHBY)

  const panel = await openExtensionPage('sidepanel', tabId)
  const outbound: string[] = []
  panel.on('request', (request) => {
    if (!/^(chrome-extension|data|blob):/.test(request.url())) outbound.push(request.url())
  })
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByTestId('job-title')).toHaveText('Machine Learning Research Intern')

  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByTestId('resume-file-input').setInputFiles(fixture('resume-text.pdf'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text'])

  // The requirement isn't dropped: it's counted out loud in the match card...
  await expect(panel.getByTestId('match-uncounted')).toHaveText(
    "1 requirement wasn't recognized as a skill and isn't counted; review it under Not counted in the skills card.",
  )
  // ...and quoted under Not counted for the applicant to check.
  await panel.getByTestId('keyword-coverage').getByRole('button', { name: /^Not counted/ }).click()
  const review = panel.getByTestId('keyword-coverage').getByTestId('requirements-to-review')
  await expect(review).toContainText("ApplyWise doesn't recognize a skill in these, so they aren't counted.")
  await expect(review.getByRole('listitem')).toHaveCount(1)
  await expect(review.getByRole('listitem')).toContainText('Preferred')
  await expect(review.getByRole('listitem')).toContainText('“Experience with CUDA or distributed training”')

  // A skill outside ApplyWise's collections is saved as typed, not discarded.
  await openProfile(panel)
  await panel.getByLabel('Skills').fill('python, discounted cash flow, Wound care')
  await expect(panel.getByTestId('recognized-skills').locator('[data-slot="badge"]')).toHaveText(['Python', 'DCF'])
  await expect(panel.getByTestId('unrecognized-skills').locator('[data-slot="badge"]')).toHaveText(['Wound care · Unrecognized'])
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await expect(panel.getByRole('status')).toHaveText('Saved')

  const stored = await serviceWorker.evaluate(async () => {
    const raw = (await chrome.storage.local.get('applywise-app'))['applywise-app']
    return JSON.parse(String(raw)).state.profile.skills
  })
  expect(stored).toEqual(['Python', 'DCF', 'Wound care'])

  await panel.reload()
  await openProfile(panel)
  await expect(panel.getByLabel('Skills')).toHaveValue('Python, DCF, Wound care')
  await expect(panel.getByTestId('unrecognized-skills')).toContainText('Wound care')

  expect(outbound).toEqual([])
})
