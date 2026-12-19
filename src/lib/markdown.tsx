import { Fragment, type ReactNode } from 'react'
import { isWebUrl } from '@/domain/url'

/**
 * Renders the small Markdown subset that `PRIVACY.md` uses: `#`/`##` headings, paragraphs, `-` lists,
 * `**bold**`, and `[text](https://…)` links. It builds React elements only (never raw HTML), and a link
 * to anything but a web address is shown as plain text.
 */
export function renderMarkdown(source: string): ReactNode[] {
  const blocks = source.replace(/\r\n/g, '\n').trim().split(/\n{2,}/)
  return blocks.map((block, index) => {
    const lines = block.split('\n')
    if (block.startsWith('# ')) return <h1 key={index}>{inline(block.slice(2))}</h1>
    if (block.startsWith('## ')) return <h2 key={index}>{inline(block.slice(3))}</h2>
    if (lines.every((line) => line.startsWith('- '))) {
      return (
        <ul key={index}>
          {lines.map((line, item) => (
            <li key={item}>{inline(line.slice(2))}</li>
          ))}
        </ul>
      )
    }
    return <p key={index}>{inline(lines.join(' '))}</p>
  })
}

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

function inline(text: string): ReactNode {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    const start = match.index
    if (start > last) parts.push(text.slice(last, start))
    const [whole, bold, label, href] = match
    if (bold !== undefined) parts.push(<strong key={start}>{bold}</strong>)
    else if (isWebUrl(href)) {
      parts.push(
        <a key={start} href={href} target="_blank" rel="noreferrer">
          {label}
        </a>,
      )
    } else parts.push(<Fragment key={start}>{label ?? whole}</Fragment>)
    last = start + whole.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
