import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'

test('profile drives the eligibility comparison and stays local', async ({ context, serviceWorker, openExtensionPage }) => {
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const page = await context.newPage()
  await page.goto(GREENHOUSE)
  const tabId = await tabIdFor(serviceWorker, GREENHOUSE)

  const panel = await openExtensionPage('sidepanel', tabId)
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await panel.getByRole('tab', { name: 'Eligibility' }).click()

  // No profile yet: an invitation, not a verdict.
  const fit = panel.getByTestId('your-fit')
  await expect(fit.getByRole('button', { name: 'Add your profile' })).toBeVisible()
  await expect(panel.getByTestId('eligibility-verdict')).toHaveCount(0)

  await fit.getByRole('button', { name: 'Add your profile' }).click()
  await panel.getByLabel('Highest degree (completed or in progress)').selectOption('bachelor')
  await panel.getByLabel('Currently enrolled').selectOption('yes')
  await panel.getByLabel('Field of study').fill('Computer Science')
  await panel.getByLabel('Graduation (expected or actual)').fill('2028-05')
  await panel.getByLabel('GPA', { exact: true }).fill('3.6')
  await panel.getByLabel('Skills').fill('python, java, C++, Linux, git')
  await expect(panel.getByTestId('recognized-skills')).toContainText('Python')
  await panel.getByLabel('Status in the U.S.').selectOption('f1_cpt_opt')
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await expect(panel.getByRole('status')).toHaveText('Saved')
  await panel.getByRole('button', { name: 'Back' }).click()

  // Greenhouse excludes CPT, so an F-1 student on CPT doesn't meet a required item.
  await expect(panel.getByTestId('eligibility-verdict')).toHaveText("Doesn't meet a required item")
  for (const [id, label] of [
    ['education', 'Meets'],
    ['field_of_study', 'Meets'],
    ['graduation', 'Meets'],
    ['gpa', 'Meets'],
    ['skills-required', 'Meets'],
    ['skills-preferred', 'Possible gap'],
    ['auth-cpt', "Doesn't meet"],
    ['auth-sponsorship', 'Possible gap'],
  ] as const) {
    await expect(panel.getByTestId(`fit-${id}`), id).toHaveText(label)
  }

  // Changing one answer updates the comparison: a citizen has no authorization gaps.
  await fit.getByRole('button', { name: 'Edit profile' }).click()
  await panel.getByLabel('Status in the U.S.').selectOption('citizen')
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(panel.getByTestId('eligibility-verdict')).toHaveText('Possible gaps')
  await expect(panel.getByTestId('fit-auth-cpt')).toHaveCount(0)

  // The profile is shared with other contexts through chrome.storage.local only.
  const stored = await serviceWorker.evaluate(async () => {
    const raw = (await chrome.storage.local.get('applywise-app'))['applywise-app']
    return JSON.parse(String(raw)).state.profile
  })
  expect(stored).toMatchObject({ degreeLevel: 'bachelor', graduation: '2028-05', workAuthorization: 'citizen' })
})
