import { readFileSync } from 'node:fs'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { GREENHOUSE_REVISIONS, revise } from '../src/test/fixtures'
import { expect, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const RESUME = path.resolve(import.meta.dirname, '../fixtures/resumes/resume-text.pdf')
const ORIGINAL = readFileSync(path.resolve(import.meta.dirname, '../fixtures/pages/greenhouse-intern.html'), 'utf8')

/** WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's best practices. */
const RULE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

/** Runs axe on the page as it is now and fails with a readable list of problems. */
async function expectAccessible(page: Page, screen: string, within?: string) {
  const builder = new AxeBuilder({ page }).withTags(RULE_TAGS)
  const { violations } = await (within ? builder.include(within) : builder).analyze()
  const problems = violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id} (${v.impact}): ${v.help}\n    at ${node.target.join(' ')}\n    ${node.failureSummary ?? ''}`),
  )
  expect(problems, `Accessibility problems on "${screen}"`).toEqual([])
}

/** The side panel renders the job header twice (narrow and wide layouts); only one is visible. */
const saveButton = (page: Page) => page.locator('[data-testid="save-job"]:visible')

async function chooseTheme(panel: Page, theme: 'light' | 'dark') {
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  await panel.getByLabel('Theme').selectOption(theme)
  await expect(panel.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/)
  await panel.getByRole('button', { name: 'Back' }).click()
}

for (const theme of ['light', 'dark'] as const) {
  test(`every screen meets WCAG 2.2 AA in the ${theme} theme`, async ({ context, serviceWorker, openExtensionPage }) => {
    test.setTimeout(90_000)
    let html = ORIGINAL
    await context.route(GREENHOUSE, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: html }))
    const job = await context.newPage()
    await job.goto(GREENHOUSE)
    const tabId = await tabIdFor(serviceWorker, GREENHOUSE)

    const panel = await openExtensionPage('sidepanel', tabId)
    await panel.clock.setSystemTime(new Date(2027, 0, 10, 9))
    await chooseTheme(panel, theme)
    await expectAccessible(panel, 'side panel: consent')

    const popup = await openExtensionPage('popup', tabId)
    await expect(popup.getByRole('button', { name: 'I understand, continue' })).toBeVisible()
    await expectAccessible(popup, 'popup: consent')
    await popup.close()

    await panel.getByRole('button', { name: 'I understand, continue' }).click()
    for (const section of ['Overview', 'Eligibility', 'Resume', 'Checklist', 'Saved']) {
      await panel.getByRole('tab', { name: section }).click()
      await expectAccessible(panel, `side panel: ${section} tab, before a scan`)
    }
    await panel.getByRole('tab', { name: 'Overview' }).click()

    // The header menu, open. While it's open the menu hides the rest of the
    // page from screen readers on purpose, so only the menu itself is checked.
    await panel.getByRole('button', { name: 'More options' }).click()
    await expect(panel.getByRole('menu')).toBeVisible()
    await expectAccessible(panel, 'side panel: header menu', '[role="menu"]')
    await panel.keyboard.press('Escape')
    await expect(panel.getByRole('menu')).toHaveCount(0)

    // Profile, filled in, so eligibility has something to compare.
    await panel.getByRole('button', { name: 'More options' }).click()
    await panel.getByRole('menuitem', { name: 'Your profile' }).click()
    await panel.getByLabel('Highest degree (completed or in progress)').selectOption('bachelor')
    await panel.getByLabel('Field of study').fill('Computer Science')
    await panel.getByLabel('Graduation (expected or actual)').fill('2028-05')
    await panel.getByLabel('GPA', { exact: true }).fill('3.6')
    await panel.getByLabel('Skills').fill('python, java, C++, Linux, git, quantum knitting')
    await panel.getByLabel('Status in the U.S.').selectOption('f1_cpt_opt')
    await expectAccessible(panel, 'profile')
    await panel.getByRole('button', { name: 'Save profile' }).click()
    await expect(panel.getByRole('status')).toHaveText('Saved')
    await panel.getByRole('button', { name: 'Back' }).click()

    // A resume, so the Resume tab shows coverage, a recommendation, and suggestions.
    await panel.getByRole('tab', { name: 'Resume' }).click()
    await panel.getByTestId('resume-file-input').setInputFiles(RESUME)
    await expect(panel.getByTestId('resume-version')).toHaveCount(1)

    await panel.getByRole('button', { name: 'Scan current tab' }).click()
    await expect(saveButton(panel)).toBeVisible()
    for (const section of ['Overview', 'Eligibility', 'Resume', 'Checklist', 'Saved']) {
      await panel.getByRole('tab', { name: section }).click()
      await expect(panel.getByRole('tab', { name: section })).toHaveAttribute('aria-selected', 'true')
      await expectAccessible(panel, `side panel: ${section} tab`)
    }

    const ready = await openExtensionPage('popup', tabId)
    await expect(ready.getByTestId('popup-job-title')).toBeVisible()
    await expectAccessible(ready, 'popup: job preview')
    await ready.close()

    // Saved: the list, then a job's details.
    await panel.getByRole('tab', { name: 'Overview' }).click()
    await saveButton(panel).click()
    await expect(saveButton(panel)).toHaveAttribute('data-saved', 'true')
    await panel.getByRole('tab', { name: 'Saved' }).click()
    await expect(panel.getByTestId('saved-job-row')).toHaveCount(1)
    await expectAccessible(panel, 'saved list')
    await saveButton(panel).click()
    const detail = panel.getByTestId('saved-job-detail')
    await detail.getByTestId('saved-job-checklist').getByTestId('checklist-tick').first().check()
    await expectAccessible(panel, 'saved job details')

    // The posting changes: the "what changed" card, expanded.
    html = revise(ORIGINAL, GREENHOUSE_REVISIONS)
    await job.reload()
    await panel.getByRole('tab', { name: 'Overview' }).click()
    await panel.getByRole('button', { name: 'Re-analyze page' }).click()
    const changes = panel.getByTestId('page-changes')
    await changes.getByRole('button', { name: 'Show what changed' }).click()
    await expect(changes.getByTestId('page-change')).toHaveCount(3)
    await expectAccessible(panel, 'posting changed card')
    await changes.getByRole('button', { name: 'Keep the old one' }).click()
    await expect(panel.getByTestId('page-changes-done')).toBeVisible()
    await expectAccessible(panel, 'posting changed: kept')

    // Settings, including the delete confirmation.
    await panel.getByRole('button', { name: 'More options' }).click()
    await panel.getByRole('menuitem', { name: 'Settings' }).click()
    await expectAccessible(panel, 'settings')

    // The privacy policy, opened from Settings in a new tab, in the same theme.
    const [privacy] = await Promise.all([
      context.waitForEvent('page'),
      panel.getByRole('button', { name: 'Privacy policy' }).click(),
    ])
    await expect(privacy.getByRole('heading', { level: 1, name: 'ApplyWise privacy policy' })).toBeVisible()
    await expect(privacy.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/)
    await expectAccessible(privacy, 'privacy policy')
    await privacy.close()

    await panel.getByRole('button', { name: 'Delete all local data' }).click()
    await expectAccessible(panel, 'settings: confirm delete')

    // A page that can't be analyzed (with no tab named, the popup's own extension page is the active tab).
    const unsupported = await openExtensionPage('popup')
    await expect(unsupported.getByText("This page can't be analyzed")).toBeVisible()
    await expectAccessible(unsupported, "popup: page can't be analyzed")
  })
}

test('keyboard focus is visible and never lost when views open, close, or a scan finishes', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  await context.route(GREENHOUSE, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: ORIGINAL }))
  const job = await context.newPage()
  await job.goto(GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await panel.getByRole('button', { name: 'I understand, continue' }).press('Enter')

  // Scanning from the keyboard: focus moves to the button that replaces "Scan current tab".
  await panel.getByRole('button', { name: 'Scan current tab' }).focus()
  await panel.keyboard.press('Enter')
  await expect(panel.getByRole('button', { name: 'Re-analyze page' })).toBeFocused()
  // Re-analyzing disables the button while it runs; focus comes back to it afterwards.
  await panel.keyboard.press('Enter')
  await expect(panel.getByRole('button', { name: 'Re-analyze page' })).toBeFocused()

  // The tab panel takes focus (after the scan bar), with a visible ring.
  await panel.keyboard.press('Tab')
  const tabPanel = panel.getByRole('tabpanel')
  await expect(tabPanel).toBeFocused()
  expect(await tabPanel.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none')

  // Opening Settings from the menu moves focus to its title; Back returns it to the menu button.
  const menu = panel.getByRole('button', { name: 'More options' })
  await menu.focus()
  await panel.keyboard.press('Enter')
  await panel.getByRole('menuitem', { name: 'Settings' }).press('Enter')
  await expect(panel.getByRole('heading', { name: 'Settings' })).toBeFocused()
  await panel.getByRole('button', { name: 'Back' }).press('Enter')
  await expect(menu).toBeFocused()

  // The same for Your profile.
  await panel.keyboard.press('Enter')
  await panel.getByRole('menuitem', { name: 'Your profile' }).press('Enter')
  await expect(panel.getByRole('heading', { name: 'Your profile' })).toBeFocused()
  await panel.getByRole('button', { name: 'Back' }).press('Enter')
  await expect(menu).toBeFocused()
})
