import type { TextBlock } from '@/domain/job'
import { cleanText, isHidden } from './text'

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IMG', 'VIDEO', 'AUDIO', 'IFRAME', 'CANVAS',
  'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'FORM', 'NAV', 'FOOTER',
])
const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])
const BLOCK_TAGS = new Set([
  'P', 'DIV', 'SECTION', 'ARTICLE', 'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'TABLE', 'TR', 'TD', 'TH',
  'BLOCKQUOTE', 'PRE', 'HEADER', 'MAIN', 'ASIDE', ...HEADING_TAGS,
])

const MAX_BLOCKS = 600
const MAX_BLOCK_CHARS = 2_000

/** A short line that is entirely bold, or ends with a colon, reads as a heading. */
function looksLikeHeading(el: Element, text: string): boolean {
  if (text.length > 90 || /[.!?]$/.test(text)) return false
  if (/:$/.test(text) && text.length <= 60) return true
  const strong = el.querySelector(':scope > strong, :scope > b, :scope > span > strong, :scope > u')
  return !!strong && cleanText(strong.textContent) === text
}

/**
 * Flattens a description element into ordered text blocks, each tagged with
 * the nearest heading. Hidden elements and form controls are skipped.
 */
export function collectBlocks(root: Element, { checkVisibility = true } = {}): TextBlock[] {
  const blocks: TextBlock[] = []
  let section: string | null = null
  let buffer = ''
  let listDepth = 0

  const push = (raw: string, kind: TextBlock['kind']) => {
    if (blocks.length >= MAX_BLOCKS) return
    const text = cleanText(raw).replace(/\s*\n\s*/g, ' ').replace(/^[•●▪◦·\-*–]\s*/, '').slice(0, MAX_BLOCK_CHARS)
    if (!text) return
    if (kind === 'heading') {
      section = text.replace(/:$/, '')
      blocks.push({ text, kind, section: null })
    } else {
      blocks.push({ text, kind, section })
    }
  }

  const flush = () => {
    if (buffer.trim()) push(buffer, listDepth > 0 ? 'list_item' : 'paragraph')
    buffer = ''
  }

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      buffer += node.textContent ?? ''
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    const tag = el.tagName.toUpperCase()
    if (SKIP_TAGS.has(tag)) return
    if (checkVisibility && isHidden(el)) return
    if (tag === 'BR') {
      flush()
      return
    }

    if (!BLOCK_TAGS.has(tag)) {
      el.childNodes.forEach(walk)
      return
    }

    flush()
    const text = cleanText(el.textContent)
    const hasBlockChildren = Array.from(el.children).some((child) => BLOCK_TAGS.has(child.tagName.toUpperCase()))

    if (HEADING_TAGS.has(tag)) {
      push(text, 'heading')
      return
    }
    if (!hasBlockChildren && text && (tag === 'P' || tag === 'DIV' || tag === 'DT') && looksLikeHeading(el, text)) {
      push(text, 'heading')
      return
    }
    if (tag === 'LI') listDepth++
    el.childNodes.forEach(walk)
    flush()
    if (tag === 'LI') listDepth--
  }

  walk(root)
  flush()
  return blocks
}
