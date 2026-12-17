import { captureEditorConnection } from '../api/client'
import { buildPagesFromFlatFields } from '../utils/schema'
import { formForgeSnapshot } from '../utils/object'
import { assertFormForgeConfirmation } from '../utils/management-confirmation'
import { computed, ref, toRaw } from '#imports'
import { useFormForgeAutosave, type FormForgePersistenceExpose } from './useFormForgeAutosave'
import { useFormForgeClient } from './useFormForgeClient'
import {
  createFormForgeBuilderCondition,
  createFormForgeBuilderField,
  createFormForgeBuilderKey,
  createFormForgeBuilderPage,
  isFormForgeBuilderUuid,
  sanitizeFormForgeBuilderDraft
} from '../utils/builder-schema'
import type {
  FormForgeClient,
  FormForgeClientConfig,
  FormForgeCondition,
  FormForgeConditionAction,
  FormForgeConditionMatch,
  FormForgeConditionOperator,
  FormForgeConditionTargetType,
  FormForgeDraftSettings,
  FormForgeFieldSchema,
  FormForgeFieldType,
  FormForgeFormSchema,
  FormForgeJsonObject,
  FormForgeManagementCreateInput,
  FormForgeManagementForm,
  FormForgeManagementPatchInput,
  FormForgeScope,
  FormForgePageSchema
} from '../types'

export interface FormForgeBuilderDraft {
  uuid: string | null
  key: string | null
  schema_version: number
  title: string
  publish_at?: string | null
  pause_at?: string | null
  response_limit?: number | null
  submission_code_required?: boolean
  submission_code?: string | null
  access_code_required?: boolean
  access_code?: string | null
  has_access_code?: boolean
  public_url?: string | null
  category: string | null
  pages: FormForgePageSchema[]
  conditions: FormForgeCondition[]
  drafts: FormForgeDraftSettings
  api: FormForgeJsonObject
}

export interface UseFormForgeBuilderOptions {
  formUuid?: string
  formKey?: string
  endpoint?: string
  scope?: FormForgeScope
  initial?: Partial<FormForgeBuilderDraft>
  revisionId?: string
  guardUnsavedChanges?: boolean
  manualFields?: (keyof FormForgeManagementPatchInput)[]
  autosave?: boolean
  autosaveDelay?: number
  autoPublishOnSave?: boolean
  locale?: string
  client?: FormForgeClient
  clientConfig?: FormForgeClientConfig
}

export interface FormForgeBuilderSaveOptions {
  idempotencyKey?: string
  autoPublish?: boolean
}

export interface FormForgeEditorExpose extends FormForgePersistenceExpose {
  publish(): Promise<void>
  unpublish(): Promise<void>
  discardChanges(): Promise<void>
  restoreVersion(version: string): Promise<void>
  readonly publishing: boolean
  readonly hasUnpublishedChanges: boolean
  readonly isPublished: boolean
}

export interface FormForgeBuilderExpose extends FormForgeEditorExpose {
  togglePublishState: () => Promise<void>
}

export const FORM_FORGE_BUILDER_FIELD_TYPES: FormForgeFieldType[] = [
  'text',
  'number',
  'radio',
  'consent',
  'checkbox_group',
  'address',
  'temporal',
  'file'
]

export const FORM_FORGE_BUILDER_CONDITION_TARGET_TYPES: FormForgeConditionTargetType[] = ['page', 'field']
export const FORM_FORGE_BUILDER_CONDITION_ACTIONS: FormForgeConditionAction[] = ['show', 'hide', 'skip', 'require', 'disable']
export const FORM_FORGE_BUILDER_CONDITION_MATCHES: FormForgeConditionMatch[] = ['all', 'any']
export const FORM_FORGE_BUILDER_CONDITION_OPERATORS: FormForgeConditionOperator[] = [
  'eq',
  'neq',
  'in',
  'not_in',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'not_contains',
  'is_empty',
  'not_empty'
]

function cloneJsonObject(value: FormForgeJsonObject): FormForgeJsonObject {
  const rawValue = toRaw(value)

  if (typeof structuredClone === 'function') {
    return structuredClone(rawValue)
  }

  return JSON.parse(JSON.stringify(rawValue)) as FormForgeJsonObject
}

