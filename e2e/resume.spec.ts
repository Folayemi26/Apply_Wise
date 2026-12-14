import path from 'node:path'
import type { Page } from '@playwright/test'
import { acceptConsent, expect, test } from './fixtures'

const RESUMES = path.resolve(import.meta.dirname, '../fixtures/resumes')
const fixture = (name: string) => path.join(RESUMES, name)

async function openResumeTab(panel: Page) {
  await panel.getByRole('tab', { name: 'Resume' }).click()
  await expect(panel.getByRole('heading', { name: 'Your resume versions' })).toBeVisible()
}

const versions = (panel: Page) => panel.getByTestId('resume-version')
const version = (panel: Page, name: string) => panel.getByRole('listitem').filter({ has: panel.getByTestId('resume-name').getByText(name, { exact: true }) })

async function upload(panel: Page, name: string) {
  await panel.getByTestId('resume-file-input').setInputFiles(fixture(name))
}

test('resumes are read locally, managed, and survive reloads until deleted', async ({ context, openExtensionPage }) => {
  // Anything that leaves the extension (other than the browser's own pages) is recorded.
  const outbound: string[] = []
  context.on('request', (request) => {
    const url = request.url()
    if (!/^(chrome-extension|data|blob):/.test(url)) outbound.push(url)
  })

  const panel = await openExtensionPage('sidepanel')
  const workers: string[] = []
  const consoleMessages: string[] = []
  panel.on('worker', (worker) => workers.push(worker.url()))
  panel.on('console', (message) => consoleMessages.push(message.text()))

  await acceptConsent(panel)
  await openResumeTab(panel)
  await expect(panel.getByTestId('resume-empty')).toBeVisible()
  await expect(panel.getByText('0 of 10')).toBeVisible()

  // 1. Upload a PDF and a DOCX.
  await upload(panel, 'resume-text.pdf')
  await expect(version(panel, 'resume-text')).toBeVisible()
  await upload(panel, 'resume-data.docx')
  await expect(version(panel, 'resume-data')).toBeVisible()
  await expect(versions(panel)).toHaveCount(2)
  await expect(panel.getByText('2 of 10')).toBeVisible()

  // The PDF was read by pdf.js's worker, shipped inside the extension, not a main-thread fallback.
  expect(workers.some((url) => /^chrome-extension:\/\/[^/]+\/assets\/pdf\.worker\.min-[\w-]+\.mjs$/.test(url))).toBe(true)
  expect(consoleMessages.filter((text) => /fake worker/i.test(text))).toEqual([])

  // The preview shows what was read, section by section.
  const pdf = version(panel, 'resume-text')
  await expect(pdf.getByTestId('resume-kinds')).toHaveText(/Contact.*Summary.*Education.*Experience.*Projects.*Skills.*Other/)
  await pdf.getByRole('button', { name: 'What ApplyWise read' }).click()
  const preview = pdf.getByTestId('resume-preview')
  await expect(preview.locator('[data-kind="skills"]')).toContainText('Python, Java, TypeScript, React, SQL, Git, Linux')
  await expect(preview.locator('[data-kind="experience"]')).toContainText('Heading: “Experience”')
  await expect(preview).toContainText('couldn’t be confidently classified')

  const docx = version(panel, 'resume-data')
  await docx.getByRole('button', { name: 'What ApplyWise read' }).click()
  await expect(docx.locator('[data-kind="other"]').filter({ hasText: 'RESEARCH POSTERS' })).toContainText('Predicting bus delays')

  // 2. Problem files get a specific message and are not saved.
  await upload(panel, 'resume-text.pdf')
  await expect(panel.getByRole('alert')).toContainText('already saved as “resume-text”')
  await upload(panel, 'resume-scanned.pdf')
  await expect(panel.getByRole('alert')).toContainText('It may be a scan or an image')
  await upload(panel, 'resume-encrypted.pdf')
  await expect(panel.getByRole('alert')).toContainText('password-protected')
  await upload(panel, 'picture.pdf')
  await expect(panel.getByRole('alert')).toContainText('Only PDF and DOCX')
  await expect(versions(panel)).toHaveCount(2)

  // 3. Rename the PDF version, reload, and check the new name is the only one stored.
  await pdf.getByRole('button', { name: 'Rename resume-text' }).click()
  await panel.getByLabel('Resume name').fill('Software roles')
  await panel.getByLabel('Resume name').press('Enter')
  await expect(version(panel, 'Software roles')).toBeVisible()
  await panel.reload()
  await openResumeTab(panel)
  await expect(panel.getByTestId('resume-name')).toHaveText(['resume-data', 'Software roles'])
  await expect(panel.getByTestId('resume-name').getByText('resume-text', { exact: true })).toHaveCount(0)

  // 4. Delete the DOCX version, reload, and check only the PDF remains.
  await version(panel, 'resume-data').getByRole('button', { name: 'Delete resume-data' }).click()
  await version(panel, 'resume-data').getByRole('button', { name: 'Delete version' }).click()
  await expect(versions(panel)).toHaveCount(1)
  await panel.reload()
  await openResumeTab(panel)
  await expect(panel.getByTestId('resume-name')).toHaveText(['Software roles'])
  const stored = await panel.evaluate(
    () =>
      new Promise<{ names: string[]; withFile: number; withText: number }>((resolve, reject) => {
        const request = indexedDB.open('applywise')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const all = request.result.transaction('resumes').objectStore('resumes').getAll()
          all.onsuccess = () => {
            const rows = all.result as { name: string; file: unknown; text: string }[]
            request.result.close()
            resolve({
              names: rows.map((row) => row.name),
              withFile: rows.filter((row) => row.file instanceof Blob).length,
              withText: rows.filter((row) => row.text.length > 0).length,
            })
          }
        }
      }),
  )
  expect(stored).toEqual({ names: ['Software roles'], withFile: 1, withText: 1 })

  // 5. "Delete all local data" removes the remaining resume, file and text included.
  await panel.getByRole('button', { name: 'More options' }).click()
  await panel.getByRole('menuitem', { name: 'Settings' }).click()
  await panel.getByRole('button', { name: 'Delete all local data' }).click()
  await panel.getByRole('button', { name: 'Delete everything' }).click()
  await expect(panel.getByRole('heading', { name: 'Before you start' })).toBeVisible()
  await panel.reload()
  await acceptConsent(panel)
  await openResumeTab(panel)
  await expect(panel.getByTestId('resume-empty')).toBeVisible()
  await expect(versions(panel)).toHaveCount(0)

  // 6. No resume content (or anything else) was sent off the device.
  expect(outbound).toEqual([])
})
