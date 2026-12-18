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

/**
 * The Greenhouse posting as if the employer edited it after it was saved: a later deadline, one
 * requirement added and one removed, and a different sponsorship policy.
 */
export const GREENHOUSE_REVISIONS: [string, string][] = [
  ['Applications close on January 31, 2027.', 'Applications close on February 14, 2027.'],
  ['<li>Familiarity with Git and Linux</li>', '<li>Familiarity with Git and Linux</li>\n        <li>Experience with SQL databases</li>'],
  ['        <li>Coursework in distributed systems or robotics</li>\n', ''],
  [
    'Northwind Robotics is unable to sponsor or take over sponsorship of an employment visa (for example, H-1B) now or in the future.',
    'Northwind Robotics will sponsor an employment visa (for example, H-1B) for this role.',
  ],
]

export function revise(html: string, revisions: [string, string][]): string {
  return revisions.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`Fixture text not found: ${from}`)
    return text.replace(from, to)
  }, html)
}

/** Loads `html` as the test document, like `loadFixture`. */
export function loadHtml(html: string, href: string): { href: string } {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement)
  return { href }
}

/** Performs the Ashby fixture's client-side render synchronously. */
export function renderAshbyTemplate() {
  const template = document.getElementById('ashby-content') as HTMLTemplateElement
  document.getElementById('root')!.innerHTML = template.innerHTML
}
