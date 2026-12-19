import { describe, expect, it } from 'vitest'
import { collectBlocks } from './blocks'
import { htmlToFragment } from './text'

describe('htmlToFragment', () => {
  it('parses structured-data HTML into an inert document, not the page', () => {
    const root = htmlToFragment('<p>Build robots.</p><img src="https://tracker.example/pixel.gif" onerror="window.pwned = 1"><script>window.pwned = 1</script>')
    // A document with no window: nothing in it can load or run.
    expect(root.ownerDocument).not.toBe(document)
    expect(root.ownerDocument.defaultView).toBeNull()
    expect((window as { pwned?: number }).pwned).toBeUndefined()
    expect(collectBlocks(root, { checkVisibility: false }).map((b) => b.text)).toEqual(['Build robots.'])
  })

  it('decodes a description that the site HTML-escaped', () => {
    const root = htmlToFragment('&lt;h3&gt;What you will do&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Ship features&lt;/li&gt;&lt;/ul&gt;')
    expect(root.querySelector('h3')?.textContent).toBe('What you will do')
    expect(root.querySelector('li')?.textContent).toBe('Ship features')
    expect(root.ownerDocument.defaultView).toBeNull()
  })
})
