import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const fixture = (name: string) => path.resolve(import.meta.dirname, '../fixtures/resumes', name)
const DISCLAIMER =
  "Based only on which of this posting's skills ApplyWise detected in each version's text. It doesn't predict resume quality, ATS results, eligibility, or your chances of being hired."

async function openResumeTab(panel: Page) {
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await expect(panel.getByRole('heading', { name: 'Your resume versions' })).toBeVisible()
}

test('suggests a default version from skill coverage, explains ties, and never overrides the user’s choice', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const page = await context.newPage()
  await page.goto(GREENHOUSE)
  const tabId = await tabIdFor(serviceWorker, GREENHOUSE)

  const panel = await openExtensionPage('sidepanel', tabId)
  const outbound: string[] = []
  panel.on('request', (request) => {
    if (!/^(chrome-extension|data|blob):/.test(request.url())) outbound.push(request.url())
  })
  await acceptConsent(panel)
  await openResumeTab(panel)

  const input = panel.getByTestId('resume-file-input')
  await input.setInputFiles(fixture('resume-text.pdf'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text'])
  // No scanned posting yet: nothing to recommend.
  await expect(panel.getByTestId('version-recommendation')).toHaveCount(0)

  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  const card = panel.getByTestId('version-recommendation')
  // Labeled as skill coverage only, with what it does not predict.
  await expect(card).toContainText('Skill-coverage recommendation')
  await expect(card.getByTestId('recommendation-disclaimer')).toHaveText(DISCLAIMER)
  // One version: its counts, no comparison.
  await expect(card.getByTestId('recommended-name')).toHaveText('resume-text')
  await expect(card.getByTestId('recommendation-reasons')).toHaveText(
    'This is your only version. ApplyWise detected 4 of 5 required skills and 0 of 3 preferred skills in it.',
  )
  await expect(card.getByTestId('version-table')).toHaveCount(0)

  // The newer DOCX shows fewer required skills, so the older PDF is still the default.
  await input.setInputFiles(fixture('resume-data.docx'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-data', 'resume-text'])
  await expect(card.getByRole('heading', { name: 'Which version to use' })).toBeVisible()
  await expect(card.getByTestId('recommended-name')).toHaveText('resume-text')
  await expect(card.getByTestId('recommendation-reasons').getByRole('listitem')).toHaveText([
    '4 of 5 required skills detected, more than any other version (next best: 2 of 5).',
    '0 of 3 preferred skills detected.',
    'Java and Linux were detected only in this version.',
  ])
  await expect(card.getByTestId('tie-note')).toHaveCount(0)
  const rows = card.getByTestId('version-row')
  await expect(rows).toHaveText([/^resume-textDefault4\/50\/3$/, /^resume-data2\/50\/3$/])

  // Excerpts from the posting and the resume explain why each distinguishing skill counted.
  await card.getByRole('button', { name: 'Show excerpts' }).click()
  const java = card.getByTestId('excerpt-Java')
  await expect(java).toContainText('“Experience with Python, Java, or C++ through coursework or projects”')
  await expect(java).toContainText('“Python, Java, TypeScript, React, SQL, Git, Linux”')
  await expect(java).toContainText('Resume · Section "Technical Skills"')
  await expect(card.getByTestId('excerpt-Linux')).toContainText('Familiarity with Git and Linux')

  // The coverage card keeps the user's choice; the recommendation doesn't change it.
  const coverage = panel.getByTestId('keyword-coverage')
  const versionSelect = coverage.getByLabel('Resume version')
  await expect(coverage.getByTestId('coverage-summary')).toHaveText('Required: 2 of 5 detected · Preferred: 0 of 3 detected')
  await versionSelect.selectOption({ label: 'resume-data' })

  // A copy with exactly the same skills ties: the newest upload becomes the default, and the tie is stated.
  await input.setInputFiles(fixture('resume-text-copy.docx'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text-copy', 'resume-data', 'resume-text'])
  await expect(card.getByTestId('recommended-name')).toHaveText('resume-text-copy')
  await expect(card.getByTestId('recommendation-reasons').getByRole('listitem')).toHaveText([
    '4 of 5 required skills and 0 of 3 preferred skills detected.',
    'Tied with “resume-text” on required and preferred skill coverage. The newest upload is shown as the default; this doesn\'t mean it\'s a better resume.',
  ])
  await expect(card.getByTestId('tie-note')).toHaveText(
    'These versions have the same skill coverage. The newest upload is only the default; compare either one before you choose.',
  )
  await expect(card.getByRole('button', { name: 'Show excerpts' })).toHaveCount(0)
  await expect(rows).toHaveText([/^resume-text-copyDefault4\/5/, /^resume-text4\/5/, /^resume-data2\/5/])

  // Still the version the user picked, even though a newer upload and a new default exist.
  await expect(versionSelect.locator('option:checked')).toHaveText('resume-data')
  await expect(coverage.getByTestId('coverage-summary')).toHaveText('Required: 2 of 5 detected · Preferred: 0 of 3 detected')

  // Only "Compare this version" switches it.
  await card.getByRole('button', { name: 'Compare this version' }).click()
  await expect(versionSelect.locator('option:checked')).toHaveText('resume-text-copy')
  await expect(coverage.getByTestId('coverage-summary')).toHaveText('Required: 4 of 5 detected · Preferred: 0 of 3 detected')
  await expect(coverage.getByTestId('coverage-C++').getByTestId('coverage-status')).toHaveText('Skill not detected')

  // After a reload the same versions give the same default.
  await panel.reload()
  await openResumeTab(panel)
  await expect(card.getByTestId('recommended-name')).toHaveText('resume-text-copy')
  await expect(card.getByTestId('tie-note')).toBeVisible()

  expect(outbound).toEqual([])
})
