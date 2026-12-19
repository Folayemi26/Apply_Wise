import { readFileSync } from 'node:fs'
import path from 'node:path'
import { acceptConsent, expect, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const TRACKER = 'https://tracker.applywise-e2e.test'
const ORIGINAL = readFileSync(path.resolve(import.meta.dirname, '../fixtures/pages/greenhouse-intern.html'), 'utf8')

test("reading a posting's structured data never loads what's inside it", async ({ context, serviceWorker, openExtensionPage }) => {
  // The posting's JSON-LD description hides an image and a script. Reading it
  // must not fetch the image or run anything.
  const description = '"description": "&lt;p&gt;Northwind builds warehouse robots.&lt;/p&gt;"'
  expect(ORIGINAL).toContain(description)
  const html = ORIGINAL.replace(
    description,
    `"description": "&lt;p&gt;Northwind builds warehouse robots.&lt;/p&gt;&lt;img src='${TRACKER}/pixel.gif' onerror='document.title=1'&gt;&lt;iframe src='${TRACKER}/frame'&gt;&lt;/iframe&gt;"`,
  )
  await context.route(GREENHOUSE, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: html }))
  const tracked: string[] = []
  await context.route(`${TRACKER}/**`, (route) => {
    tracked.push(route.request().url())
    return route.fulfill({ status: 404, body: '' })
  })

  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const title = await job.title()
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await expect(panel.getByRole('button', { name: 'Re-analyze page' })).toBeVisible()
  // Give any request a moment to show up before checking.
  await job.waitForTimeout(1_000)

  expect(tracked).toEqual([])
  expect(await job.title()).toBe(title)
})

test("the extension's pages can't send requests anywhere but the extension and its backend", async ({ context, openExtensionPage }) => {
  const reached: string[] = []
  for (const origin of [TRACKER, 'https://applywise-e2e.supabase.co']) {
    await context.route(`${origin}/**`, (route) => {
      reached.push(route.request().url())
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
  }
  const panel = await openExtensionPage('sidepanel')
  const attempt = (url: string) =>
    panel.evaluate((target) => fetch(target).then(
      () => 'sent',
      () => 'blocked',
    ), url)

  // Another site is blocked by the security policy before any request leaves.
  expect(await attempt(`${TRACKER}/collect`)).toBe('blocked')
  // The configured backend (the e2e build's fake one) is allowed.
  expect(await attempt('https://applywise-e2e.supabase.co/functions/v1/ping')).toBe('sent')
  expect(reached).toEqual(['https://applywise-e2e.supabase.co/functions/v1/ping'])
})

test('the privacy policy opens from the consent screen and from Settings', async ({
  context,
  openExtensionPage,
}) => {
  const panel = await openExtensionPage('sidepanel')
  const fromConsent = await Promise.all([
    context.waitForEvent('page'),
    panel.getByRole('button', { name: 'privacy policy' }).click(),
  ]).then(([page]) => page)
  await expect(fromConsent).toHaveURL(/^chrome-extension:\/\/[a-p]{32}\/src\/app\/privacy\/index\.html$/)
  await expect(fromConsent.getByRole('heading', { level: 1, name: 'ApplyWise privacy policy' })).toBeVisible()
  await fromConsent.close()

  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  const [fromSettings] = await Promise.all([
    context.waitForEvent('page'),
    panel.getByRole('button', { name: 'Privacy policy' }).click(),
  ])
  await expect(fromSettings.getByRole('heading', { level: 1, name: 'ApplyWise privacy policy' })).toBeVisible()
  await expect(fromSettings.getByRole('heading', { level: 2, name: 'What ApplyWise sends' })).toBeVisible()
})
