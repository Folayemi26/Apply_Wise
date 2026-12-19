import path from 'node:path'
import type { Page, Worker } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const fixture = (name: string) => path.resolve(import.meta.dirname, '../fixtures/resumes', name)

async function storedSkills(serviceWorker: Worker): Promise<string[]> {
  return serviceWorker.evaluate(async () => {
    const raw = (await chrome.storage.local.get('applywise-app'))['applywise-app']
    return JSON.parse(String(raw)).state.profile.skills
  })
}

async function openResumeTab(panel: Page) {
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await expect(panel.getByRole('heading', { name: 'Your resume versions' })).toBeVisible()
}

test('keyword coverage quotes both sides, and skills reach the profile only when confirmed', async ({ context, serviceWorker, openExtensionPage }) => {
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
  // No resume yet: no coverage card.
  await expect(panel.getByTestId('keyword-coverage')).toHaveCount(0)

  const input = panel.getByTestId('resume-file-input')
  await input.setInputFiles(fixture('resume-text.pdf'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text'])
  // A resume but no scanned posting yet.
  await expect(panel.getByTestId('coverage-no-job')).toBeVisible()
  await input.setInputFiles(fixture('resume-data.docx'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-data', 'resume-text'])

  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  const card = panel.getByTestId('keyword-coverage')

  // The newest version is compared by default.
  const match = panel.getByTestId('resume-match')
  await expect(match.getByLabel('Resume version')).toHaveValue(/.+/)
  await expect(card.getByTestId('coverage-summary')).toHaveText('Required: 2 of 5 detected · Preferred: 0 of 3 detected')
  // (2 × 2 + 0) ÷ (2 × 5 + 3) = 31%.
  await expect(match.getByRole('img', { name: '31% skill match' })).toBeVisible()
  await expect(match.getByTestId('match-band')).toHaveText('Needs work')

  await match.getByLabel('Resume version').selectOption({ label: 'resume-text' })
  await expect(card.getByTestId('coverage-summary')).toHaveText('Required: 4 of 5 detected · Preferred: 0 of 3 detected')
  // (2 × 4 + 0) ÷ (2 × 5 + 3) = 62%, with the counts behind it and how it's worked out.
  await expect(match.getByRole('img', { name: '62% skill match' })).toBeVisible()
  await expect(match.getByTestId('match-band')).toHaveText('Good foundation')
  await expect(match.getByTestId('match-tiles')).toContainText('Required skills4 / 5')
  await expect(match.getByTestId('match-tiles')).toContainText('Preferred skills0 / 3')
  await expect(match.getByTestId('match-profile-fit')).toHaveText('Add profile')
  await match.getByRole('button', { name: 'How this is worked out' }).click()
  await expect(match.getByTestId('match-how')).toContainText('(2 × 4 + 0) ÷ (2 × 5 + 3) = 62%.')
  await expect(match.getByTestId('match-how')).toContainText("It isn't an ATS score and doesn't predict your chances of being hired.")
  // Found and missing skills are grouped as chips.
  await expect(card.getByTestId('skills-found').getByRole('listitem')).toHaveCount(4)
  await expect(card.getByTestId('skills-missing').getByRole('listitem')).toHaveCount(4)
  await expect(card.getByTestId('coverage-Python').getByTestId('coverage-status')).toHaveText('Skill detected')
  await expect(card.getByTestId('coverage-C++').getByTestId('coverage-status')).toHaveText('Skill not detected')
  await expect(card.getByTestId('coverage-Docker').getByTestId('coverage-status')).toHaveText('Skill not detected')

  // Quotes from the posting and from the resume line, with where each came from.
  await card.getByRole('button', { name: 'Show quotes for Python' }).click()
  const python = card.getByTestId('coverage-Python')
  await expect(python).toContainText('“Experience with Python, Java, or C++ through coursework or projects”')
  await expect(python).toContainText('“Python, Java, TypeScript, React, SQL, Git, Linux”')
  await expect(python).toContainText('Resume · Section "Technical Skills"')
  await card.getByRole('button', { name: 'Show quotes for C++' }).click()
  await expect(card.getByTestId('coverage-C++')).toContainText("Not detected in this resume's text. That doesn't mean you don't have this skill.")

  // Cancel changes nothing.
  await card.getByRole('button', { name: 'Add these skills to my profile' }).click()
  await card.getByTestId('add-skills').getByRole('button', { name: 'Cancel' }).click()
  expect(await storedSkills(serviceWorker)).toEqual([])

  // Confirm with one skill unticked: only the ticked ones are added.
  await card.getByRole('button', { name: 'Add these skills to my profile' }).click()
  const offer = card.getByTestId('add-skills')
  await expect(offer.getByRole('checkbox')).not.toHaveCount(0)
  for (const box of await offer.getByRole('checkbox').all()) await expect(box).toBeChecked()
  await offer.getByRole('checkbox', { name: 'React', exact: true }).uncheck()
  await offer.getByRole('button', { name: /^Add \d+ skills$/ }).click()
  await expect(card.getByRole('status')).toHaveText(/^Added \d+ skills to your profile\.$/)

  const skills = await storedSkills(serviceWorker)
  expect(skills).toEqual(expect.arrayContaining(['Python', 'Java', 'TypeScript', 'SQL', 'Git', 'Linux']))
  expect(skills).not.toContain('React')

  // The eligibility comparison now uses those skills (C++ is still missing).
  await panel.getByRole('tab', { name: 'Eligibility' }).click()
  await expect(panel.getByTestId('fit-skills-required')).toHaveText('Possible gap')

  // After a reload, the profile keeps the skills and only React is still on offer.
  await panel.reload()
  await openResumeTab(panel)
  await panel.getByTestId('resume-match').getByLabel('Resume version').selectOption({ label: 'resume-text' })
  await panel.getByRole('button', { name: 'Add these skills to my profile' }).click()
  await expect(panel.getByTestId('add-skills').getByRole('checkbox')).toHaveCount(1)
  await expect(panel.getByTestId('add-skills').getByRole('checkbox', { name: 'React', exact: true })).toBeChecked()
  expect(await storedSkills(serviceWorker)).toEqual(skills)

  expect(outbound).toEqual([])
})
