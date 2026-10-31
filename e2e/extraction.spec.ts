import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const ASHBY = 'https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22'
const BLOG = 'https://blog.example-company.test/posts/our-new-office'

test('popup scans a Greenhouse posting on open and the side panel shows the same analysis', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const jobPage = await context.newPage()
  await jobPage.goto(GREENHOUSE)
  const tabId = await tabIdFor(serviceWorker, GREENHOUSE)

  const popup = await openExtensionPage('popup', tabId)
  await acceptConsent(popup)
  await expect(popup.getByTestId('popup-job-title')).toHaveText('Software Engineering Intern, Summer 2027')
  await expect(popup.getByText('Northwind Robotics · Boston, MA (Hybrid)')).toBeVisible()
  await expect(popup.getByTestId('authorization-status')).toHaveText('Sponsorship explicitly unavailable')
  await expect(popup.getByText('8 core job details identified')).toBeVisible()
  const insights = popup.getByTestId('popup-insights')
  await expect(insights.getByText('5 required qualifications')).toBeVisible()
  await expect(insights.getByText('Apply by Jan 31, 2027')).toBeVisible()
  await expect(insights.getByText('Nothing to verify')).toBeVisible()
  await expect(popup.getByRole('button', { name: 'View full analysis' })).toBeVisible()

  // The side panel reads the shared result without rescanning.
  const panel = await openExtensionPage('sidepanel', tabId)
  await expect(panel.getByTestId('job-title')).toHaveText('Software Engineering Intern, Summer 2027')
  await expect(panel.getByText('$45 - $52 per hour', { exact: true })).toBeVisible()
  await expect(panel.getByText('12 weeks', { exact: true })).toBeVisible()
  await expect(panel.getByText('All core details were found on this page.')).toBeVisible()

  await panel.getByRole('tab', { name: 'Eligibility' }).click()
  await expect(panel.getByText('Dec 2027 – Jun 2028', { exact: true })).toBeVisible()
  await expect(panel.getByText('Experience with Docker or Kubernetes', { exact: true }).first()).toBeVisible()
  await expect(panel.getByTestId('authorization-label')).toHaveText('Sponsorship explicitly unavailable')
  await expect(panel.getByText('“This position is not eligible for CPT.”', { exact: true }).first()).toBeVisible()
  await expect(panel.getByText(/Application form · Application question "Will you now or in the future require sponsorship/)).toBeVisible()

  // Checklist lists real materials from the posting and the visible form.
  await panel.getByRole('tab', { name: /Checklist/ }).click()
  await expect(panel.getByTestId('checklist-summary')).toHaveText('9 items · 5 required')
  await expect(panel.getByTestId('checklist-items').getByText('Accepts PDF, DOC, DOCX')).toBeVisible()
  await expect(panel.getByText('250-word limit')).toBeVisible()

  // Evidence disclosures reveal the exact source text.
  await panel.getByRole('tab', { name: 'Overview' }).click()
  await panel.locator('summary', { hasText: 'Source' }).first().click()
  await expect(panel.getByText('Applications close on January 31, 2027.', { exact: false }).first()).toBeVisible()

  // Nothing the user typed into the application form was captured.
  const stored = await panel.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)))
  expect(stored).not.toContain('I love robots')
  expect(stored).not.toContain('Social Security')
})

test('waits for client-rendered Ashby content and flags single-page navigation', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await serveFixture(context, ASHBY, 'ashby-research.html')
  const jobPage = await context.newPage()
  await jobPage.goto(ASHBY)
  const tabId = await tabIdFor(serviceWorker, ASHBY)

  const panel = await openExtensionPage('sidepanel', tabId)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByTestId('job-title')).toHaveText('Machine Learning Research Intern')
  await expect(panel.getByTestId('missing-fields')).toHaveText('Start date')

  // Ashby moves to the application step without a page load.
  await jobPage.evaluate(() => history.pushState({}, '', `${location.pathname}/application`))
  await expect(panel.getByText(/This tab moved to a new page/)).toBeVisible({ timeout: 5_000 })
  await panel.getByRole('status').getByRole('button', { name: 'Re-analyze' }).click()
  await expect(panel.getByText(/This tab moved to a new page/)).toBeHidden()
})

test('explains unsupported pages and pages without a job posting', async ({ context, serviceWorker, openExtensionPage }) => {
  await context.route(BLOG, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><head><title>Our new office</title></head><body><h1>Our new office</h1><p>We moved downtown.</p></body></html>',
    }),
  )
  const blog = await context.newPage()
  await blog.goto(BLOG)
  const blogTab = await tabIdFor(serviceWorker, BLOG)

  const popup = await openExtensionPage('popup', blogTab)
  await acceptConsent(popup)
  await expect(popup.getByText('No job posting found')).toBeVisible()

  // Chrome's own and extension pages can't be scripted.
  const internal = await openExtensionPage('sidepanel')
  const blankTab = await internal.evaluate(async () => (await chrome.tabs.getCurrent())!.id!)
  const popup2 = await openExtensionPage('popup', blankTab)
  await expect(popup2.getByText("This page can't be analyzed")).toBeVisible()
})
