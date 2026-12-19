import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const FOR_YOU = 'https://careers.lumenhealth.example/jobs/data-analyst'
const NO_HEADINGS = 'https://careers.tidewaterpower.example/jobs/energy-markets-analyst'

test('finds requirements under a "For you" heading and says how it read them', async ({ context, serviceWorker, openExtensionPage }) => {
  await serveFixture(context, FOR_YOU, 'requirements/for-you.html')
  const jobPage = await context.newPage()
  await jobPage.goto(FOR_YOU)
  const tabId = await tabIdFor(serviceWorker, FOR_YOU)

  const popup = await openExtensionPage('popup', tabId)
  await acceptConsent(popup)
  await expect(popup.getByTestId('popup-job-title')).toHaveText('Data Analyst')
  await expect(popup.getByTestId('popup-insights').getByText('4 required qualifications')).toBeVisible()

  const panel = await openExtensionPage('sidepanel', tabId)
  await expect(panel.getByText('2+ years of experience in an analytics role', { exact: true }).first()).toBeVisible()
  await expect(panel.getByText('Experience with Tableau or Looker', { exact: true }).first()).toBeVisible()
  // Perks under "What's in it for you" aren't requirements.
  await expect(panel.getByText('401(k) with a 4% match', { exact: true })).toHaveCount(0)
  await expect(panel.getByText('The posting has no clearly labelled requirements section.')).toHaveCount(0)

  await panel.locator('summary', { hasText: 'Where this came from' }).first().click()
  await expect(panel.getByText('Section "For you" (read as requirements from its wording)', { exact: false }).first()).toBeVisible()
})

test('finds requirements in a posting with no headings', async ({ context, serviceWorker, openExtensionPage }) => {
  await serveFixture(context, NO_HEADINGS, 'requirements/no-headings.html')
  const jobPage = await context.newPage()
  await jobPage.goto(NO_HEADINGS)
  const tabId = await tabIdFor(serviceWorker, NO_HEADINGS)

  const panel = await openExtensionPage('sidepanel', tabId)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(
    panel.getByText("Candidates must have a bachelor's degree in economics, finance, engineering, or a related field.", { exact: true }).first(),
  ).toBeVisible()
  await expect(panel.getByText('Ability to explain technical findings to non-experts', { exact: true }).first()).toBeVisible()

  await panel.getByRole('tab', { name: 'Eligibility' }).click()
  await expect(panel.getByText('Experience with Python is a plus.', { exact: true }).first()).toBeVisible()
})

const SELF_ID = 'https://job-boards.greenhouse.io/harborlightfund/jobs/5550001'

test('marks unmarked and self-identification questions "Not required" and reads "What we hope you have" as preferred', async ({ context, serviceWorker, openExtensionPage }) => {
  await serveFixture(context, SELF_ID, 'forms/greenhouse-self-id.html')
  const jobPage = await context.newPage()
  await jobPage.goto(SELF_ID)
  const tabId = await tabIdFor(serviceWorker, SELF_ID)

  const panel = await openExtensionPage('sidepanel', tabId)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByText('Software Engineer, New Grad').first()).toBeVisible()

  await panel.getByRole('tab', { name: /Checklist/ }).click()
  const items = panel.getByTestId('checklist-items')
  const badgeFor = (title: string) => items.locator('div', { has: panel.getByText(title, { exact: true }) }).last()
  await expect(badgeFor('LinkedIn Profile')).toContainText('Required')
  for (const title of ['Website', 'What is your gender?', 'What is your ethnicity?', 'Veteran Status', 'I have a physical disability']) {
    await expect(badgeFor(title)).toContainText('Not required')
  }
  await expect(items.getByText('Unclear', { exact: true })).toHaveCount(0)
  await expect(panel.getByTestId('checklist-summary')).toHaveText('8 items · 2 required')

  // Preferred, not required: on the Eligibility tab under preferred items.
  await panel.getByRole('tab', { name: 'Eligibility' }).click()
  const preferredCard = panel.locator('[data-slot="card"]', { has: panel.getByText('Preferred qualifications', { exact: true }) })
  await expect(preferredCard.getByText('Interest in LLMs or applying AI to practical problems', { exact: true })).toBeVisible()
  await expect(preferredCard.getByText('Exposure to cloud platforms, distributed systems, or event-driven architectures', { exact: true })).toBeVisible()
})