function cloneJsonValue<T>(value: T): T {
  const rawValue = toRaw(value)

  if (typeof structuredClone === 'function') {
    return structuredClone(rawValue)
  }

  return JSON.parse(JSON.stringify(rawValue)) as T
}

function cloneField(field: FormForgeFieldSchema): FormForgeFieldSchema {
  return {
    ...field,
    field_key: createFormForgeBuilderKey('fk'),
    name: createFormForgeBuilderKey('field'),
    default: cloneJsonValue(field.default),
    meta: cloneJsonObject(field.meta),
    options: Array.isArray(field.options) ? cloneJsonValue(field.options) : field.options,
    address_fields: Array.isArray(field.address_fields) ? cloneJsonValue(field.address_fields) : field.address_fields
  }
}

function extractFormUuid(payload: Pick<FormForgeManagementForm, 'uuid' | 'form_uuid' | 'id'>): string | null {
  if (typeof payload.uuid === 'string' && payload.uuid !== '') {
    return payload.uuid
  }

  if (typeof payload.form_uuid === 'string' && payload.form_uuid !== '') {
    return payload.form_uuid
  }

  if (typeof payload.id === 'string' && payload.id !== '') {
    return payload.id
  }

  return null
}

function extractFormKey(payload: Pick<FormForgeManagementForm, 'key' | 'form_key'>): string | null {
  if (typeof payload.key === 'string' && payload.key !== '') {
    return payload.key
  }

  if (typeof payload.form_key === 'string' && payload.form_key !== '') {
    return payload.form_key
  }

  return null
}

function resolveMutationIdentifier(draft: FormForgeBuilderDraft): string | null {
  if (typeof draft.uuid === 'string' && draft.uuid !== '') {
    return draft.uuid
  }

  return null
}

export function isFormForgeBuilderSettingsHidden(hideSettings: boolean, disableSettingsTab: boolean): boolean {
  return hideSettings || disableSettingsTab
}

