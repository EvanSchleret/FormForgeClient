import { captureEditorConnection } from '../api/client'
import { formForgeSnapshot } from '../utils/object'
import { assertFormForgeConfirmation } from '../utils/management-confirmation'
import { useFormForgeAutosave } from './useFormForgeAutosave'
import { computed, ref, toRaw } from '#imports'
import { useFormForgeClient } from './useFormForgeClient'
import type {
  FormForgeClient,
  FormForgeClientConfig,
  FormForgeFormSchema,
  FormForgeManagementForm,
  FormForgeManagementPatchInput,
  FormForgeScope,
  FormForgeSettingsModel
} from '../types'

export interface UseFormForgeSettingsOptions {
  autosave?: boolean
  autosaveDelay?: number
  guardUnsavedChanges?: boolean
  manualFields?: (keyof FormForgeManagementPatchInput)[]
  formUuid?: string
  formKey?: string
  endpoint?: string
  scope?: FormForgeScope
  locale?: string
  client?: FormForgeClient
  clientConfig?: FormForgeClientConfig
}

function cloneValue<T>(value: T): T {
  const rawValue = toRaw(value)

  if (typeof structuredClone === 'function') {
    return structuredClone(rawValue)
  }

  return JSON.parse(JSON.stringify(rawValue)) as T
}

function settingsFromSchema(schema: FormForgeFormSchema): FormForgeSettingsModel {
  return {
    title: schema.title,
    category: schema.category ?? null,
    publish_at: schema.publish_at ?? null,
    pause_at: schema.pause_at ?? null,
    response_limit: schema.response_limit ?? null,
    submission_code_required: schema.submission_code_required === true,
    submission_code: '',
    has_submission_code: schema.submission_code_required === true,
    access_code_required: false,
    access_code: '',
    has_access_code: false,
    public_url: schema.public_url ?? null,
    drafts: cloneValue(schema.drafts ?? { enabled: true }),
    api: cloneValue(schema.api ?? {})
  }
}

export function buildFormForgeSettingsPatch(
  current: FormForgeSettingsModel,
  original: FormForgeSettingsModel
): FormForgeManagementPatchInput {
  const patch: FormForgeManagementPatchInput = {}

  if (current.title !== original.title) {
    patch.title = current.title
  }

  if (current.category !== original.category) {
    patch.category = current.category
  }

  if (current.publish_at !== original.publish_at) {
    patch.publish_at = current.publish_at
  }

  if (current.pause_at !== original.pause_at) {
    patch.pause_at = current.pause_at
  }

  if (current.response_limit !== original.response_limit) {
    patch.response_limit = current.response_limit
  }

  if (current.submission_code_required !== original.submission_code_required) {
    patch.submission_code_required = current.submission_code_required
  }

  const submissionCode = current.submission_code.trim()
  if (submissionCode !== '') {
    patch.submission_code = submissionCode
  }

  if ((current.access_code_required === true) !== (original.access_code_required === true)) {
    patch.access_code_required = current.access_code_required === true
  }

  const accessCode = typeof current.access_code === 'string' ? current.access_code.trim() : ''
  if (accessCode !== '') {
    patch.access_code = accessCode
  }

  if (formForgeSnapshot(current.drafts) !== formForgeSnapshot(original.drafts)) {
    patch.drafts = cloneValue(current.drafts)
  }

  if (formForgeSnapshot(current.api) !== formForgeSnapshot(original.api)) {
    patch.api = cloneValue(current.api)
  }

  return patch
}

function createEmptySettings(): FormForgeSettingsModel {
  return {
    title: '',
    category: null,
    publish_at: null,
    pause_at: null,
    response_limit: null,
    submission_code_required: false,
    submission_code: '',
    has_submission_code: false,
    access_code_required: false,
    access_code: '',
    has_access_code: false,
    public_url: null,
    drafts: { enabled: true },
    api: {}
  }
}

