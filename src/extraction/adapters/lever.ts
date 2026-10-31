import { firstMatch } from '../dom/text'
import { type Adapter, compact, layoutValue, titleCaseSlug, urlValue } from './types'

const TITLE = ['.posting-headline h2', '.posting-header h2', '.posting-headline h1']
const DESCRIPTION = ['.posting-page .content', '.content-wrapper.posting-page', '.section-wrapper.page-full-width']
const FORM = ['#application-form', 'form.application-form', '.application-page form', 'form[action*="/apply"]']

function logoName(doc: Document): string | undefined {
  const alt = doc.querySelector('.main-header-logo img')?.getAttribute('alt')?.replace(/\s*logo\s*$/i, '').trim()
  return alt || undefined
}

export const lever: Adapter = {
  platform: 'lever',
  label: 'Lever',
  matches: (url) => /(^|\.)lever\.co$/.test(url.hostname),
  isReady: (doc) => !!firstMatch(doc, TITLE) && (!!firstMatch(doc, DESCRIPTION) || !!firstMatch(doc, FORM)),
  capture(doc, url) {
    const [, company, postingId] = url.pathname.split('/')
    const categories = '.posting-categories'
    // The description lives in several sibling sections; collect their parent.
    const intro = doc.querySelector('[data-qa="job-description"]')
    const description = intro?.closest('.content') ?? intro?.closest('.section-wrapper') ?? firstMatch(doc, DESCRIPTION)
    return {
      values: compact({
        title: layoutValue(firstMatch(doc, TITLE), 'Lever posting header'),
        company:
          urlValue(logoName(doc), 'Lever page header logo') ?? urlValue(titleCaseSlug(company), 'Lever posting URL'),
        location: layoutValue(doc.querySelector(`${categories} .location, ${categories} .sort-by-location`), 'Lever posting categories'),
        employmentType: layoutValue(
          doc.querySelector(`${categories} .commitment, ${categories} .sort-by-commitment`),
          'Lever posting categories',
        ),
        workplaceType: layoutValue(doc.querySelector(`${categories} .workplaceTypes`), 'Lever posting categories'),
        jobId: urlValue(postingId && /^[0-9a-f-]{20,}$/i.test(postingId) ? postingId : undefined, 'Job URL'),
      }),
      description,
      descriptionLocation: 'Lever job description',
      formRoot: firstMatch(doc, FORM),
    }
  },
}
