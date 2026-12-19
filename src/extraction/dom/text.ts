// DOM helpers shared by the content-script side of extraction.

export function cleanText(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/[   ]/g, ' ')
    .replace(/[​-‍﻿]/g, '')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Text of an element with whitespace collapsed to single spaces. */
export function inlineText(el: Element | null | undefined): string {
  return cleanText(el?.textContent).replace(/\s+/g, ' ')
}

/** True if the element or an ancestor is hidden from the user. */
export function isHidden(el: Element): boolean {
  const view = el.ownerDocument.defaultView
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (node instanceof HTMLElement && node.hidden) return true
    if (node.getAttribute('aria-hidden') === 'true') return true
    if (view && node.isConnected) {
      const style = view.getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden') return true
    }
  }
  return false
}

export function firstMatch(root: ParentNode, selectors: string[]): Element | null {
  for (const selector of selectors) {
    const el = root.querySelector(selector)
    if (el && inlineText(el)) return el
  }
  return null
}

/**
 * Parses markup from the page's structured data into an inert document: its
 * scripts never run and its images, styles and frames never load, so reading
 * a description can't trigger requests or code. Returns the document's body.
 */
export function htmlToFragment(html: string): HTMLElement {
  const parser = new DOMParser()
  let markup = html
  // Some sites HTML-escape the description inside JSON-LD.
  if (!/<[a-z][\s\S]*>/i.test(markup) && /&lt;[a-z]/i.test(markup)) {
    markup = parser.parseFromString(markup, 'text/html').body.textContent ?? ''
  }
  return parser.parseFromString(markup, 'text/html').body
}
