import createDOMPurify, { type Config } from 'dompurify'
import { window as serverWindow } from 'purify-edge'

const purifier = createDOMPurify(import.meta.client ? window : serverWindow)

if (purifier.isSupported) {
  purifier.addHook('uponSanitizeElement', (node, { tagName, allowedTags }) => {
    if (tagName !== 'li' || allowedTags.li || !node.ownerDocument) {
      return
    }

    const previous = node.previousSibling
    if (previous && !/\s$/.test(previous.nodeValue ?? '') && !/^\s/.test(node.firstChild?.nodeValue ?? '')) {
      node.insertBefore(node.ownerDocument.createTextNode(' '), node.firstChild)
    }
  })
}

function sanitize(value: string, config: Config): string {
  return purifier.isSupported ? purifier.sanitize(value, config) : ''
}

const inlineTags = ['a', 'b', 'br', 'em', 'i', 'strong', 'u']
const inlineConfig: Config = {
  ALLOWED_TAGS: inlineTags,
  ALLOWED_ATTR: [],
  ADD_ATTR: (attribute, tag) => tag === 'a' && attribute === 'href',
  ALLOW_ARIA_ATTR: false,
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|\/|#)/i
}

const blockConfig: Config = {
  ...inlineConfig,
  ALLOWED_TAGS: [...inlineTags, 'li', 'ol', 'p', 'ul']
}

export function sanitizeFormForgeRichText(value: string | null | undefined): string {
  return typeof value === 'string' && value !== '' ? sanitize(value, blockConfig) : ''
}

export function sanitizeFormForgeInlineRichText(value: string | null | undefined): string {
  return typeof value === 'string' && value !== '' ? sanitize(value, inlineConfig).trim() : ''
}
