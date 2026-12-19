import { expect, getServiceWorker, launchWithExtension, test } from './fixtures'

test('loads the MV3 extension with minimal permissions', async ({ serviceWorker }) => {
  const manifest = await serviceWorker.evaluate(() => chrome.runtime.getManifest())
  expect(manifest.manifest_version).toBe(3)
  expect(manifest.permissions?.sort()).toEqual(['activeTab', 'scripting', 'sidePanel', 'storage'])
  // Only the test build has host access (the production manifest is checked in unit tests).
  expect(manifest.host_permissions).toEqual(['<all_urls>'])
  expect(manifest.optional_host_permissions).toContain('https://*.greenhouse.io/*')
})

test('runs the background script in the service worker', async ({ serviceWorker }) => {
  // The worker answers evaluate() even when its script crashed while loading (as it did when the
  // build loaded the content script here by mistake), so check that the background code itself
  // ran: it registers an onInstalled listener.
  const listening = await serviceWorker.evaluate(() => chrome.runtime.onInstalled.hasListeners())
  expect(listening).toBe(true)
})

test('asks for consent before anything else, then shows the five sections', async ({ openExtensionPage }) => {
  const panel = await openExtensionPage('sidepanel')
  await expect(panel.getByRole('heading', { name: 'Before you start' })).toBeVisible()
  await expect(panel.getByRole('tablist')).toHaveCount(0)

  await panel.getByRole('button', { name: 'I understand, continue' }).click()
  const tabs = panel.getByRole('tablist', { name: 'ApplyWise sections' }).getByRole('tab')
  await expect(tabs).toHaveText(['Overview', 'Eligibility', 'Resume', 'Checklist', 'Saved'])

  // Keyboard navigation between sections.
  await tabs.first().focus()
  await panel.keyboard.press('ArrowRight')
  await expect(panel.getByRole('tab', { name: 'Eligibility' })).toHaveAttribute('aria-selected', 'true')
})

test('popup and side panel share state live', async ({ openExtensionPage }) => {
  const panel = await openExtensionPage('sidepanel')
  const popup = await openExtensionPage('popup')

  // Consent given in the popup reaches the open side panel.
  await popup.getByRole('button', { name: 'I understand, continue' }).click()
  await expect(panel.getByRole('tab', { name: 'Overview' })).toBeVisible()

  // Section chosen in the side panel reaches a newly opened popup context.
  await panel.getByRole('tab', { name: 'Checklist' }).click()
  const state = await popup.evaluate(async () => {
    const raw = (await chrome.storage.local.get('applywise-app'))['applywise-app'] as string
    return JSON.parse(raw).state.ui.section
  })
  expect(state).toBe('checklist')
})

test('settings apply the theme and data deletion resets consent', async ({ openExtensionPage }) => {
  const panel = await openExtensionPage('sidepanel')
  await panel.getByRole('button', { name: 'I understand, continue' }).click()
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()

  await panel.getByLabel('Theme').selectOption('dark')
  await expect(panel.locator('html')).toHaveClass(/dark/)
  await panel.getByLabel('Theme').selectOption('light')
  await expect(panel.locator('html')).not.toHaveClass(/dark/)

  // The test build points at a fake backend, so AI can be switched on (off by default).
  await expect(panel.getByRole('switch', { name: /AI analysis/ })).not.toBeChecked()

  await panel.getByRole('button', { name: 'Delete all local data' }).click()
  await panel.getByRole('button', { name: 'Delete everything' }).click()
  // Deleting resets every setting, including the open settings view.
  await expect(panel.getByRole('heading', { name: 'Before you start' })).toBeVisible()
})

test('state survives a browser restart', async ({ userDataDir, context, openExtensionPage }) => {
  const panel = await openExtensionPage('sidepanel')
  await panel.getByRole('button', { name: 'I understand, continue' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await expect(panel.getByRole('tab', { name: 'Resume' })).toHaveAttribute('aria-selected', 'true')
  await context.close()

  const restarted = await launchWithExtension(userDataDir)
  try {
    const id = new URL((await getServiceWorker(restarted)).url()).host
    const page = await restarted.newPage()
    await page.goto(`chrome-extension://${id}/src/app/sidepanel/index.html`)
    await expect(page.getByRole('tab', { name: 'Resume' })).toHaveAttribute('aria-selected', 'true')
  } finally {
    await restarted.close()
  }
})
