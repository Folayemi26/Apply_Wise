import { firstMatch } from '../dom/text'
import { type Adapter, compact, layoutValue, urlValue } from './types'

// Partial support: LinkedIn changes class names often. Covers the job view
// page and the right-hand detail pane of job search results.
const TITLE = [
  '.job-details-jobs-unified-top-card__job-title h1',
  '.jobs-unified-top-card__job-title',
  '.top-card-layout__title',
  'h1.t-24',
]
const COMPANY = [
  '.job-details-jobs-unified-top-card__company-name a',
  '.job-details-jobs-unified-top-card__company-name',
  '.jobs-unified-top-card__company-name',
  '.topcard__org-name-link',
]
const LOCATION = [
  '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
  '.jobs-unified-top-card__bullet',
  '.topcard__flavor--bullet',
]
const DESCRIPTION = ['#job-details', '.jobs-description__content', '.show-more-less-html__markup', '.description__text']

export const linkedin: Adapter = {
  platform: 'linkedin',
  label: 'LinkedIn',
  matches: (url) => /(^|\.)linkedin\.com$/.test(url.hostname) && url.pathname.startsWith('/jobs'),
  isReady: (doc) => !!firstMatch(doc, TITLE) && !!firstMatch(doc, DESCRIPTION),
  capture(doc, url) {
    const jobId = url.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] ?? url.searchParams.get('currentJobId') ?? undefined
    return {
      values: compact({
        title: layoutValue(firstMatch(doc, TITLE), 'LinkedIn job header'),
        company: layoutValue(firstMatch(doc, COMPANY), 'LinkedIn job header'),
        location: layoutValue(firstMatch(doc, LOCATION), 'LinkedIn job header'),
        jobId: urlValue(jobId, 'Job URL'),
      }),
      description: firstMatch(doc, DESCRIPTION),
      descriptionLocation: 'LinkedIn job description',
      // Easy Apply runs in a modal that ApplyWise does not inspect.
      formRoot: null,
    }
  },
}
