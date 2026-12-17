import path from 'node:path'
import type { Page, Route } from '@playwright/test'
import type { AiJobAnalysis } from '../supabase/functions/_shared/contract'
import type { AiResumeFeedback, ResumeFeedbackRequest } from '../supabase/functions/_shared/resume-feedback-contract'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from './fixtures'

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const ANALYZE = 'https://applywise-e2e.supabase.co/functions/v1/analyze-job'
const FEEDBACK = 'https://applywise-e2e.supabase.co/functions/v1/resume-feedback'
const fixture = (name: string) => path.resolve(import.meta.dirname, '../fixtures/resumes', name)

const EMPTY_ANALYSIS: AiJobAnalysis = {
  summary: { text: '', quotes: [] },
  responsibilities: [],
  requiredQualifications: [],
  preferredQualifications: [],
  sponsorshipSignals: [],
  applicationMaterials: [],
}

const DASHBOARDS = 'Automated weekly dashboards in Python and SQL for a team of 12.'
const MENTOR = 'Coding mentor at a weekend program for high school students.'

/** A reply mixing grounded items with fabricated quotes and fact-changing rewordings. */
const FEEDBACK_REPLY: AiResumeFeedback = {
  overview: 'This version shows hands-on Python and SQL work that matches the posting.',
  strengths: [
    { text: 'Shows Python in real work.', resumeQuote: DASHBOARDS, postingQuote: 'Experience with Python, Java, or C++ through coursework or projects' },
    { text: 'Lists Git.', resumeQuote: 'Python, SQL, Tableau, Excel, Git', postingQuote: 'Familiarity with Git and Linux' },
    // Fabricated resume quote: dropped.
    { text: 'Led a large team.', resumeQuote: 'Led a team of 40 engineers at Google', postingQuote: 'Familiarity with Git and Linux' },
  ],
  clarify: [
    { text: 'Say how the research relates to systems work.', resumeQuote: 'Predicting bus delays from open city data', postingQuote: 'Coursework in distributed systems or robotics' },
    { text: 'Mentoring shows presenting skills.', resumeQuote: MENTOR, postingQuote: 'Present your project to engineering leadership at the end of the summer' },
    // Posting quote that isn't in the posting: dropped.
    { text: 'Mention Rust.', resumeQuote: DASHBOARDS, postingQuote: 'Must have 10 years of Rust' },
  ],
  rewrites: [
    {
      resumeQuote: DASHBOARDS,
      postingQuote: 'Build services in Python and Go that schedule robot tasks',
      suggestion: 'Automated weekly Python and SQL dashboards for a team of 12.',
      reason: 'Puts the languages first.',
    },
    // Adds a number and an outcome: rejected.
    {
      resumeQuote: DASHBOARDS,
      postingQuote: 'Build services in Python and Go that schedule robot tasks',
      suggestion: 'Automated weekly Python and SQL dashboards for a team of 12, cutting reporting time by 40%.',
      reason: 'Shows impact.',
    },
    // Adds leadership with no number or skill: rejected.
    {
      resumeQuote: MENTOR,
      postingQuote: 'Present your project to engineering leadership at the end of the summer',
      suggestion: 'Managed a weekend coding program for high school students.',
      reason: 'Sounds stronger.',
    },
    // No posting quote: dropped.
    { resumeQuote: MENTOR, postingQuote: '', suggestion: 'Mentored high school students in coding on weekends.', reason: 'Shorter.' },
  ],
}

async function openSettings(panel: Page) {
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
}

