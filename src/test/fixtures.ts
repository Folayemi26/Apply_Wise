import { readFileSync } from 'node:fs'
import path from 'node:path'

const FIXTURE_DIR = path.resolve(import.meta.dirname, '../../fixtures/pages')

export const FIXTURE_URLS = {
  'greenhouse-intern': 'https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021',
  'lever-newgrad': 'https://jobs.lever.co/harbor-analytics/8f3c2a10-5b7e-4d2a-9c1e-2f4b6d8a0c11',
  'ashby-research': 'https://jobs.ashbyhq.com/cobalt-aerospace/2b9d7e44-1c3a-4f6e-8b0d-5a7c9e1f3b22',
  'generic-careers': 'https://www.mapleandfinch.example/careers/product-design-intern',
  'workday-job': 'https://summitmutual.wd5.myworkdayjobs.com/en-US/careers/job/Hartford-CT/Finance-Intern_R-20391',
  'linkedin-job': 'https://www.linkedin.com/jobs/view/4012345678/',
} as const

export type FixtureName = keyof typeof FIXTURE_URLS

export function readFixture(name: FixtureName): string {
  return readFileSync(path.join(FIXTURE_DIR, `${name}.html`), 'utf8')
}

/**
 * Replaces the test document with a fixture page. Scripts don't run in
 * jsdom, so client-rendered fixtures (Ashby) are rendered by `render`.
 */
export function loadFixture(name: FixtureName): { href: string } {
  const parsed = new DOMParser().parseFromString(readFixture(name), 'text/html')
  document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement)
  return { href: FIXTURE_URLS[name] }
}

/** Performs the Ashby fixture's client-side render synchronously. */
export function renderAshbyTemplate() {
  const template = document.getElementById('ashby-content') as HTMLTemplateElement
  document.getElementById('root')!.innerHTML = template.innerHTML
}
