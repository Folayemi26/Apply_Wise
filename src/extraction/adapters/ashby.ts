import { firstMatch, inlineText } from '../dom/text'
import { type Adapter, compact, layoutValue, titleCaseSlug, urlValue } from './types'

// Ashby renders client-side, so isReady waits for the heading and body.
const TITLE = ['h1.ashby-job-posting-heading', '[class*="ashby-job-posting-heading"]', 'main h1', 'h1']
const DESCRIPTION = [
  '.ashby-job-posting-right-pane [class*="descriptionText"]',
  '[class*="_descriptionText"]',
  '.ashby-job-posting-right-pane',
]
const FORM = ['.ashby-application-form-container', 'form[class*="application" i]', '[class*="_applicationForm"]']

/** Reads a labelled value from Ashby's left pane (e.g. "Location", "Employment Type"). */
function leftPaneValue(doc: Document, heading: RegExp): Element | null {
  const sections = doc.querySelectorAll('.ashby-job-posting-left-pane > div, [class*="_section_"]')
  for (const section of sections) {
    const title = section.querySelector('h2, h3, dt, [class*="heading" i], [class*="label" i]')
    if (title && heading.test(inlineText(title))) {
      return section.querySelector('p, dd, span:not([class*="heading" i])') ?? null
    }
  }
  return null
}

export const ashby: Adapter = {
  platform: 'ashby',
  label: 'Ashby',
  matches: (url) => /(^|\.)ashbyhq\.com$/.test(url.hostname),
  isReady: (doc) => !!firstMatch(doc, TITLE) && (!!firstMatch(doc, DESCRIPTION) || !!firstMatch(doc, FORM)),
  capture(doc, url) {
    const [, company, postingId] = url.pathname.split('/')
    return {
      values: compact({
        title: layoutValue(firstMatch(doc, TITLE), 'Ashby job header'),
        company: urlValue(titleCaseSlug(company), 'Ashby job board URL'),
        location: layoutValue(leftPaneValue(doc, /^location$/i), 'Ashby job details: Location'),
        employmentType: layoutValue(leftPaneValue(doc, /employment type/i), 'Ashby job details: Employment Type'),
        workplaceType: layoutValue(leftPaneValue(doc, /location type|workplace/i), 'Ashby job details: Location Type'),
        salary: layoutValue(leftPaneValue(doc, /compensation/i), 'Ashby job details: Compensation'),
        jobId: urlValue(postingId && /^[0-9a-f-]{20,}$/i.test(postingId) ? postingId : undefined, 'Job URL'),
      }),
      description: firstMatch(doc, DESCRIPTION),
      descriptionLocation: 'Ashby job description',
      formRoot: firstMatch(doc, FORM),
    }
  },
}
