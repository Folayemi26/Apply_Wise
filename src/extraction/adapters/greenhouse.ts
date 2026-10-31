import { firstMatch } from '../dom/text'
import { type Adapter, compact, layoutValue, titleCaseSlug, urlValue } from './types'

// Greenhouse serves two layouts: the classic boards.greenhouse.io pages and
// the newer job-boards.greenhouse.io pages. Selectors cover both.
const TITLE = ['.job__title h1', 'h1.section-header', '#header .app-title', '.app-title', 'h1']
const COMPANY = ['#header .company-name', '.company-name', '.job__header .company']
const LOCATION = ['.job__location', '#header .location', '.location']
const DESCRIPTION = ['.job__description', '#content', '.job-post .content', '[class*="job__description"]']
const FORM = ['#application-form', '#application_form', 'form#application', 'form[action*="applications"]']

export const greenhouse: Adapter = {
  platform: 'greenhouse',
  label: 'Greenhouse',
  matches: (url, doc) =>
    /(^|\.)greenhouse\.io$/.test(url.hostname) || !!doc.querySelector('#grnhse_app, meta[content*="greenhouse.io"]'),
  isReady: (doc) => !!firstMatch(doc, TITLE) && !!firstMatch(doc, DESCRIPTION),
  capture(doc, url) {
    const [, board] = url.pathname.split('/')
    return {
      values: compact({
        title: layoutValue(firstMatch(doc, TITLE), 'Greenhouse job header'),
        company:
          layoutValue(firstMatch(doc, COMPANY), 'Greenhouse job header') ??
          urlValue(titleCaseSlug(board === 'embed' ? undefined : board), 'Greenhouse board URL'),
        location: layoutValue(firstMatch(doc, LOCATION), 'Greenhouse job header'),
        jobId: urlValue(url.pathname.match(/\/jobs\/(\d+)/)?.[1] ?? url.searchParams.get('gh_jid') ?? undefined, 'Job URL'),
      }),
      description: firstMatch(doc, DESCRIPTION),
      descriptionLocation: 'Greenhouse job description',
      formRoot: firstMatch(doc, FORM),
    }
  },
}
