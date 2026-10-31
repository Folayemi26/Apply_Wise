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

function requirementOf(control: Control, label: string): RequirementLevel {
  if (control.required || control.getAttribute('aria-required') === 'true') return 'required'
  if (/\*\s*$|\(required\)/i.test(label)) return 'required'
  if (/\(optional\)/i.test(label)) return 'optional'
  return 'unknown'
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
    if (!label || SENSITIVE_FIELD.test(label) || CONTACT_FIELD.test(label.replace(/\*\s*$/, '').trim())) continue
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

    const maxLength = 'maxLength' in control && control.maxLength > 0 ? control.maxLength : null
    fields.push({
      label: label.slice(0, 500),
      kind: kindOf(control),
      required: requirementOf(control, label),
      accept: control instanceof HTMLInputElement && control.type === 'file' ? control.accept || null : null,
      maxLength,
      options: options.slice(0, MAX_OPTIONS),
      hint: hintFor(control, doc),
    })
  }
  return fields
}
