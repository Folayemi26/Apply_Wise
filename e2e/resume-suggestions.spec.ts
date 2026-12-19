import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const fixture = (name: string) => path.resolve(import.meta.dirname, '../fixtures/resumes', name)

async function openProfile(panel: Page) {
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Your profile' }).click()
  await expect(panel.getByRole('heading', { name: 'Your profile' })).toBeVisible()
}

test('suggests only what other versions or the profile already show, with evidence, for the chosen version', async ({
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
  await panel.getByRole('button', { name: 'Scan current tab' }).click()

  await panel.getByRole('tab', { name: 'Resume' }).click()
  const input = panel.getByTestId('resume-file-input')
  await input.setInputFiles(fixture('resume-text.pdf'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text'])
  await input.setInputFiles(fixture('resume-data.docx'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-data', 'resume-text'])
  // The "Coming next" card is gone: suggestions and AI feedback are built.
  await expect(panel.getByText('Truthful suggestions')).toHaveCount(0)

  // Before a profile: suggestions from the other version only, and a hint about the profile.
  const card = panel.getByTestId('resume-suggestions')
  await expect(card.getByRole('heading', { name: 'resume-data' })).toBeVisible()
  await expect(card.getByTestId('suggestions-profile-hint')).toBeVisible()
  await expect(card.locator('[data-testid^="suggestion-"][data-kind]')).toHaveCount(2)

  await openProfile(panel)
  await panel.getByLabel('Graduation (expected or actual)').fill('2028-05')
  await panel.getByLabel('GPA', { exact: true }).fill('3.6')
  await panel.getByLabel('Skills').fill('Python, Docker')
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await expect(panel.getByRole('status')).toHaveText('Saved')
  await panel.getByRole('button', { name: 'Back' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()

  // The newest version (resume-data) is chosen by default. Java and Linux come from the other version,
  // Docker from the profile, and the GPA because the profile meets the minimum and this version states none.
  await expect(card.getByTestId('suggestions-profile-hint')).toHaveCount(0)
  // Profile fit: graduation and GPA are met; the degree and field can't be checked without them in the profile.
  await expect(panel.getByTestId('match-profile-fit')).toHaveText('2 / 4')
  const rows = card.locator('[data-testid^="suggestion-"][data-kind]')
  await expect(rows).toHaveCount(4)
  await expect(card.getByTestId('suggestion-other_version:Java').getByTestId('suggestion-text')).toHaveText(
    'Your "resume-text" version mentions Java. If that applies to this role, consider including it in this version too.',
  )
  await expect(card.getByTestId('suggestion-other_version:Linux')).toBeVisible()
  await expect(card.getByTestId('suggestion-profile:Docker').getByTestId('suggestion-text')).toHaveText(
    'Your profile lists Docker. If you have used it, consider naming it where you used it, such as Experience or Projects.',
  )
  await expect(card.getByTestId('suggestion-gpa').getByTestId('suggestion-text')).toHaveText(
    "The posting asks for a minimum GPA of 3.0 / 4.0. Your profile GPA (3.6 / 4) meets it, and this version doesn't state a GPA. Consider adding it to Education.",
  )
  // Both versions already say "expected May 2028", so no graduation suggestion.
  await expect(card.getByTestId('suggestion-graduation')).toHaveCount(0)

  // Evidence: the posting line and the other version's line.
  await card.getByRole('button', { name: 'Show evidence for Java' }).click()
  const evidence = card.getByTestId('suggestion-other_version:Java').getByTestId('suggestion-evidence')
  await expect(evidence).toContainText('“Experience with Python, Java, or C++ through coursework or projects”')
  await expect(evidence).toContainText('“Python, Java, TypeScript, React, SQL, Git, Linux”')
  await expect(evidence).toContainText('Resume · Version "resume-text", Section "Technical Skills"')

  // Numbered steps, biggest rise in the match first; each skill step shows its exact rise.
  await expect(rows.locator('p.font-semibold')).toHaveText(['Add Java', 'Add Linux', 'Add Docker', 'Add your GPA'])
  await expect(card.getByTestId('suggestion-other_version:Java').getByTestId('suggestion-gain')).toHaveText('+15% match')
  await expect(card.getByTestId('suggestion-profile:Docker').getByTestId('suggestion-gain')).toHaveText('+7% match')
  await expect(card.getByTestId('suggestion-gpa').getByTestId('suggestion-gain')).toHaveCount(0)
  // All three together: (2 × 4 + 1) ÷ 13 = 69%, from 31%.
  await expect(card.getByTestId('suggestions-potential')).toHaveText('Up to +38%')

  // Skills with no sign anywhere are listed, never suggested, behind one row.
  const notShown = card.getByTestId('suggestions-not-shown')
  await notShown.getByRole('button', { name: 'Not in your resumes or profile (3)' }).click()
  await expect(notShown).toContainText('Only include one if you really have it.')
  await expect(notShown.locator('[data-slot="badge"]')).toHaveText(['C++ · Required', 'Kubernetes · Preferred', 'Distributed Systems · Preferred'])

  // Picking the other version in Keyword coverage updates the card.
  await panel.getByTestId('resume-match').getByLabel('Resume version').selectOption({ label: 'resume-text' })
  await expect(card.getByRole('heading', { name: 'resume-text' })).toBeVisible()
  await expect(rows).toHaveCount(1)
  await expect(card.getByTestId('suggestion-profile:Docker')).toBeVisible()
  await expect(card.getByTestId('suggestion-gpa')).toHaveCount(0)

  expect(outbound).toEqual([])
})
