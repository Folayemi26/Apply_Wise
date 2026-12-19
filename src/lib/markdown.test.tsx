import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown'

const html = (source: string) => render(<div>{renderMarkdown(source)}</div>).container.innerHTML

describe('renderMarkdown', () => {
  it('renders headings, paragraphs, lists, bold, and web links', () => {
    expect(html('# Title\n\nOne line\ncontinues.\n\n## Part\n\n- **First** item\n- See [the store](https://chromewebstore.google.com/)')).toBe(
      '<div><h1>Title</h1><p>One line continues.</p><h2>Part</h2><ul><li><strong>First</strong> item</li>' +
        '<li>See <a href="https://chromewebstore.google.com/" target="_blank" rel="noreferrer">the store</a></li></ul></div>',
    )
  })

  it('never renders raw HTML, and shows links to anything but a web address as text', () => {
    const out = html('<img src=x onerror=alert(1)> [click](javascript:void0) [file](file:///etc/passwd)')
    expect(out).toBe('<div><p>&lt;img src=x onerror=alert(1)&gt; click file</p></div>')
  })

  it('renders the real privacy policy with one top-level heading and no leftover Markdown', () => {
    const policy = readFileSync(path.resolve(import.meta.dirname, '../../PRIVACY.md'), 'utf8')
    const { container } = render(<div>{renderMarkdown(policy)}</div>)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelectorAll('h2').length).toBeGreaterThan(5)
    expect(container.textContent).not.toMatch(/\*\*|^#|\]\(/m)
  })
})
