import { firstMatch } from '../dom/text'
import { type Adapter, compact, layoutValue } from './types'

// Partial support: Workday uses stable data-automation-id attributes on job
// detail pages, but multi-step applications live behind sign-in.
const auto = (id: string) => `[data-automation-id="${id}"]`
const TITLE = [auto('jobPostingHeader'), 'h2[data-automation-id="jobPostingHeader"]']
const DESCRIPTION = [auto('jobPostingDescription')]

export const workday: Adapter = {
  platform: 'workday',
  label: 'Workday',
  matches: (url) => /(^|\.)myworkdayjobs\.com$|(^|\.)myworkdaysite\.com$/.test(url.hostname),
  isReady: (doc) => !!firstMatch(doc, TITLE) && !!firstMatch(doc, DESCRIPTION),
  capture(doc) {
    const dd = (id: string) => doc.querySelector(`${auto(id)} dd`) ?? doc.querySelector(auto(id))
    return {
      values: compact({
        title: layoutValue(firstMatch(doc, TITLE), 'Workday job header'),
        location: layoutValue(dd('locations'), 'Workday job details: Locations'),
        employmentType: layoutValue(dd('time'), 'Workday job details: Time Type'),
        jobId: layoutValue(dd('requisitionId'), 'Workday job details: Job Requisition ID'),
      }),
      description: firstMatch(doc, DESCRIPTION),
      descriptionLocation: 'Workday job description',
      formRoot: doc.querySelector(auto('applyFlowPage')) ?? null,
    }
  },
}
