import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import RichText from '../src/runtime/renderers/default/FormForgeRichText.vue'
import { describe, expect, it } from 'vitest'
import { sanitizeFormForgeInlineRichText, sanitizeFormForgeRichText } from '../src/runtime/utils/rich-text'

describe('sanitizeFormForgeRichText', () => {
  it('keeps supported formatting and strips unsafe links and scripts', () => {
    const sanitized = sanitizeFormForgeRichText(
      '<p>Hello <strong>world</strong> <script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a></p>'
    )

    expect(sanitized).toContain('<p>')
    expect(sanitized).toContain('<strong>world</strong>')
    expect(sanitized).toContain('<a href="https://example.com">good</a>')
    expect(sanitized).not.toContain('<script>')
    expect(sanitized).not.toContain('javascript:alert(1)')
    expect(sanitized).not.toContain('</a></a>')
  })

  it('renders labels inline by stripping paragraph tags', () => {
    expect(sanitizeFormForgeInlineRichText('<p>Prénom</p>')).toBe('Prénom')
    expect(sanitizeFormForgeInlineRichText('<p><strong>Prénom</strong></p>')).toBe('<strong>Prénom</strong>')
  })
})

describe('FormForge rich text policy', () => {
  it('keeps only link destinations and removes editor metadata', () => {
    const html = '<p class="note" data-id="1" aria-label="note" style="color:red"><b href="/other">See</b> <a href="/info" target="_blank">info</a></p>'
    expect(sanitizeFormForgeRichText(html)).toBe('<p><b>See</b> <a href="/info">info</a></p>')
  })

  it('preserves supported links and removes unsupported destinations', () => {
    for (const href of ['https://example.com', 'http://example.com', 'mailto:info@example.com', 'tel:123', '/help', '#notes']) {
      const html = `<a href="${href}">Link</a>`
      expect(sanitizeFormForgeInlineRichText(html)).toBe(html)
    }
    expect(sanitizeFormForgeRichText('<a href="ftp://example.com">Link</a>')).toBe('<a>Link</a>')
  })

  it('keeps list structure in help text and only phrasing content in inline labels', () => {
    const html = '<ul><li><em>One</em></li></ul>'
    expect(sanitizeFormForgeRichText(html)).toBe(html)
    expect(sanitizeFormForgeInlineRichText(html)).toBe('<em>One</em>')
  })

  it.each(['ul', 'ol'])('separates adjacent %s items only in inline labels', (tag) => {
    const html = `<${tag}><li>Oui</li><li>Non</li><li>Autre</li></${tag}>`
    expect(sanitizeFormForgeInlineRichText(html)).toBe('Oui Non Autre')
    expect(sanitizeFormForgeRichText(html)).toBe(html)
  })

  it('keeps existing spaces and filters nested list items before rendering an inline label', async () => {
    const value = '<ol><li><strong class="editor">A</strong><ul><li>B</li> <li>C</li></ul></li><li><a href="ftp://example.com">D</a></li></ol>'
    const html = await renderToString(h(RichText, { value, inline: true }))
    expect(html).toBe('<span><strong>A</strong> B C <a>D</a></span>')
  })

  it('preserves escaped list markup as text', () => {
    const text = '&lt;li&gt;Name&lt;/li&gt;'
    expect(sanitizeFormForgeInlineRichText(text)).toBe(text)
  })

  it('renders formatted help text on the server without a browser window', async () => {
    const value = '<p>Terms &amp; conditions<br><u>Read</u></p>'
    const html = await renderToString(h(RichText, { value, class: 'formforge-rich-text' }))
    expect(html).toBe(`<div class="formforge-rich-text">${value}</div>`)
  })

  it('renders an inline label on the server without paragraph wrappers', async () => {
    const value = '<p><strong>Name</strong></p>'
    expect(await renderToString(h(RichText, { value, inline: true }))).toBe('<span><strong>Name</strong></span>')
  })
})
