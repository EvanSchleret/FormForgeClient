import { computed, ref, toRaw, watch } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const createForm = vi.fn<(input: Record<string, unknown>) => Promise<{
  uuid: string
  key: string
  public_url: string
}>>(async () => ({
  uuid: 'form-uuid',
  key: 'form-key',
  public_url: 'https://example.test/forms/form-key'
}))

const patchForm = vi.fn()
const publishForm = vi.fn()
const unpublishForm = vi.fn()

vi.mock('#imports', () => ({
  computed,
  ref,
  toRaw,
  watch
}))

vi.mock('../src/runtime/composables/useFormForgeClient', () => ({
  useFormForgeClient: () => ({
    createForm,
    patchForm,
    publishForm,
    unpublishForm
  })
}))

describe('useFormForgeBuilder', () => {
  beforeEach(() => {
    createForm.mockClear()
    patchForm.mockClear()
    publishForm.mockClear()
    unpublishForm.mockClear()
  })

  it('auto publishes on save when autoPublishOnSave is enabled', async () => {
    const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')

    const builder = useFormForgeBuilder({
      autoPublishOnSave: true
    })

    builder.draft.value.title = 'System form'

    await builder.save({
      autoPublish: false
    })

    expect(createForm).toHaveBeenCalledTimes(1)
    const call = createForm.mock.calls[0] as unknown as [Record<string, unknown>] | undefined

    expect(call?.[0]).toMatchObject({
      title: 'System form',
      auto_publish: true
    })
    expect(call?.[0]).not.toHaveProperty('access_code_required')
  })

  it('saves an access code once and clears the plaintext draft value', async () => {
    patchForm.mockResolvedValue({
      uuid: 'form-uuid',
      key: 'form-key',
      has_access_code: true
    })

    const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
    const builder = useFormForgeBuilder({
      formUuid: 'form-uuid',
      initial: {
        title: 'Protected form',
        access_code_required: true,
        access_code: 'visitor-code',
        has_access_code: false
      }
    })

    await builder.save()

    const call = patchForm.mock.calls[0] as unknown as [string, Record<string, unknown>] | undefined
    expect(call?.[1]).toMatchObject({
      access_code_required: true,
      access_code: 'visitor-code'
    })
    expect(builder.draft.value.access_code).toBeNull()
    expect(builder.draft.value.has_access_code).toBe(true)
  })

  it('keeps both settings visibility props working as hide aliases', async () => {
    const { isFormForgeBuilderSettingsHidden } = await import('../src/runtime/composables/useFormForgeBuilder')

    expect(isFormForgeBuilderSettingsHidden(false, false)).toBe(false)
    expect(isFormForgeBuilderSettingsHidden(true, false)).toBe(true)
    expect(isFormForgeBuilderSettingsHidden(false, true)).toBe(true)
  })

  it('uses localized default labels when locale is set', async () => {
    const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')

    const builder = useFormForgeBuilder({
      locale: 'fr'
    })

    expect(builder.draft.value.pages[0]?.fields[0]?.label).toBe('Texte libre')

    const page = builder.draft.value.pages[0]
    if (page === undefined) {
      return
    }

    builder.addField(page.page_key, 'address')

    expect(page.fields.at(-1)?.address_fields).toEqual([
      { key: 'line1', label: "Ligne d'adresse 1", visible: true, required: true },
      { key: 'line2', label: "Ligne d'adresse 2", visible: false, required: false },
      { key: 'city', label: 'Ville', visible: true, required: true },
      { key: 'state', label: 'État', visible: false, required: false },
      { key: 'zip', label: 'Code postal', visible: true, required: true },
      { key: 'country', label: 'Pays', visible: true, required: true }
    ])
  })

  it('adds a new block with its first question', async () => {
    const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')

    const builder = useFormForgeBuilder()
    const initialPageCount = builder.draft.value.pages.length

    const page = builder.addPage('address')

    expect(builder.draft.value.pages).toHaveLength(initialPageCount + 1)
    expect(page.title).toBe(`Page ${initialPageCount + 1}`)
    expect(page.fields).toHaveLength(1)
    expect(page.fields[0]?.type).toBe('address')
    expect(page.fields[0]?.page_key).toBe(page.page_key)

    builder.draft.value.title = 'Generated pages'
    await builder.save()

    const payload = createForm.mock.calls[0]?.[0] as { pages: Array<{ title: string }> } | undefined
    expect(payload?.pages.map((item) => item.title)).toEqual(['Page 1', `Page ${initialPageCount + 1}`])
  })
})

it('publishes only after flushing and saves changes during publication against the new revision', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formUuid: 'form', revisionId: 'r1', initial: { title: 'First' } })
  patchForm.mockReset().mockResolvedValueOnce({ revision_id: 'r2' }).mockResolvedValueOnce({ revision_id: 'r4', is_published: true, has_unpublished_changes: true })
  let release!: () => void
  publishForm.mockReset().mockImplementation(() => new Promise((resolve) => {
    release = () => resolve({ revision_id: 'r3', is_published: true, has_unpublished_changes: false })
  }))
  editor.draft.value.title = 'Second'
  const publishing = editor.publish()
  const duplicate = editor.publish()
  await vi.waitFor(() => expect(publishForm).toHaveBeenCalledOnce())
  expect(patchForm).toHaveBeenCalledWith('form', { title: 'Second' }, expect.objectContaining({ ifMatch: 'r1' }))
  expect(publishForm).toHaveBeenCalledWith('form', expect.objectContaining({ ifMatch: 'r2' }))
  editor.draft.value.title = 'Third'
  release()
  await Promise.all([publishing, duplicate])
  expect(patchForm).toHaveBeenLastCalledWith('form', { title: 'Third' }, expect.objectContaining({ ifMatch: 'r3' }))
  expect(editor.dirty.value).toBe(false)
  expect(editor.hasUnpublishedChanges.value).toBe(true)
  expect(editor.isPublished.value).toBe(true)
})