export function useFormForgeBuilder(options: UseFormForgeBuilderOptions = {}) {
  const client = options.client ?? useFormForgeClient(options.clientConfig)
  const locale = options.locale ?? options.clientConfig?.locale

  const autosaveEnabled = ref<boolean>(options.autosave ?? true)
  const autosaveDelay = ref<number>(options.autosaveDelay ?? 5000)
  const autoPublishOnSave = ref<boolean>(options.autoPublishOnSave ?? false)
  const loading = ref<boolean>(false)
  const publishing = ref(false)
  const initialStatus = options.initial as FormForgeManagementForm | undefined
  const isPublished = ref(initialStatus?.is_published ?? false)
  const unpublished = ref(initialStatus?.has_unpublished_changes ?? false)
  const revisionId = ref(options.revisionId)
  let context = 0

  const connection = computed(() => captureEditorConnection(client, options.endpoint, options.scope))
  let active = connection.value
  const connectionKey = computed(() => formForgeSnapshot([connection.value.baseURL, connection.value.request]))

  function prepare(input: Partial<FormForgeBuilderDraft> = {}, existing = false): FormForgeBuilderDraft {
    const value = JSON.parse(JSON.stringify(input)) as Partial<FormForgeBuilderDraft>
    const model: FormForgeBuilderDraft = {
      uuid: value.uuid ?? null,
      key: value.key ?? null,
      schema_version: value.schema_version ?? 2,
      title: value.title ?? '',
      publish_at: value.publish_at ?? null,
      pause_at: value.pause_at ?? null,
      response_limit: value.response_limit ?? null,
      submission_code_required: value.submission_code_required ?? false,
      submission_code: value.submission_code ?? null,
      access_code_required: value.access_code_required,
      access_code: value.access_code ?? null,
      has_access_code: value.has_access_code,
      public_url: value.public_url ?? null,
      category: value.category ?? null,
      pages: value.pages ?? [createFormForgeBuilderPage('text', locale)],
      conditions: value.conditions ?? [],
      drafts: value.drafts ?? { enabled: true },
      api: value.api ?? {}
    }
    sanitizeFormForgeBuilderDraft(model, locale, existing)
    return model
  }

  function externalDraft() {
    const key = options.formKey ?? options.initial?.key ?? null
    const uuid = options.formUuid ?? options.initial?.uuid ?? null
    return prepare({
      ...options.initial,
      uuid: uuid ?? (key && isFormForgeBuilderUuid(key) ? key : null),
      key: key && !isFormForgeBuilderUuid(key) ? key : options.initial?.key
    }, Boolean(options.revisionId))
  }

  function fromSchema(schema: FormForgeFormSchema, form: FormForgeManagementForm) {
    const pages = schema.pages?.length ? schema.pages : buildPagesFromFlatFields(schema.fields ?? [])
    return prepare({
      ...schema, pages, schema_version: schema.schema_version ?? 1,
      uuid: extractFormUuid(form), access_code_required: form.has_access_code,
      has_access_code: form.has_access_code, access_code: null, submission_code: null
    }, true)
  }

  const draft = ref(externalDraft() as unknown) as { value: FormForgeBuilderDraft }

  const publishable = computed<boolean>(() => {
    const pages = draft.value.pages as FormForgePageSchema[]

    if (draft.value.title.trim() === '') {
      return false
    }

    if (pages.length === 0) {
      return false
    }

    return pages.some((page) => page.fields.length > 0)
  })

  function normalizeFieldLocations(): void {
    const pages = draft.value.pages as FormForgePageSchema[]

    for (const page of pages) {
      for (const field of page.fields) {
        field.page_key = page.page_key
      }
    }
  }

  function toManagementInput(): FormForgeManagementCreateInput {
    const pages = draft.value.pages as FormForgePageSchema[]
    const fields: unknown[] = []

    for (const page of pages) {
      for (const field of page.fields) {
        fields.push(field)
      }
    }

    const input: FormForgeManagementCreateInput = {
      title: draft.value.title,
      schema_version: draft.value.schema_version,
      publish_at: draft.value.publish_at ?? null,
      pause_at: draft.value.pause_at ?? null,
      response_limit: draft.value.response_limit ?? null,
      submission_code_required: draft.value.submission_code_required ?? false,
      category: draft.value.category,
      pages,
      fields: fields as FormForgeFieldSchema[],
      conditions: draft.value.conditions as FormForgeCondition[],
      drafts: draft.value.drafts as FormForgeDraftSettings,
      api: draft.value.api
    }

    if (draft.value.submission_code_required === true && typeof draft.value.submission_code === 'string' && draft.value.submission_code.trim() !== '') {
      input.submission_code = draft.value.submission_code
    }

    if (typeof draft.value.access_code_required === 'boolean') {
      input.access_code_required = draft.value.access_code_required
    }

    if (typeof draft.value.access_code === 'string' && draft.value.access_code.trim() !== '') {
      input.access_code = draft.value.access_code.trim()
    }

    return input
  }

  let identity = { key: draft.value.key, uuid: draft.value.uuid }

  function mutationIdentifier() {
    if (identity.key !== draft.value.key || identity.uuid !== draft.value.uuid) {
      throw new Error('Form identity changed without loading a new definition')
    }
    return identity.key ?? resolveMutationIdentifier(draft.value)
  }

  function metadata(form: FormForgeManagementForm) {
    revisionId.value = form.revision_id
    isPublished.value = form.is_published ?? isPublished.value
    unpublished.value = form.has_unpublished_changes ?? !isPublished.value
    draft.value.uuid = extractFormUuid(form) ?? draft.value.uuid
    draft.value.key = extractFormKey(form) ?? draft.value.key
    identity = { key: draft.value.key, uuid: draft.value.uuid }
    draft.value.public_url = form.public_url ?? draft.value.public_url
    draft.value.has_access_code = form.has_access_code ?? draft.value.access_code_required === true
  }

  const restoring = ref(false)
  let manual: FormForgeBuilderSaveOptions | undefined
  let attempt: { key: string, idempotencyKey: string, autoPublish: boolean } | undefined
  let hydrated = Boolean(options.revisionId)
  const engine = useFormForgeAutosave({
    read: () => toManagementInput(),
    enabled: () => autosaveEnabled.value && !restoring.value,
    guard: () => options.guardUnsavedChanges === true,
    delay: () => autosaveDelay.value,
    allowAutomatic: (): boolean => !requiresConfirmation.value,
    async persist(input, previous, key, current) {
      if (restoring.value) throw new Error('Restore in progress')
      if (!input.title.trim()) throw new Error('Title is required to save')
      const identifier = mutationIdentifier()
      if (attempt?.key !== key) {
        attempt = {
          key,
          idempotencyKey: manual?.idempotencyKey ?? key,
          autoPublish: Boolean(manual && (manual.autoPublish || autoPublishOnSave.value))
        }
      }
      const { autoPublish, idempotencyKey } = attempt
      const request = { ...active.request, ifMatch: revisionId.value, idempotencyKey }
      const patch: FormForgeManagementPatchInput = hydrated
        ? Object.fromEntries(Object.entries(input).filter(([field, value]) => formForgeSnapshot(value) !== formForgeSnapshot(previous[field as keyof typeof previous])))
        : { ...input }
      manual = undefined
      const result = identifier
        ? await active.client.patchForm(identifier, autoPublish ? { ...patch, auto_publish: true } : patch, request)
        : await active.client.createForm(autoPublish ? { ...input, auto_publish: true } : input, request)
      if (!current()) return
      assertFormForgeConfirmation(result, request.ifMatch, identifier)
      attempt = undefined
      metadata(result)
      hydrated = true
      for (const field of ['access_code', 'submission_code'] as const) {
        if (draft.value[field]?.trim() === input[field]?.trim()) draft.value[field] = null
        delete input[field]
      }
    }
  })
  const manualFields = computed(() => options.manualFields ?? ['access_code', 'access_code_required', 'submission_code', 'submission_code_required', 'api'])
  const savedInput = computed(() => JSON.parse(engine.baseline.value) as FormForgeManagementCreateInput)
  const requiresConfirmation = computed(() => {
    const previous = savedInput.value
    const input = toManagementInput()
    return manualFields.value.some(field => formForgeSnapshot(input[field as keyof typeof input]) !== formForgeSnapshot(previous[field as keyof typeof previous]))
  })
  const hasUnpublishedChanges = computed(() => unpublished.value || engine.dirty.value)

  function hydrate(form: FormForgeManagementForm, source = active) {
    if (form.schema) {
      draft.value = fromSchema(form.schema, form)
      isPublished.value = form.is_published ?? form.schema.is_published ?? false
    }
    active = source
    context++
    attempt = manual = undefined
    publicationAttempt = undefined
    metadata(form)
    hydrated = true
    engine.reset()
  }

  function resetExternal() {
    draft.value = externalDraft()
    const model = options.initial as FormForgeManagementForm | undefined
    hydrate({
      revision_id: options.revisionId, is_published: model?.is_published,
      has_unpublished_changes: model?.has_unpublished_changes
    }, connection.value)
    hydrated = Boolean(options.revisionId)
  }

  async function save(value: FormForgeBuilderSaveOptions | string = {}) {
    const request = typeof value === 'string' ? { idempotencyKey: value } : value
    if (hydrated && (request.autoPublish || autoPublishOnSave.value)) return toggle(true, request.idempotencyKey)
    if (!engine.saving.value && !publishing.value) manual = request
    try {
      await engine.run(undefined, !hydrated)
    } finally {
      manual = undefined
    }
  }

  let operation: Promise<void> | undefined
  let target: boolean | undefined
  let publicationAttempt: { target: boolean, revision?: string, key: string } | undefined
  function toggle(publish: boolean, idempotencyKey?: string) {
    if (restoring.value) return Promise.reject(new Error('Restore in progress'))
    if (operation) return target === publish ? operation : Promise.reject(new Error('Opposite publication action in progress'))
    target = publish
    publishing.value = true
    const id = context
    operation = engine.run(async () => {
      const identifier = mutationIdentifier()
      if (!identifier || (publish && !publishable.value)) throw new Error('Form is not publishable')
      if (publicationAttempt?.target !== publish || publicationAttempt.revision !== revisionId.value || idempotencyKey) {
        publicationAttempt = { target: publish, revision: revisionId.value, key: idempotencyKey ?? globalThis.crypto.randomUUID() }
      }
      const request = { ...active.request, ifMatch: revisionId.value, idempotencyKey: publicationAttempt.key }
      const result = publish ? await active.client.publishForm(identifier, request) : await active.client.unpublishForm(identifier, request)
      if (context !== id) throw new Error('Editor context changed')
      assertFormForgeConfirmation(result, request.ifMatch, identifier)
      if (result.is_published !== publish) throw new Error('Publication state was not confirmed')
      publicationAttempt = undefined
      metadata(result)
    }, !hydrated && !draft.value.uuid && !draft.value.key).finally(() => {
      publishing.value = false
      operation = undefined
    })
    return operation
  }

  async function restoreVersion(version?: string) {
    const identifier = mutationIdentifier()
    if (version !== undefined && !version.trim()) throw new Error('Missing restore version')
    if (!identifier || publishing.value || engine.saving.value) throw new Error('Editor unavailable')
    const id = context
    const before = formForgeSnapshot(toManagementInput())
    publishing.value = true
    restoring.value = true
    engine.clearAutosave()
    try {
      const result = await active.client.patchForm(identifier, version ? { restore_version: version } : { discard_changes: true },
        { ...active.request, ifMatch: revisionId.value, idempotencyKey: globalThis.crypto.randomUUID() })
      if (id !== context) throw new Error('Editor changed during restore')
      if (before !== formForgeSnapshot(toManagementInput())) {
        throw { status: 409, code: 'conflict', message: 'Editor changed during restore' }
      }
      assertFormForgeConfirmation(result, revisionId.value, identifier)
      const schema = result.schema
      if (!schema) throw new Error('Missing restored schema')
      hydrate(result)
    } catch (reason) {
      if (id === context) engine.report(reason)
      throw reason
    } finally {
      restoring.value = false
      publishing.value = false
    }
  }

  function addPage(type: FormForgeFieldType = 'text'): FormForgePageSchema {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = createFormForgeBuilderPage(type, locale, pages.length)
    pages.push(page)

    return page
  }

  function removePage(pageKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]

    if (pages.length <= 1) {
      return
    }

    const pageIndex = pages.findIndex((page) => page.page_key === pageKey)
    if (pageIndex < 0) {
      return
    }

    pages.splice(pageIndex, 1)
  }

  function movePage(pageKey: string, direction: -1 | 1): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const pageIndex = pages.findIndex((page) => page.page_key === pageKey)

    if (pageIndex < 0) {
      return
    }

    const nextIndex = pageIndex + direction

    if (nextIndex < 0 || nextIndex >= pages.length) {
      return
    }

    const [page] = pages.splice(pageIndex, 1)
    pages.splice(nextIndex, 0, page)
  }

  function duplicatePage(pageKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const pageIndex = pages.findIndex((page) => page.page_key === pageKey)

    if (pageIndex < 0) {
      return
    }

    const page = pages[pageIndex]
    const nextPageKey = createFormForgeBuilderKey('pg')
    const clonedPage: FormForgePageSchema = {
      ...page,
      page_key: nextPageKey,
      meta: cloneJsonObject(page.meta),
      fields: page.fields.map((field) => {
        const clonedField = cloneField(field)
        clonedField.page_key = nextPageKey
        return clonedField
      })
    }

    pages.splice(pageIndex + 1, 0, clonedPage)
  }

  function mergePageWithPrevious(pageKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]

    if (pages.length <= 1) {
      return
    }

    const pageIndex = pages.findIndex((page) => page.page_key === pageKey)
    if (pageIndex <= 0) {
      return
    }

    const previousPage = pages[pageIndex - 1]
    const currentPage = pages[pageIndex]

    previousPage.fields.push(...currentPage.fields.map((field) => ({
      ...field,
      page_key: previousPage.page_key
    })))

    pages.splice(pageIndex, 1)
  }

  function addField(pageKey: string, type: FormForgeFieldType): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = pages.find((item) => item.page_key === pageKey)
    if (page === undefined) {
      return
    }

    page.fields.push(createFormForgeBuilderField(type, pageKey, locale))
  }

  function insertFieldAfter(pageKey: string, fieldKey: string, type: FormForgeFieldType): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = pages.find((item) => item.page_key === pageKey)
    if (page === undefined) {
      return
    }

    const fieldIndex = page.fields.findIndex((item) => item.field_key === fieldKey)
    const nextField = createFormForgeBuilderField(type, pageKey, locale)

    if (fieldIndex < 0) {
      page.fields.push(nextField)
      return
    }

    page.fields.splice(fieldIndex + 1, 0, nextField)
  }

  function duplicateField(pageKey: string, fieldKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = pages.find((item) => item.page_key === pageKey)
    if (page === undefined) {
      return
    }

    const field = page.fields.find((item) => item.field_key === fieldKey)
    if (field === undefined) {
      return
    }

    const clonedField = cloneField(field)
    clonedField.page_key = page.page_key
    page.fields.push(clonedField)
  }

  function moveField(pageKey: string, fieldKey: string, direction: -1 | 1): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = pages.find((item) => item.page_key === pageKey)
    if (page === undefined) {
      return
    }

    const fieldIndex = page.fields.findIndex((item) => item.field_key === fieldKey)
    if (fieldIndex < 0) {
      return
    }

    const nextIndex = fieldIndex + direction
    if (nextIndex < 0 || nextIndex >= page.fields.length) {
      return
    }

    const [field] = page.fields.splice(fieldIndex, 1)
    page.fields.splice(nextIndex, 0, field)
  }

  function moveFieldToPage(pageKey: string, fieldKey: string, targetPageKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const sourcePage = pages.find((item) => item.page_key === pageKey)
    const targetPage = pages.find((item) => item.page_key === targetPageKey)

    if (sourcePage === undefined || targetPage === undefined) {
      return
    }

    const fieldIndex = sourcePage.fields.findIndex((item) => item.field_key === fieldKey)
    if (fieldIndex < 0) {
      return
    }

    const [field] = sourcePage.fields.splice(fieldIndex, 1)
    field.page_key = targetPage.page_key
    targetPage.fields.push(field)
  }

  function removeField(pageKey: string, fieldKey: string): void {
    const pages = draft.value.pages as FormForgePageSchema[]
    const page = pages.find((item) => item.page_key === pageKey)
    if (page === undefined) {
      return
    }

    if (page.fields.length <= 1) {
      return
    }

    const fieldIndex = page.fields.findIndex((field) => field.field_key === fieldKey)
    if (fieldIndex < 0) {
      return
    }

    page.fields.splice(fieldIndex, 1)
  }

  function addCondition(): void {
    const conditions = draft.value.conditions as FormForgeCondition[]
    conditions.push(createFormForgeBuilderCondition())
  }

  function removeCondition(conditionKey: string): void {
    const conditions = draft.value.conditions as FormForgeCondition[]
    const conditionIndex = conditions.findIndex((condition) => condition.condition_key === conditionKey)
    if (conditionIndex < 0) {
      return
    }

    conditions.splice(conditionIndex, 1)
  }

  function addConditionClause(conditionKey: string): void {
    const conditions = draft.value.conditions as FormForgeCondition[]
    const condition = conditions.find((item) => item.condition_key === conditionKey)
    if (condition === undefined) {
      return
    }

    condition.when.push({
      field_key: '',
      operator: 'eq',
      value: null
    })
  }

  function removeConditionClause(conditionKey: string, index: number): void {
    const conditions = draft.value.conditions as FormForgeCondition[]
    const condition = conditions.find((item) => item.condition_key === conditionKey)
    if (condition === undefined) {
      return
    }

    if (condition.when.length <= 1) {
      return
    }

    condition.when.splice(index, 1)
  }

  return {
    ...engine,
    async retry() {
      if (publicationAttempt && engine.failure.value && !engine.dirty.value) {
        await toggle(publicationAttempt.target)
        return
      }
      await engine.retry()
    },
    requiresConfirmation,
    canLeave: () => restoring.value ? Promise.resolve(false) : engine.canLeave(),
    client,
    loading,
    publishing,
    isPublished,
    hasUnpublishedChanges,
    revisionId,
    hydrate,
    resetExternal,
    applyExternal(value: Partial<FormForgeBuilderDraft>) {
      const next = prepare({ ...draft.value, ...value }, hydrated)
      if (formForgeSnapshot(next) !== formForgeSnapshot(draft.value)) draft.value = next
    },
    connection,
    connectionKey,
    restoreVersion: async (version: string) => {
      if (!version?.trim()) throw new Error('Missing restore version')
      await restoreVersion(version)
    },
    discardChanges: () => restoreVersion(),
    publish: (key?: string) => toggle(true, key),
    unpublish: (key?: string) => toggle(false, key),
    draft,
    autosaveEnabled,
    autosaveDelay,
    autoPublishOnSave,
    publishable,
    addPage,
    removePage,
    movePage,
    duplicatePage,
    mergePageWithPrevious,
    addField,
    insertFieldAfter,
    duplicateField,
    moveField,
    moveFieldToPage,
    removeField,
    addCondition,
    removeCondition,
    addConditionClause,
    removeConditionClause,
    normalizeFieldLocations,
    save
  }
}
