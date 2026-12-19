import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { type BrowserContext, test as base, chromium, type Page, type Worker } from '@playwright/test'

// The store images (npm run store:assets) load a build without a backend from another folder.
const EXTENSION_PATH = path.resolve(import.meta.dirname, '..', process.env.APPLYWISE_EXTENSION_DIR ?? 'dist-e2e')

export async function launchWithExtension(userDataDir: string): Promise<BrowserContext> {
  return chromium.launchPersistentContext(userDataDir, {
    // The "chromium" channel supports extensions in headless mode.
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
  })
}

export async function getServiceWorker(context: BrowserContext): Promise<Worker> {
  return context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
}

interface Fixtures {
  userDataDir: string
  context: BrowserContext
  serviceWorker: Worker
  extensionId: string
  openExtensionPage: (page: 'popup' | 'sidepanel', tabId?: number) => Promise<Page>
}

export const test = base.extend<Fixtures>({
  userDataDir: async ({}, use) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'applywise-e2e-'))
    await use(dir)
    rmSync(dir, { recursive: true, force: true })
  },
  context: async ({ userDataDir }, use) => {
    const context = await launchWithExtension(userDataDir)
    await use(context)
    await context.close()
  },
  serviceWorker: async ({ context }, use) => {
    await use(await getServiceWorker(context))
  },
  extensionId: async ({ serviceWorker }, use) => {
    await use(new URL(serviceWorker.url()).host)
  },
  openExtensionPage: async ({ context, extensionId }, use) => {
    await use(async (name, tabId) => {
      const page = await context.newPage()
      const query = tabId ? `?tabId=${tabId}` : ''
      await page.goto(`chrome-extension://${extensionId}/src/app/${name}/index.html${query}`)
      return page
    })
  },
})

export const expect = test.expect

const FIXTURE_ROOT = path.resolve(import.meta.dirname, '../fixtures/pages')

/** Serves a fixture file at a real job-board URL, so adapters see the right hostname. */
export async function serveFixture(context: BrowserContext, url: string, file: string) {
  const body = readFileSync(path.join(FIXTURE_ROOT, file), 'utf8')
  await context.route(url, (route) => route.fulfill({ status: 200, contentType: 'text/html', body }))
}

export async function tabIdFor(serviceWorker: Worker, url: string): Promise<number> {
  return serviceWorker.evaluate(async (target) => {
    const tabs = await chrome.tabs.query({})
    const tab = tabs.find((t) => t.url === target) ?? tabs.find((t) => t.url?.startsWith(target))
    if (!tab?.id) throw new Error(`No tab for ${target}`)
    return tab.id
  }, url)
}

export async function acceptConsent(page: Page) {
  await page.getByRole('button', { name: 'I understand, continue' }).click()
}