async function backToResume(panel: Page) {
  await panel.getByRole('button', { name: 'Back' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()
}

test('AI resume feedback: opt-in, previewed payload only, verified quotes, guarded rewordings, never stale', async ({
  context,
  serviceWorker,
  openExtensionPage,
}) => {
  const sent: string[] = []
  let hold: Promise<void> | null = null
  await context.route(ANALYZE, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(EMPTY_ANALYSIS) }))
  await context.route(FEEDBACK, async (route: Route) => {
    sent.push(route.request().postData() ?? '')
    if (hold) await hold
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(FEEDBACK_REPLY) }).catch(() => {})
  })

  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')
  const page = await context.newPage()
  await page.goto(GREENHOUSE)
  const tabId = await tabIdFor(serviceWorker, GREENHOUSE)
  const panel = await openExtensionPage('sidepanel', tabId)
  const outbound: string[] = []
  panel.on('request', (request) => {
    const url = request.url()
    if (!/^(chrome-extension|data|blob):/.test(url) && url !== ANALYZE && url !== FEEDBACK) outbound.push(url)
  })
  await acceptConsent(panel)
  await panel.getByRole('button', { name: 'Scan current tab' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()
  const input = panel.getByTestId('resume-file-input')
  await input.setInputFiles(fixture('resume-text.pdf'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-text'])
  await input.setInputFiles(fixture('resume-data.docx'))
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-data', 'resume-text'])

  // AI off: one muted line, and the rule-based cards work as before.
  const suggestions = panel.getByTestId('resume-suggestions')
  const ai = suggestions.getByTestId('ai-feedback')
  await expect(ai.getByTestId('ai-feedback-off')).toHaveText('AI feedback is available when cloud AI is on in Settings.')
  await expect(ai.getByRole('button', { name: 'Get AI feedback' })).toHaveCount(0)
  await expect(suggestions.getByTestId('suggestion-other_version:Java')).toBeVisible()
  await expect(panel.getByTestId('version-recommendation')).toBeVisible()

  // The settings link opens Settings, where cloud AI is turned on.
  await ai.getByRole('button', { name: 'Settings' }).click()
  await expect(panel.getByText('Resume analysis stays in this browser.', { exact: false })).toBeVisible()
  await panel.getByRole('switch', { name: /AI analysis/ }).click()
  await backToResume(panel)

  // Asking opens a compact confirm step. Nothing is sent yet, even with the preview open.
  await ai.getByRole('button', { name: 'Get AI feedback' }).click()
  const confirm = ai.getByTestId('ai-feedback-confirm')
  await expect(confirm).toContainText("Sends this version's text (contact details and links removed) and the posting")
  await confirm.getByRole('button', { name: "See exactly what's sent" }).click()
  const preview = confirm.getByTestId('ai-feedback-preview')
  await expect(preview.getByTestId('preview-job')).toHaveText('Title: Software Engineering Intern, Summer 2027 · Company: Northwind Robotics')
  await expect(preview.getByTestId('preview-removed')).toContainText('Contact section not sent.')
  await expect(preview).not.toContainText('avery.chen@example.com')
  await expect(preview).not.toContainText('AVERY CHEN')
  const previewPosting = await preview.getByTestId('preview-posting-text').allTextContents()
  const previewResume = await preview.getByTestId('preview-resume-text').allTextContents()
  expect(sent).toHaveLength(0)

  // Cancel sends nothing.
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(ai.getByRole('button', { name: 'Get AI feedback' })).toBeVisible()
  expect(sent).toHaveLength(0)

  // Send transmits exactly what the preview showed, and nothing private.
  await ai.getByRole('button', { name: 'Get AI feedback' }).click()
  await ai.getByRole('button', { name: 'Send' }).click()
  const results = ai.getByTestId('ai-feedback-results')
  await expect(results).toBeVisible()
  expect(sent).toHaveLength(1)
  const body = JSON.parse(sent[0]!) as ResumeFeedbackRequest
  expect(Object.keys(body)).toEqual(['version', 'job', 'posting', 'resume'])
  expect(body.posting.blocks.map((block) => block.text)).toEqual(previewPosting)
  expect(body.resume.sections.map((section) => section.text)).toEqual(previewResume)
  expect(body.resume.sections.map((section) => section.kind)).not.toContain('contact')
  for (const secret of ['avery.chen@example.com', '010-2030', 'AVERY CHEN', 'resume-data', '.docx', 'Ada']) expect(sent[0]).not.toContain(secret)

  // Only items quoting both sources survive, three points first.
  await expect(results.getByTestId('ai-feedback-overview')).toHaveText(FEEDBACK_REPLY.overview)
  const points = results.getByTestId('ai-feedback-point')
  await expect(points).toHaveCount(3)
  await results.getByRole('button', { name: 'Show all (4)' }).click()
  await expect(points).toHaveCount(4)
  await expect(results).not.toContainText('Led a large team')
  await expect(results).not.toContainText('Mention Rust')
  await expect(results.getByTestId('ai-feedback-dropped')).toHaveText(
    "3 items were left out because their quotes couldn't be found. 2 rewordings were left out because they added details your line doesn't have.",
  )
  await points.first().getByRole('button', { name: 'Show quotes' }).click()
  await expect(points.first()).toContainText(`“${DASHBOARDS}”`)
  await expect(points.first()).toContainText('“Experience with Python, Java, or C++ through coursework or projects”')

  // Rewordings stay collapsed; the one that kept the facts is labeled for checking.
  await expect(results.getByTestId('ai-feedback-rewrites')).toHaveCount(0)
  await results.getByRole('button', { name: '1 suggested rewording' }).click()
  const rewrite = results.getByTestId('ai-feedback-rewrite')
  await expect(rewrite).toHaveCount(1)
  await expect(rewrite.getByTestId('ai-feedback-suggestion')).toHaveText('Automated weekly Python and SQL dashboards for a team of 12.')
  await expect(rewrite).toContainText("Suggested wording · check it's accurate before you use it")
  await expect(results).not.toContainText('40%')
  await expect(results).not.toContainText('Managed a weekend')

  // Switching version clears the results, and switching back doesn't bring them back.
  const select = panel.getByTestId('keyword-coverage').getByLabel('Resume version')
  await select.selectOption({ label: 'resume-text' })
  await expect(results).toHaveCount(0)
  await select.selectOption({ label: 'resume-data' })
  await expect(ai.getByRole('button', { name: 'Get AI feedback' })).toBeVisible()
  await expect(results).toHaveCount(0)

  // A reply that arrives after the version changed is ignored.
  let release!: () => void
  hold = new Promise((resolve) => (release = resolve))
  await ai.getByRole('button', { name: 'Get AI feedback' }).click()
  await ai.getByRole('button', { name: 'Send' }).click()
  await expect(ai.getByRole('status')).toHaveText(/Getting AI feedback/)
  await select.selectOption({ label: 'resume-text' })
  release()
  hold = null
  await expect.poll(() => sent.length).toBe(2)
  await panel.waitForTimeout(300)
  await expect(results).toHaveCount(0)
  await select.selectOption({ label: 'resume-data' })
  await expect(results).toHaveCount(0)

  // Turning cloud AI off drops results and the button; turning it back on doesn't restore them.
  await ai.getByRole('button', { name: 'Get AI feedback' }).click()
  await ai.getByRole('button', { name: 'Send' }).click()
  await expect(results).toBeVisible()
  await openSettings(panel)
  await panel.getByRole('switch', { name: /AI analysis/ }).click()
  await backToResume(panel)
  await expect(ai.getByTestId('ai-feedback-off')).toBeVisible()
  await openSettings(panel)
  await panel.getByRole('switch', { name: /AI analysis/ }).click()
  await backToResume(panel)
  await expect(ai.getByRole('button', { name: 'Get AI feedback' })).toBeVisible()
  await expect(results).toHaveCount(0)
  expect(sent).toHaveLength(3)

  expect(outbound).toEqual([])
})