export function useFormForgeSettings(options: UseFormForgeSettingsOptions = {}) {
  const client = options.client ?? useFormForgeClient(options.clientConfig)
  const settings = ref<FormForgeSettingsModel>(createEmptySettings())
  const original = ref<FormForgeSettingsModel | null>(null)
  const formKey = ref<string | null>(options.formKey ?? options.formUuid ?? null)
  const loading = ref<boolean>(false)
  const revisionId = ref<string>()
  const connection = computed(() => captureEditorConnection(client, options.endpoint, options.scope))
  const connectionKey = computed(() => formForgeSnapshot([connection.value.baseURL, connection.value.request]))
  let active = connection.value
  let generation = 0
  let updated: FormForgeManagementForm | null = null
  const changedFields = computed(() => {
    const baseline = original.value
    if (baseline === null) {
      return {} satisfies FormForgeManagementPatchInput
    }

    return buildFormForgeSettingsPatch(
      settings.value as unknown as FormForgeSettingsModel,
      toRaw(baseline) as unknown as FormForgeSettingsModel
    )
  })
  const hasChanges = computed<boolean>(() => Object.keys(changedFields.value).length > 0)

  const manual = computed(() => options.manualFields ?? ['access_code', 'access_code_required', 'submission_code', 'submission_code_required', 'api'])
  const requiresConfirmation = computed(() => manual.value.some(field => field in changedFields.value))
  const engine = useFormForgeAutosave<FormForgeSettingsModel>({
    read: () => settings.value as unknown as FormForgeSettingsModel,
    enabled: () => Boolean(options.autosave && original.value && !loading.value),
    delay: () => options.autosaveDelay ?? 1200,
    guard: () => options.guardUnsavedChanges === true,
    allowAutomatic: () => !requiresConfirmation.value,
    async persist(sent, previous, key, current) {
      if (!original.value || !formKey.value) throw new Error('Form settings must be loaded before saving')
      const patch = buildFormForgeSettingsPatch(sent, previous)
      if (!Object.keys(patch).length) return
      const result = await active.client.patchForm(formKey.value, patch, {
        ...active.request, ifMatch: revisionId.value, idempotencyKey: key
      })
      if (!current()) return
      assertFormForgeConfirmation(result, revisionId.value, formKey.value)
      updated = result
      revisionId.value = result.revision_id
      const confirmed = {
        public_url: result.public_url ?? sent.public_url,
        has_submission_code: result.has_submission_code ?? sent.submission_code_required,
        has_access_code: result.has_access_code ?? sent.access_code_required,
        submission_code: '',
        access_code: ''
      }
      for (const [field, value] of Object.entries(confirmed)) {
        if (Reflect.get(settings.value, field) === Reflect.get(sent, field)) Reflect.set(settings.value, field, value)
      }
      Object.assign(sent, confirmed)
      original.value = cloneValue(sent)
    }
  })
  const { error } = engine

  function setSettings(value: FormForgeSettingsModel): void {
    settings.value = cloneValue(value)
  }

  async function load(identifier: string | undefined = formKey.value ?? undefined): Promise<void> {
    if (identifier === undefined || identifier.trim() === '') {
      error.value = 'A form UUID or key is required'
      return
    }

    const id = ++generation
    if (original.value && !await engine.canLeave()) {
      if (id !== generation) return
      loading.value = false
      throw engine.failure.value ?? new Error('Save settings first')
    }
    if (id !== generation) return
    const before = formForgeSnapshot(settings.value)
    const requestId = identifier.trim()
    const context = connection.value
    loading.value = true
    error.value = null

    try {
      const forms = await context.client.listForms(false, {
        ...context.request,
        filters: { key: requestId }
      })
      const managementForm = forms.find(form => form.key === requestId || form.form_uuid === requestId || form.uuid === requestId)
      if (!managementForm?.schema) throw new Error('Working definition unavailable')
      const schema = managementForm.schema
      const nextSettings = settingsFromSchema(schema)

      if (typeof managementForm?.has_submission_code === 'boolean') {
        nextSettings.has_submission_code = managementForm.has_submission_code
      }
      if (typeof managementForm?.has_access_code === 'boolean') {
        nextSettings.has_access_code = managementForm.has_access_code
        nextSettings.access_code_required = managementForm.has_access_code
      }

      if (id !== generation) return
      if (before !== formForgeSnapshot(settings.value) || engine.saving.value) throw new Error('Settings changed during loading')
      active = context
      formKey.value = managementForm?.key ?? requestId
      revisionId.value = managementForm?.revision_id
      nextSettings.public_url = managementForm.public_url ?? nextSettings.public_url
      setSettings(nextSettings)
      engine.reset()
      original.value = cloneValue(nextSettings)
    } catch (caughtError) {
      if (id !== generation) return
      error.value = caughtError instanceof Error ? caughtError.message : 'Failed to load form settings'
      throw caughtError
    } finally {
      if (id === generation) loading.value = false
    }
  }

  async function save(): Promise<FormForgeManagementForm | null> {
    if (formKey.value === null || formKey.value.trim() === '') {
      throw new Error('A form UUID or key is required')
    }

    if (original.value === null) {
      throw new Error('Form settings must be loaded before saving')
    }

    updated = null
    await engine.flush()
    return updated
  }

  return {
    ...engine,
    connectionKey,
    revisionId,
    requiresConfirmation,
    settings,
    original,
    formKey,
    loading,
    changedFields,
    hasChanges,
    setSettings,
    load,
    save
  }
}
