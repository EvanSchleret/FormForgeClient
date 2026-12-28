import { sanitize, type Config } from 'isomorphic-dompurify'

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
