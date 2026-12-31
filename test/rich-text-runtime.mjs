import assert from 'node:assert/strict'
import process from 'node:process'
import { sanitizeFormForgeInlineRichText, sanitizeFormForgeRichText } from '../dist/runtime/utils/rich-text.js'

const runtime = process.versions.bun ? 'bun' : 'node'
assert.equal(runtime, process.argv[2])
assert.equal(typeof window, 'undefined')

const input = '<p class="editor">Terms &amp; <strong>conditions</strong><br><a href="/help" target="_blank">Help</a> <a href="ftp://example.com">Other</a></p>'
const expected = 'Terms &amp; <strong>conditions</strong><br><a href="/help">Help</a> <a>Other</a>'

assert.equal(sanitizeFormForgeRichText(input), `<p>${expected}</p>`)
assert.equal(sanitizeFormForgeInlineRichText(input), expected)
assert.equal(sanitizeFormForgeRichText(input), `<p>${expected}</p>`)

const list = '<ul><li><em>One</em></li><li>Two</li></ul>'
assert.equal(sanitizeFormForgeInlineRichText(list), '<em>One</em> Two')
assert.equal(sanitizeFormForgeRichText(list), list)
