import type { FormForgeManagementForm } from '../types'
import { normalizeNetworkFormForgeError } from '../validation/errors'

export function assertFormForgeConfirmation(form: FormForgeManagementForm, revision?: string, identifier?: string | null) {
  const identifiers = [form?.key, form?.form_key, form?.form_uuid, form?.uuid, form?.id].filter(Boolean)
  if ((!identifier && !identifiers.length)
    || (identifier && identifiers.length && !identifiers.includes(identifier))
    || (revision && !form?.revision_id?.trim())
    || (!identifiers.length && !form?.revision_id)) {
    throw normalizeNetworkFormForgeError('Missing or inconsistent form confirmation')
  }
}
