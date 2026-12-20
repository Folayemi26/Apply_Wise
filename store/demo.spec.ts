import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Locator } from '@playwright/test'
import { acceptConsent, expect, serveFixture, tabIdFor, test } from '../e2e/fixtures'
import { screenshotPage } from './compose'

// Makes the README demo: docs/images/demo.gif and demo.mp4. Usage: npm run demo:video (needs ffmpeg).
// It records the real extension on the synthetic Northwind Robotics posting, one frame per step, and
// composes each frame like the store screenshots, with a pointer drawn where the panel is clicked.

const GREENHOUSE = 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021'
const RESUMES = path.resolve(import.meta.dirname, '../fixtures/resumes')
const OUT = path.resolve(import.meta.dirname, '../docs/images')
const FRAMES = path.resolve(import.meta.dirname, '../test-results/demo-frames')

// Where the panel sits in the 1280x800 frame (see .panel in compose.ts).
const PANEL_X = 1280 - 64 - 400
const PANEL_Y = 120
const STEP = 1 / 15 // seconds per frame while something moves

interface Pointer {
  x: number
  y: number
  pressed?: boolean
}

test('demo video', async ({ context, serviceWorker, openExtensionPage }) => {
  test.setTimeout(300_000)
  await serveFixture(context, GREENHOUSE, 'greenhouse-intern.html')

  const job = await context.newPage()
  await job.setViewportSize({ width: 820, height: 564 })
  await job.goto(GREENHOUSE)
  // The sample application form says Ada; the demo uses the owner's first name.
  await job.locator('#first_name').fill('Folayemi')
  await job.locator('#first_name').blur()
  const panel = await openExtensionPage('sidepanel', await tabIdFor(serviceWorker, GREENHOUSE))
  await panel.setViewportSize({ width: 400, height: 640 })
  await panel.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await panel.clock.setSystemTime(new Date(2026, 10, 20, 10))
  await acceptConsent(panel)

  // Set up off camera: a profile and two resume versions.
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Your profile' }).click()
  await panel.getByLabel('Highest degree (completed or in progress)').selectOption('bachelor')
  await panel.getByLabel('Currently enrolled').selectOption('yes')
  await panel.getByLabel('Field of study').fill('Computer Science')
  await panel.getByLabel('Graduation (expected or actual)').fill('2028-05')
  await panel.getByLabel('GPA', { exact: true }).fill('3.6')
  await panel.getByLabel('Skills').fill('python, java, C++, Linux, git, ROS')
  await panel.getByLabel('Status in the U.S.').selectOption('f1_cpt_opt')
  await panel.getByRole('button', { name: 'Save profile' }).click()
  await panel.getByRole('button', { name: 'Back' }).click()
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await panel.getByTestId('resume-file-input').setInputFiles(path.join(RESUMES, 'resume-data.docx'))
  await expect(panel.getByTestId('resume-version')).toHaveCount(1)
  await panel.getByTestId('resume-file-input').setInputFiles(path.join(RESUMES, 'resume-text.pdf'))
  await expect(panel.getByTestId('resume-version')).toHaveCount(2)
  await panel.getByRole('tab', { name: 'Overview' }).click()
  await panel.evaluate(() => window.scrollTo(0, 0))

  // The composing page: the store screenshot layout plus a pointer.
  rmSync(FRAMES, { recursive: true, force: true })
  mkdirSync(FRAMES, { recursive: true })
  const stage = await context.newPage()
  await stage.setViewportSize({ width: 1280, height: 800 })
  let caption = {
    title: 'Open a job posting',
    subtitle: 'Then scan it with ApplyWise in the side panel.',
  }
  await stage.setContent(
    screenshotPage({
      ...caption,
      url: GREENHOUSE,
      page: await job.screenshot(),
      panel: await panel.screenshot(),
    }),
  )
  await stage.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = `
      .pointer { position: absolute; width: 26px; height: 26px; z-index: 5; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
      .ring { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; z-index: 4;
        background: rgba(156,132,255,.35); border: 2px solid rgba(156,132,255,.9); display: none; }`
    document.head.append(style)
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="ring"></div><svg class="pointer" viewBox="0 0 24 24" style="display:none"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.5-6.7L4 20z" fill="#fff" stroke="#15173a" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
    )
  })
  await stage.evaluate(() => document.fonts.ready)

  const durations: number[] = []
  let pointer: Pointer | null = null
  let jobShot = await job.screenshot()
  let jobChanged = true

  async function frame(seconds: number) {
    const panelShot = await panel.screenshot()
    await stage.evaluate(
      ({ page, panel, caption, pointer, panelX, panelY }) => {
        const [browserImg, panelImg] = document.querySelectorAll<HTMLImageElement>('.browser img, .panel img')
        if (page) browserImg!.src = page
        panelImg!.src = panel
        document.querySelector('h1')!.textContent = caption.title
        document.querySelector('.caption p')!.textContent = caption.subtitle
        const arrow = document.querySelector<SVGElement>('.pointer')!
        const ring = document.querySelector<HTMLElement>('.ring')!
        arrow.style.display = pointer ? 'block' : 'none'
        ring.style.display = pointer?.pressed ? 'block' : 'none'
        if (pointer) {
          arrow.style.left = `${panelX + pointer.x - 4}px`
          arrow.style.top = `${panelY + pointer.y - 2}px`
          ring.style.left = `${panelX + pointer.x}px`
          ring.style.top = `${panelY + pointer.y}px`
        }
        return Promise.all([...document.images].map((img) => img.decode()))
      },
      {
        page: jobChanged ? `data:image/png;base64,${jobShot.toString('base64')}` : '',
        panel: `data:image/png;base64,${panelShot.toString('base64')}`,
        caption,
        pointer,
        panelX: PANEL_X,
        panelY: PANEL_Y,
      },
    )
    jobChanged = false
    const index = String(durations.length).padStart(4, '0')
    await stage.screenshot({ path: path.join(FRAMES, `${index}.png`) })
    durations.push(seconds)
  }

  const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

  /** Moves the pointer to the centre of `target`, then clicks it. */
  async function click(target: Locator, { hold = 0.5, then }: { hold?: number; then?: typeof caption } = {}) {
    await target.scrollIntoViewIfNeeded()
    const box = (await target.boundingBox())!
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const from = pointer ?? { x: to.x + 60, y: to.y + 160 }
    const steps = 10
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps)
      pointer = {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
      }
      await frame(STEP)
    }
    pointer = { ...to, pressed: true }
    await frame(0.25)
    await target.click()
    await panel.waitForTimeout(250)
    if (then) caption = then
    pointer = { ...to }
    await frame(hold)
  }

  /** Scrolls the panel smoothly so `target` ends up `offset` pixels below the top. */
  async function scrollPanelTo(target: Locator | number, { offset = 12, steps = 18 } = {}) {
    const start = await panel.evaluate(() => window.scrollY)
    const end =
      typeof target === 'number'
        ? target
        : await target.evaluate((el, offset) => el.getBoundingClientRect().top + window.scrollY - offset, offset)
    const max = await panel.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    const goal = Math.max(0, Math.min(end, max))
    pointer = null
    for (let i = 1; i <= steps; i++) {
      await panel.evaluate((y) => window.scrollTo(0, y), start + (goal - start) * ease(i / steps))
      await frame(STEP)
    }
  }

  async function scrollJobTo(text: string) {
    await job
      .getByText(text, { exact: true })
      .first()
      .evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24))
    jobShot = await job.screenshot()
    jobChanged = true
  }

  const tab = (name: string) => panel.getByRole('tab', { name })

  // 1. Scan the posting.
  await frame(1.6)
  await click(panel.getByRole('button', { name: 'Scan current tab' }), {
    hold: 0.1,
  })
  await expect(panel.locator('[data-testid="save-job"]:visible')).toBeVisible()

  // 2. The job brief and its core qualifications, next to the posting's own requirements.
  caption = {
    title: 'Know a job before you apply',
    subtitle: 'Requirements, pay, and deadline, each with the quote it came from.',
  }
  pointer = null
  await frame(2.6)
  await scrollJobTo('Requirements')
  await scrollPanelTo(panel.getByText('Core qualifications', { exact: true }).first(), { offset: 90 })
  await frame(2.6)

  // 3. Eligibility, down to visa sponsorship.
  await panel.evaluate(() => window.scrollTo(0, 0))
  await click(tab('Eligibility'), {
    hold: 1.4,
    then: {
      title: 'See how you compare',
      subtitle: 'Your profile, checked against the posting, including visa sponsorship.',
    },
  })
  await scrollPanelTo(panel.getByText('Visa sponsorship', { exact: true }).first(), { offset: 140 })
  await frame(2.4)

  // 4. Resume match and suggestions.
  await panel.evaluate(() => window.scrollTo(0, 0))
  await click(tab('Resume'), {
    hold: 2.6,
    then: {
      title: 'Pick the right resume',
      subtitle: 'A skill match for each resume version, with suggestions you can act on.',
    },
  })
  await scrollPanelTo(panel.getByText('Suggested improvements', { exact: true }).first(), { offset: 12, steps: 24 })
  await frame(2.6)

  // 5. Save the job, then its checklist.
  caption = {
    title: 'Have everything ready',
    subtitle: 'Save the job, then tick off what this application asks for.',
  }
  await panel.evaluate(() => window.scrollTo(0, 0))
  await click(tab('Overview'), { hold: 0.4 })
  await click(panel.locator('[data-testid="save-job"]:visible'), { hold: 0.8 })
  await click(tab('Checklist'), { hold: 1.0 })
  const ticks = panel.getByTestId('checklist-items').getByTestId('checklist-tick')
  await scrollPanelTo(panel.getByTestId('checklist-items'), { offset: 150 })
  await click(ticks.nth(0), { hold: 0.4 })
  await click(ticks.nth(1), { hold: 1.6 })

  // 6. Saved jobs.
  await click(tab('Saved'), {
    hold: 0.2,
    then: {
      title: 'Track every application',
      subtitle: 'Status, deadline, notes, and checklist progress. Stored only in your browser.',
    },
  })
  pointer = null
  await frame(3.0)

  // Encode. The concat list gives each frame its own duration; the last one is repeated, as ffmpeg requires.
  const list = durations.map((d, i) => `file '${String(i).padStart(4, '0')}.png'\nduration ${d.toFixed(3)}`)
  list.push(`file '${String(durations.length - 1).padStart(4, '0')}.png'`)
  writeFileSync(path.join(FRAMES, 'frames.txt'), list.join('\n'))
  mkdirSync(OUT, { recursive: true })
  const input = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FRAMES, 'frames.txt')]
  execFileSync('ffmpeg', [
    ...input,
    '-vf',
    'fps=30,format=yuv420p',
    '-c:v',
    'libx264',
    '-crf',
    '20',
    '-movflags',
    '+faststart',
    path.join(OUT, 'demo.mp4'),
  ])
  execFileSync('ffmpeg', [
    ...input,
    '-vf',
    'fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle',
    path.join(OUT, 'demo.gif'),
  ])
})