it('aborts publication when the draft conflicts', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formUuid: 'form', revisionId: 'r1', initial: { title: 'First' } })
  patchForm.mockReset().mockRejectedValueOnce({ status: 409, message: 'stale' })
  publishForm.mockClear()
  editor.draft.value.title = 'Local'
  await expect(editor.publish()).rejects.toMatchObject({ status: 409 })
  expect(editor.saveStatus.value).toBe('conflict')
  expect(editor.draft.value.title).toBe('Local')
  expect(publishForm).not.toHaveBeenCalled()
})

it('replays a lost explicit creation with exactly the original key and publication flag', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  createForm.mockClear().mockRejectedValueOnce({ status: 0, message: 'lost' })
  const editor = useFormForgeBuilder({ initial: { title: 'New' }, autosave: false })
  await expect(editor.save({ idempotencyKey: 'fixed', autoPublish: true })).rejects.toMatchObject({ status: 0 })
  await editor.retry()
  expect(createForm.mock.calls[1]).toEqual(createForm.mock.calls[0])
})

it('rejects an unconfirmed response without losing the working token or publishing', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formUuid: 'one', revisionId: 'r1', initial: { title: 'Old' } })
  patchForm.mockReset().mockResolvedValueOnce({})
  publishForm.mockReset()
  editor.draft.value.title = 'New'
  await expect(editor.publish()).rejects.toBeDefined()
  expect(editor.revisionId.value).toBe('r1')
  expect(editor.dirty.value).toBe(true)
  expect(publishForm).not.toHaveBeenCalled()
})

it('does not acknowledge withdrawal while a publication is in flight', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formUuid: 'one', revisionId: 'r1', initial: { title: 'Form' } })
  publishForm.mockResolvedValueOnce({ revision_id: 'r2', is_published: true })
  const publishing = editor.publish()
  await expect(editor.unpublish()).rejects.toThrow()
  await publishing
  expect(editor.isPublished.value).toBe(true)
})

it('replays a lost publication confirmation with its original key', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formUuid: 'one', revisionId: 'r1', initial: { title: 'Form' } })
  publishForm.mockReset().mockRejectedValueOnce({ status: 0, message: 'Network' })
    .mockResolvedValueOnce({ revision_id: 'r2', is_published: true })
  await expect(editor.publish()).rejects.toMatchObject({ status: 0 })
  await editor.retry()
  expect(publishForm).toHaveBeenCalledTimes(2)
  expect(publishForm.mock.calls[1]).toEqual(publishForm.mock.calls[0])
  expect(editor.isPublished.value).toBe(true)
  expect(editor.revisionId.value).toBe('r2')
})

it('persists each real edit of an initialized draft without unrelated properties', async () => {
  const { useFormForgeBuilder } = await import('../src/runtime/composables/useFormForgeBuilder')
  const editor = useFormForgeBuilder({ formKey: 'one', revisionId: 'r0', initial: { title: 'First' }, autosave: false })
  patchForm.mockReset().mockImplementation(async () => ({ key: 'one', revision_id: 'r' + patchForm.mock.calls.length, has_unpublished_changes: true }))
  const page = editor.draft.value.pages[0]
  const commit = async (keys: string[]) => {
    const index = patchForm.mock.calls.length
    expect(editor.dirty.value).toBe(true)
    await editor.flush()
    expect(patchForm).toHaveBeenCalledTimes(index + 1)
    const [key, patch, options] = patchForm.mock.calls[index]
    expect(key).toBe('one')
    expect(Object.keys(patch).sort()).toEqual(keys)
    expect(options.ifMatch).toBe('r' + index)
    expect(editor.dirty.value).toBe(false)
    expect(editor.hasUnpublishedChanges.value).toBe(true)
  }
  editor.addField(page.page_key, 'radio')
  await commit(['fields', 'pages'])
  const choice = page.fields[1]
  choice.options![0] = { label: 'One', value: 1 }
  await commit(['fields', 'pages'])
  choice.options!.reverse()
  await commit(['fields', 'pages'])
  editor.moveField(page.page_key, choice.field_key, -1)
  await commit(['fields', 'pages'])
  editor.removeField(page.page_key, choice.field_key)
  await commit(['fields', 'pages'])
  editor.addPage('file')
  await commit(['fields', 'pages'])
  editor.movePage(page.page_key, 1)
  await commit(['fields', 'pages'])
  editor.addCondition()
  await commit(['conditions'])
  editor.draft.value.conditions[0].when[0].value = false
  await commit(['conditions'])
  editor.draft.value.drafts.enabled = false
  await commit(['drafts'])
  editor.draft.value.response_limit = 10
  await commit(['response_limit'])
  editor.draft.value.response_limit = null
  await commit(['response_limit'])
  expect(new Set(patchForm.mock.calls.map(call => call[2].idempotencyKey)).size).toBe(patchForm.mock.calls.length)
})
