import type { FormField, FormFieldKind, RequirementLevel } from '@/domain/job'
import { cleanText, inlineText, isHidden } from './text'

/** Fields whose labels match are never captured, not even their label. */
export const SENSITIVE_FIELD =
  /password|passcode|social security|\bssn\b|\bsin\b|passport|national (?:id|identity)|tax (?:id|identification)|\b(?:itin|ein)\b|driver'?s? licen[cs]e|bank|routing|account number|iban|swift|credit card|card number|\bcvv\b|\bcvc\b|expir(?:y|ation) date|date of birth|birth ?date|\bdob\b|alien (?:registration )?number|\ba-number\b|i-94/i

/** Contact details carry no information about requirements, so they are skipped. */
const CONTACT_FIELD =
  /^(?:legal |preferred |full |first |last |middle |given |family )?name\b|^(?:e-?mail|phone|mobile|telephone|address|street|city|state|province|zip|postal|country)\b|^(?:current )?location$|^pronouns?$/i

const MAX_FIELDS = 80
const MAX_OPTIONS = 15

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

/** Escapes a value for use inside a double-quoted attribute selector. */
const attr = (value: string) => value.replace(/["\\]/g, '\\$&')

function labelFor(control: Control, doc: Document): string {
  const byLabelledBy = control
    .getAttribute('aria-labelledby')
    ?.split(/\s+/)
    .map((id) => inlineText(doc.getElementById(id)))
    .filter(Boolean)
    .join(' ')
  if (byLabelledBy) return byLabelledBy

  if (control.id) {
    const label = doc.querySelector(`label[for="${attr(control.id)}"]`)
    if (label && inlineText(label)) return inlineText(label)
  }
  const wrapping = control.closest('label')
  if (wrapping && inlineText(wrapping)) return inlineText(wrapping)

  const aria = control.getAttribute('aria-label')
  if (aria?.trim()) return cleanText(aria)

  // Custom field markup (Lever, Ashby): the question sits in a nearby element.
  const container = control.closest('li, .application-question, [class*="field" i], [class*="question" i], fieldset')
  const question = container?.querySelector('label, legend, .application-label, [class*="label" i], [class*="title" i]')
  if (question && inlineText(question)) return inlineText(question)

  return cleanText(control.getAttribute('placeholder') ?? control.getAttribute('name') ?? '')
}

function hintFor(control: Control, doc: Document): string | null {
  const ids = control.getAttribute('aria-describedby')?.split(/\s+/) ?? []
  const described = ids.map((id) => inlineText(doc.getElementById(id))).filter(Boolean).join(' ')
  if (described) return described.slice(0, 300)
  const container = control.closest('.application-question, [class*="field" i], [class*="question" i], li, fieldset')
  const hint = container?.querySelector('.description, .hint, [class*="description" i], [class*="hint" i], small')
  return hint && inlineText(hint) ? inlineText(hint).slice(0, 300) : null
}

/** A required mark at the end of a label: "*", Lever's "✱", or "(required)". */
const REQUIRED_LABEL = /[*✱]\s*$|\(required\)/i
/** A marker element's text: an asterisk, or the word "required". */
const MARKER_TEXT = /^\(?(?:[*✱]|required)\)?$/i
/**
 * Equal-opportunity self-identification questions. US employers must keep these voluntary,
 * so an unmarked one is never required.
 */
const SELF_ID_LABEL =
  /\b(?:gender|sex|sexual orientation|race|racial|ethnicity|ethnic|hispanic|latin[oax]|veteran|disabilit(?:y|ies)|transgender|pronouns)\b/i
/** A heading over a part of the form that says its questions are voluntary. */
const VOLUNTARY_HEADING = /voluntary|self[- ]identif|optional|equal (?:employment|opportunity)|\bEEO\b/i

const FIELD_CONTAINER = '.field, [class*="field" i], .application-question, [class*="question" i], li, fieldset'

/** The field's own wrapper, if it holds no other question. */
function ownContainer(control: Control): Element | null {
  const container = control.closest(FIELD_CONTAINER)
  if (!container) return null
  const keys = new Set(
    Array.from(container.querySelectorAll<Control>('input, textarea, select'))
      .filter((c) => !(c instanceof HTMLInputElement && c.type === 'hidden'))
      .map((c) => c.name || c.id || c),
  )
  return keys.size === 1 ? container : null
}

/** A class that names the required state ("required", Ashby's "_required_1x2y"), not "not-required". */
const REQUIRED_CLASS = /(?:^|\s)_?required(?:$|[\s_-])/i

/**
 * A required mark the label's text doesn't carry: a marker element ("*" or "required" in an
 * element whose class says required or asterisk), or a label whose class says required and
 * whose asterisk is drawn by CSS.
 */
function markedByElement(control: Control, doc: Document): boolean {
  const labels = control.id ? Array.from(doc.querySelectorAll(`label[for="${attr(control.id)}"]`)) : []
  const container = ownContainer(control)
  if (labels.some((label) => REQUIRED_CLASS.test(label.getAttribute('class') ?? ''))) return true
  for (const scope of [...labels, ...(container ? [container] : [])]) {
    for (const marker of scope.querySelectorAll('[class*="required" i], [class*="asterisk" i], abbr[title*="required" i]')) {
      if (marker === control) continue
      if (MARKER_TEXT.test(cleanText(marker.textContent)) || /required/i.test(marker.getAttribute('title') ?? '')) return true
      const isQuestion = marker.matches('label, legend, [class*="label" i], [class*="title" i]')
      if (isQuestion && REQUIRED_CLASS.test(marker.getAttribute('class') ?? '')) return true
    }
  }
  return false
}

function requirementOf(control: Control, label: string, doc: Document): RequirementLevel {
  if (control.required || control.getAttribute('aria-required') === 'true') return 'required'
  if (REQUIRED_LABEL.test(label) || markedByElement(control, doc)) return 'required'
  if (/\(optional\)/i.test(label)) return 'optional'
  return 'unknown'
}

/** The text of the last heading or legend before `control` inside `root`. */
function headingBefore(control: Control, root: ParentNode): string {
  let last = ''
  for (const heading of root.querySelectorAll('h1, h2, h3, h4, h5, h6, legend, [role="heading"]')) {
    if (heading.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING || heading.contains(control)) {
      last = inlineText(heading)
    } else break
  }
  return last
}

function kindOf(control: Control): FormFieldKind {
  if (control instanceof HTMLTextAreaElement) return 'textarea'
  if (control instanceof HTMLSelectElement) return 'select'
  switch (control.type) {
    case 'file':
      return 'file'
    case 'radio':
      return 'radio'
    case 'checkbox':
      return 'checkbox'
    case 'url':
      return 'url'
    case 'text':
    case 'search':
    case '':
      return 'text'
    default:
      return 'other'
  }
}

function groupLabel(control: HTMLInputElement, doc: Document): string {
  const fieldset = control.closest('fieldset')
  const legend = fieldset?.querySelector('legend')
  if (legend && inlineText(legend)) return inlineText(legend)
  const group = control.closest('[role="radiogroup"], [role="group"]')
  const groupLabelledBy = group?.getAttribute('aria-labelledby')
  if (groupLabelledBy) return inlineText(doc.getElementById(groupLabelledBy))
  if (group?.getAttribute('aria-label')) return cleanText(group.getAttribute('aria-label'))
  const container = control.closest('.application-question, [class*="question" i], [class*="field" i], li')
  const question = Array.from(
    container?.querySelectorAll('label, .application-label, [class*="label" i], [class*="title" i]') ?? [],
  ).find((el) => !el.querySelector('input') && inlineText(el))
  return question ? inlineText(question) : ''
}

/**
 * Lists visible application questions and uploads under `root`: labels,
 * constraints, and options only. Never reads what the user entered, and
 * skips sensitive and contact fields entirely.
 */
export function scanForm(root: ParentNode, doc: Document): FormField[] {
  const fields: FormField[] = []
  const seenGroups = new Set<string>()
  // Set when any field, contact fields included, carries a required mark. On such a form an
  // unmarked field is one the employer chose not to mark, so it isn't required.
  let formMarksRequired = false

  for (const control of root.querySelectorAll<Control>('input, textarea, select')) {
    if (fields.length >= MAX_FIELDS) break
    if (control instanceof HTMLInputElement && ['hidden', 'password', 'submit', 'button', 'reset', 'image'].includes(control.type)) {
      continue
    }
    if (/cc-|one-time-code|new-password|current-password|bday/.test(control.getAttribute('autocomplete') ?? '')) continue
    // Upload inputs are often visually hidden behind a styled button, so only
    // their surrounding question needs to be visible.
    const visibilityTarget =
      control instanceof HTMLInputElement && control.type === 'file'
        ? (control.closest('.field, [class*="field" i], .application-question, li, fieldset') ?? control.parentElement?.parentElement)
        : control
    if (visibilityTarget && isHidden(visibilityTarget)) continue

    const isChoice = control instanceof HTMLInputElement && (control.type === 'radio' || control.type === 'checkbox')
    if (isChoice && control.name) {
      if (seenGroups.has(control.name)) continue
      seenGroups.add(control.name)
    }

    const label = isChoice ? groupLabel(control as HTMLInputElement, doc) || labelFor(control, doc) : labelFor(control, doc)
    let required = requirementOf(control, label, doc)
    if (required === 'required') formMarksRequired = true
    if (!label || SENSITIVE_FIELD.test(label) || CONTACT_FIELD.test(label.replace(/[*✱]\s*$/, '').trim())) continue
    if (SENSITIVE_FIELD.test(control.name ?? '') || SENSITIVE_FIELD.test(control.id ?? '')) continue

    let options: string[] = []
    if (control instanceof HTMLSelectElement) {
      options = Array.from(control.options)
        .map((option) => cleanText(option.textContent))
        .filter((text) => text && !/^(select|choose|--)/i.test(text))
    } else if (isChoice && control.name) {
      options = Array.from(root.querySelectorAll<HTMLInputElement>(`input[name="${attr(control.name)}"]`)).map(
        (input) => labelFor(input, doc),
      )
    }

    if (required === 'unknown' && (SELF_ID_LABEL.test(label) || VOLUNTARY_HEADING.test(headingBefore(control, root)))) {
      required = 'optional'
    }

    const maxLength = 'maxLength' in control && control.maxLength > 0 ? control.maxLength : null
    fields.push({
      label: label.slice(0, 500),
      kind: kindOf(control),
      required,
      accept: control instanceof HTMLInputElement && control.type === 'file' ? control.accept || null : null,
      maxLength,
      options: options.slice(0, MAX_OPTIONS),
      hint: hintFor(control, doc),
    })
  }
  if (!formMarksRequired) return fields
  return fields.map((field) => (field.required === 'unknown' ? { ...field, required: 'optional' } : field))
}
