import type { AiJobAnalysis } from '../supabase/functions/_shared/contract'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const PAGES = {
  greenhouse: ['https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021', 'greenhouse-intern.html'],
  lever: ['https://jobs.lever.co/harbor-analytics/8f3c2a10-5b7e-4d2a-9c1e-2f4b6d8a0c11', 'lever-newgrad.html'],
  ashby: ['https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22', 'ashby-research.html'],
  generic: ['https://www.mapleandfinch.example/careers/product-design-intern', 'generic-careers.html'],
} as const

const AI_ENDPOINT = 'https://applywise-e2e.supabase.co/functions/v1/analyze-job'

test.describe('sponsorship engine in the side panel', () => {
  for (const [name, expected] of [
    ['greenhouse', { label: 'Sponsorship explicitly unavailable', fields: { future: 'Not offered', cpt: 'Excluded', opt: 'Not mentioned', current: 'Required', h1b: 'Does not sponsor' } }],
    ['lever', { label: 'Sponsorship explicitly available', fields: { future: 'Offered', stem: 'Accepted', opt: 'Not mentioned', h1b: 'Sponsors' } }],
    ['ashby', { label: 'Authorization restrictions present', fields: { citizenship: 'Citizens or permanent residents', permanent: 'Required', export: 'Applies', future: 'Unknown' } }],
    ['generic', { label: 'Sponsorship not specified', fields: { current: 'Required', future: 'Unknown', cpt: 'Not mentioned' } }],
  ] as const) {
    test(`${name}: ${expected.label}`, async ({ context, serviceWorker, openExtensionPage }) => {
      const [url, file] = PAGES[name]
      await serveFixture(context, url, file)
      const page = await context.newPage()
      await page.goto(url)
      const tabId = await tabIdFor(serviceWorker, url)

      const panel = await openExtensionPage('sidepanel', tabId)
      await acceptConsent(panel)
      await panel.getByRole('button', { name: 'Scan current tab' }).click()
      await panel.getByRole('tab', { name: 'Eligibility' }).click()
      await expect(panel.getByTestId('authorization-label')).toHaveText(expected.label)
      for (const [key, value] of Object.entries(expected.fields)) {
        await expect(panel.getByTestId(`auth-${key}`), key).toHaveText(value)
      }
    })
  }

  test('popup shows the same headline status', async ({ context, serviceWorker, openExtensionPage }) => {
    const [url, file] = PAGES.lever
    await serveFixture(context, url, file)
    const page = await context.newPage()
    await page.goto(url)
    const popup = await openExtensionPage('popup', await tabIdFor(serviceWorker, url))
    await acceptConsent(popup)
    await expect(popup.getByTestId('authorization-status')).toHaveText('Sponsorship explicitly available')
  })
})

test('AI analysis: opt-in, sends posting text only, shows only verified claims, and caches', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  const requests: string[] = []
  const analysis: AiJobAnalysis = {
    summary: {
      text: 'Northwind Robotics wants a summer software intern to build fleet scheduling services.',
      quotes: ['Build services in Python and Go that schedule robot tasks'],
    },
    responsibilities: [],
    requiredQualifications: [{ text: 'Invented requirement', quote: 'Must hold a pilot license' }],
    preferredQualifications: [],
    sponsorshipSignals: [{ signal: 'opt_accepted', quote: 'OPT candidates are encouraged to apply' }],
    applicationMaterials: [],
  }
  await context.route(AI_ENDPOINT, async (route) => {
    requests.push(route.request().postData() ?? '')
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(analysis) })
  })

  const [url, file] = PAGES.greenhouse
  await serveFixture(context, url, file)
  const page = await context.newPage()
  await page.goto(url)
  const tabId = await tabIdFor(serviceWorker, url)

  const panel = await openExtensionPage('sidepanel', tabId)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByTestId('job-brief')).toBeVisible()
  expect(requests).toHaveLength(0) // off by default

  // Turn AI on from the brief's link.
  await panel.getByRole('button', { name: 'turn on AI analysis' }).click()
  await panel.getByRole('switch', { name: /AI analysis/ }).click()
  await panel.getByRole('button', { name: 'Back' }).click()

  await expect(panel.getByTestId('ai-summary')).toHaveText(analysis.summary.text)
  await expect(panel.getByTestId('ai-status')).toContainText('2 unverified claims removed.')
  expect(requests).toHaveLength(1)
  const sent = JSON.parse(requests[0]!)
  expect(Object.keys(sent)).toEqual(['job', 'blocks', 'formQuestions'])
  expect(requests[0]).not.toContain('I love robots')

  // The fabricated OPT claim was dropped, so the rule result stands.
  await panel.getByRole('tab', { name: 'Eligibility' }).click()
  await expect(panel.getByTestId('auth-opt')).toHaveText('Not mentioned')

  // Rescanning the unchanged posting reuses the cached analysis.
  await panel.getByRole('button', { name: 'Re-analyze page' }).click()
  await panel.getByRole('tab', { name: 'Overview' }).click()
  await expect(panel.getByTestId('ai-summary')).toBeVisible()
  expect(requests).toHaveLength(1)
})
