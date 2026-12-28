<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from '#imports'
import { useFormForgeNavigation } from '../../composables/useFormForgeNavigation'
import FormForgeSaveStatus from './FormForgeSaveStatus.vue'
import type { FormForgeSaveStatus as SaveStatus, FormForgeSaveError } from '../../composables/useFormForgeAutosave'
import { useToast } from '@nuxt/ui/composables/useToast'
import Draggable from 'vuedraggable'
import {
  FORM_FORGE_BUILDER_FIELD_TYPES,
  isFormForgeBuilderSettingsHidden,
  useFormForgeBuilder
} from '../../composables/useFormForgeBuilder'
import { useFormForgeI18n } from '../../composables/useFormForgeI18n'
import { normalizeFormForgeFieldTypeChange } from '../../utils/field-type'
import type {
  FormForgeBuilderDraft,
  FormForgeBuilderExpose,
  UseFormForgeBuilderOptions
} from '../../composables/useFormForgeBuilder'
import type { FormForgeClient, FormForgeClientConfig, FormForgeFieldSchema, FormForgeFieldType, FormForgePageSchema, FormForgeScope, FormForgeSettingsModel } from '../../types'
import { formForgeSnapshot } from '../../utils/object'
import FormForgeBuilderBlockCard from './builder/FormForgeBuilderBlockCard.vue'
import FormForgeSettings from './FormForgeSettings.vue'

interface Props {
  formUuid?: string
  formKey?: string
  endpoint?: string
  scope?: FormForgeScope
  client?: FormForgeClient
  clientConfig?: FormForgeClientConfig
  loadFormKey?: string
  loadFormVersion?: string
  formRouteKey?: string
  categoryRouteKey?: string
  locale?: string
  modelValue?: Partial<FormForgeBuilderDraft>
  revisionId?: string
  manualFields?: UseFormForgeBuilderOptions['manualFields']
  autosaveOnBlur?: boolean
  guardUnsavedChanges?: boolean
  showSaveStatus?: boolean
  showSaveButton?: boolean
  showPublishButton?: boolean
  showSuccessNotifications?: boolean
  autosave?: boolean
  autosaveDelay?: number
  readonly?: boolean
  disableTitleInput?: boolean
  disableCategoryControl?: boolean
  disablePublishAction?: boolean
  disableSettingsTab?: boolean
  hideSettings?: boolean
  autoPublishOnSave?: boolean
  defaultPublished?: boolean
  standalone?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  formUuid: undefined,
  formKey: undefined,
  endpoint: undefined,
  scope: undefined,
  client: undefined,
  clientConfig: undefined,
  loadFormKey: undefined,
  loadFormVersion: undefined,
  formRouteKey: undefined,
  categoryRouteKey: undefined,
  locale: undefined,
  modelValue: undefined,
  revisionId: undefined,
  manualFields: undefined,
  autosaveOnBlur: false,
  guardUnsavedChanges: true,
  showSaveStatus: true,
  showSaveButton: true,
  showPublishButton: true,
  showSuccessNotifications: true,
  autosave: true,
  autosaveDelay: 5000,
  readonly: false,
  disableTitleInput: false,
  disableCategoryControl: false,
  disablePublishAction: false,
  disableSettingsTab: false,
  hideSettings: false,
  autoPublishOnSave: false,
  defaultPublished: false,
  standalone: false
})

const emit = defineEmits<{
  (event: 'update:modelValue', value: FormForgeBuilderDraft): void
  (event: 'save-start' | 'discard'): void
  (event: 'save-success', value: string): void
  (event: 'save-status-change', value: SaveStatus): void
  (event: 'dirty-change', value: boolean): void
  (event: 'save-error' | 'conflict', value: FormForgeSaveError): void
  (event: 'save', value: FormForgeBuilderDraft): void
  (event: 'publish', value: FormForgeBuilderDraft): void
  (event: 'unpublish', value: FormForgeBuilderDraft): void
  (event: 'error', value: string): void
  (event: 'selection-change', pageKey: string | null, fieldKey: string | null): void
}>()

const builderOptions: UseFormForgeBuilderOptions = {
  get formUuid() { return props.formUuid },
  get formKey() { return props.formKey },
  get endpoint() { return props.endpoint },
  get scope() { return props.scope },
  client: props.client,
  clientConfig: props.clientConfig,
  locale: props.locale,
  get revisionId() { return props.revisionId },
  get manualFields() { return props.manualFields },
  get guardUnsavedChanges() { return props.guardUnsavedChanges },
  get initial() { return props.modelValue },
  autosave: props.autosave,
  autosaveDelay: props.autosaveDelay,
  autoPublishOnSave: props.autoPublishOnSave
}

const builder = useFormForgeBuilder(builderOptions)
const { t, locale } = useFormForgeI18n({
  locale: () => props.locale
})
const toast = useToast()
const draft = builder.draft
const saving = builder.saving
const publishing = builder.publishing
const publishable = builder.publishable
const lastSavedAt = builder.lastSavedAt
const builderError = builder.error

const loadingRemoteForm = ref<boolean>(false)
const loadFailed = ref(false)
const editorUnavailable = computed(() => loadingRemoteForm.value || loadFailed.value)
const isPublished = builder.isPublished
let loadRequestId = 0
let loadingModel: { source: string, initial: Record<string, unknown> } | undefined
const settingsHidden = computed<boolean>(() => isFormForgeBuilderSettingsHidden(props.hideSettings, props.disableSettingsTab))

const safePages = computed<FormForgePageSchema[]>(() => {
  const pages = draft.value?.pages
  if (!Array.isArray(pages)) {
    return []
  }

  return pages.filter((page): page is FormForgePageSchema => page !== undefined && page !== null)
})

const draftPages = computed<FormForgePageSchema[]>({
  get() {
    return safePages.value
  },
  set(value: FormForgePageSchema[]) {
    if (draft.value === undefined || draft.value === null) {
      return
    }

    draft.value.pages = value
  }
})

const builderLayoutClass = computed<string>(() => {
  return props.standalone
    ? 'ff:formforge:grid ff:formforge:gap-4'
    : 'ff:formforge:grid ff:formforge:gap-4 ff:formforge:lg:grid-cols-[minmax(0,1fr)_4rem]'
})

const selectedTab = ref<string>('builder')

const settingsModel = computed<FormForgeSettingsModel>(() => ({
  title: draft.value.title,
  category: draft.value.category,
  publish_at: draft.value.publish_at ?? null,
  pause_at: draft.value.pause_at ?? null,
  response_limit: draft.value.response_limit ?? null,
  submission_code_required: draft.value.submission_code_required === true,
  submission_code: typeof draft.value.submission_code === 'string' ? draft.value.submission_code : '',
  has_submission_code: draft.value.uuid !== null && draft.value.submission_code_required === true,
  access_code_required: draft.value.access_code_required === true,
  access_code: typeof draft.value.access_code === 'string' ? draft.value.access_code : '',
  has_access_code: draft.value.has_access_code === true,
  public_url: draft.value.public_url ?? null,
  drafts: draft.value.drafts,
  api: draft.value.api
}))

function updateSettingsModel(value: FormForgeSettingsModel): void {
  Object.assign(draft.value, {
    title: value.title,
    category: value.category,
    publish_at: value.publish_at,
    pause_at: value.pause_at,
    response_limit: value.response_limit,
    submission_code_required: value.submission_code_required,
    submission_code: value.submission_code,
    public_url: value.public_url,
    drafts: value.drafts,
    api: value.api
  })

  if (draft.value.access_code_required !== undefined || value.access_code_required === true) {
    draft.value.access_code_required = value.access_code_required === true
  }

  const accessCode = typeof value.access_code === 'string' ? value.access_code : ''
  if (draft.value.access_code !== undefined || accessCode.trim() !== '') {
    draft.value.access_code = accessCode.trim() === '' ? null : accessCode
  }
}

const builderTabs = computed<Array<{ label: string, icon: string, slot: 'builder' | 'settings' }>>(() => {
  const items: Array<{ label: string, icon: string, slot: 'builder' | 'settings' }> = [
    {
      label: t('builder.tabs.builder'),
      icon: 'i-lucide-layout-grid',
      slot: 'builder'
    }
  ]

  if (!settingsHidden.value) {
    items.push({
      label: t('builder.tabs.settings'),
      icon: 'i-lucide-settings-2',
      slot: 'settings'
    })
  }

  return items
})

const selectedPageKey = ref<string | null>(safePages.value[0]?.page_key ?? null)
const selectedFieldKey = ref<string | null>(safePages.value[0]?.fields[0]?.field_key ?? null)

const fieldTypeMeta = computed<Record<FormForgeFieldType, { label: string, icon: string }>>(() => ({
  text: { label: t('builder.fieldType.text'), icon: 'i-lucide-text-cursor-input' },
  textarea: { label: t('builder.fieldType.textarea'), icon: 'i-lucide-align-left' },
  email: { label: t('builder.fieldType.email'), icon: 'i-lucide-mail' },
  number: { label: t('builder.fieldType.number'), icon: 'i-lucide-hash' },
  select: { label: t('builder.fieldType.select'), icon: 'i-lucide-list' },
  select_menu: { label: t('builder.fieldType.select_menu'), icon: 'i-lucide-list-filter' },
  radio: { label: t('builder.fieldType.radio'), icon: 'i-lucide-circle-dot' },
  checkbox: { label: t('builder.fieldType.checkbox'), icon: 'i-lucide-check-square' },
  consent: { label: t('builder.fieldType.consent'), icon: 'i-lucide-badge-check' },
  checkbox_group: { label: t('builder.fieldType.checkbox_group'), icon: 'i-lucide-list-checks' },
  address: { label: t('builder.fieldType.address'), icon: 'i-lucide-house' },
  switch: { label: t('builder.fieldType.switch'), icon: 'i-lucide-toggle-left' },
  temporal: { label: t('builder.fieldType.temporal'), icon: 'i-lucide-calendar-clock' },
  date: { label: t('builder.fieldType.date'), icon: 'i-lucide-calendar' },
  time: { label: t('builder.fieldType.time'), icon: 'i-lucide-clock-3' },
  file: { label: t('builder.fieldType.file'), icon: 'i-lucide-paperclip' }
}))

const fieldTypeItems = computed(() => FORM_FORGE_BUILDER_FIELD_TYPES.map((type) => ({
  label: fieldTypeMeta.value[type].label,
  value: type,
  icon: fieldTypeMeta.value[type].icon
})))

function syncSelectionWithDraft(pages: FormForgePageSchema[]): void {
  if (pages.length === 0) {
    selectedPageKey.value = null
    selectedFieldKey.value = null
    return
  }

  const nextPage = selectedPageKey.value === null
    ? pages[0]
    : pages.find((page) => page.page_key === selectedPageKey.value) ?? pages[0]

  selectedPageKey.value = nextPage.page_key

  const fields = Array.isArray(nextPage.fields)
    ? nextPage.fields.filter((field) => field !== undefined && field !== null)
    : []

  if (fields.length === 0) {
    selectedFieldKey.value = null
    return
  }

  if (selectedFieldKey.value === null) {
    return
  }

  const nextField = fields.find((field) => field.field_key === selectedFieldKey.value) ?? fields[0]

  selectedFieldKey.value = nextField.field_key
}

function selectField(page: FormForgePageSchema, fieldKey: string): void {
  selectedPageKey.value = page.page_key
  selectedFieldKey.value = fieldKey
}

function findPage(pageKey: string): FormForgePageSchema | undefined {
  return safePages.value.find((page) => page.page_key === pageKey)
}

function selectFieldByKey(pageKey: string, fieldKey: string): void {
  const page = findPage(pageKey)

  if (page === undefined) {
    return
  }

  if (selectedPageKey.value === pageKey && selectedFieldKey.value === fieldKey) {
    selectedFieldKey.value = null

    return
  }

  selectField(page, fieldKey)
}

function externalIdentifier() {
  return props.formKey ?? props.formUuid ?? props.modelValue?.key ?? props.modelValue?.uuid ?? undefined
}

async function loadFormIntoBuilder(key?: string, version?: string, routeKey?: string): Promise<void> {
  const requestId = ++loadRequestId
  try {
    if ((builder.dirty.value || saving.value || publishing.value) && !await builder.canLeave()) return
    if (requestId !== loadRequestId) return
    loadingRemoteForm.value = true
    if (loadingModel?.source !== sourceKey.value) {
      loadingModel = { source: sourceKey.value, initial: JSON.parse(formForgeSnapshot(props.modelValue ?? {})) }
    }
    const source = builder.connection.value
    const before = formForgeSnapshot(draft.value)
    if (!key && routeKey) {
      const routes = await source.client.listFormRoute(routeKey, {
        ...source.request, locale: props.locale
      })
      if (requestId !== loadRequestId) return
      key = routes[0]?.key
    }
    if (!key) throw new Error(t('builder.error.loadForm'))
    const forms = await source.client.listForms(false, {
      ...source.request, filters: { key }
    })
    const managementForm = forms.find(form => form.key === key || form.form_uuid === key || form.uuid === key)
    if (!managementForm?.schema) throw new Error(t('builder.error.loadForm'))

    if (version && version !== managementForm.version) throw new Error(t('builder.error.loadForm'))

    if (requestId !== loadRequestId) {
      return
    }

    if (builder.dirty.value || saving.value || publishing.value || before !== formForgeSnapshot(draft.value)) {
      throw new Error(t('builder.error.loadForm'))
    }
    const model = props.modelValue
    const initial = loadingModel.initial
    const edits = sourceKey.value === activeSource && model && (!model.key || model.key === managementForm.key) && (!model.uuid || [managementForm.uuid, managementForm.form_uuid].includes(model.uuid))
      ? Object.entries(model).filter(([name, value]) => name !== 'uuid' && name !== 'key' && formForgeSnapshot(value) !== formForgeSnapshot(initial[name]))
      : []
    builder.hydrate(managementForm, source)
    loadingModel = undefined
    if (edits.length) builder.applyExternal(Object.fromEntries(edits))
    activeSource = sourceKey.value
    activeModel = props.modelValue
    activeRevision = props.revisionId
    loadFailed.value = false
  } catch (caughtError) {
    if (requestId !== loadRequestId) return
    loadFailed.value = !builder.dirty.value
    builder.report(caughtError)
    const message = caughtError instanceof Error ? caughtError.message : t('builder.error.loadForm')
    emit('error', message)
  } finally {
    if (requestId === loadRequestId) {
      loadingRemoteForm.value = false
    }
  }
}

function addField(pageKey: string, type: FormForgeFieldType): void {
  builder.addField(pageKey, type)
  builder.normalizeFieldLocations()

  const page = safePages.value.find((candidate) => candidate.page_key === pageKey)
  const nextField = page?.fields.at(-1)

  if (page !== undefined && nextField !== undefined) {
    selectField(page, nextField.field_key)
  }
}

function addPage(type: FormForgeFieldType = 'text'): void {
  const page = builder.addPage(type)
  const firstField = page.fields[0]

  selectedPageKey.value = page.page_key
  selectedFieldKey.value = firstField?.field_key ?? null
}

function onFieldTypeChange(field: FormForgeFieldSchema, nextType: FormForgeFieldType): void {
  if (field.type === nextType) {
    return
  }

  normalizeFormForgeFieldTypeChange(field, nextType, locale.value)
}

function ensureLoaded() {
  if (loadFailed.value) throw new Error(t('builder.error.loadForm'))
  if (loadingRemoteForm.value) throw new Error(t('builder.loadingForm'))
}

async function save(): Promise<void> {
  ensureLoaded()
  try {
    const shouldAutoPublish = props.defaultPublished || props.autoPublishOnSave
    await builder.save({
      autoPublish: shouldAutoPublish
    })

    if (shouldAutoPublish && isPublished.value) emit('publish', draft.value)

    emit('save', draft.value)
    if (props.showSuccessNotifications) toast.add({
      title: t('builder.toast.saveSuccess'),
      color: 'success'
    })
  } catch (caughtError) {
    const message = caughtError instanceof Error ? caughtError.message : t('builder.error.save')
    emit('error', message)
    throw caughtError
  }
}

async function publish(): Promise<void> {
  ensureLoaded()
  if (publishing.value) return builder.publish()
  try {
    await builder.publish()
    emit('publish', draft.value)
    if (props.showSuccessNotifications) toast.add({
      title: t('builder.toast.publishSuccess'),
      color: 'success'
    })
  } catch (caughtError) {
    const message = caughtError instanceof Error ? caughtError.message : t('builder.error.publish')
    emit('error', message)
    throw caughtError
  }
}

async function unpublish(): Promise<void> {
  ensureLoaded()
  if (publishing.value) return builder.unpublish()
  try {
    await builder.unpublish()
    emit('unpublish', draft.value)
    if (props.showSuccessNotifications) toast.add({
      title: t('builder.toast.unpublishSuccess'),
      color: 'success'
    })
  } catch (caughtError) {
    const message = caughtError instanceof Error ? caughtError.message : t('builder.error.unpublish')
    emit('error', message)
    throw caughtError
  }
}

const unpublishing = computed(() => isPublished.value && !builder.hasUnpublishedChanges.value)
const canTogglePublish = computed(() => !props.readonly && !editorUnavailable.value && !publishing.value && (unpublishing.value || publishable.value))

async function togglePublishState(): Promise<void> {
  await (unpublishing.value ? unpublish() : publish())
}

function internal(action: () => Promise<void>) {
  void action().catch(() => {})
}

function removeField(page: FormForgePageSchema, fieldKey: string): void {
  builder.removeField(page.page_key, fieldKey)
  if (selectedFieldKey.value === fieldKey) {
    selectedFieldKey.value = null
  }
}

function removeFieldByKey(pageKey: string, fieldKey: string): void {
  const page = findPage(pageKey)
  if (page === undefined) {
    return
  }

  removeField(page, fieldKey)
}

function duplicateFieldByKey(pageKey: string, fieldKey: string): void {
  const page = findPage(pageKey)
  if (page === undefined) {
    return
  }

  duplicateField(page, fieldKey)
}

function moveFieldByKey(pageKey: string, fieldKey: string, direction: -1 | 1): void {
  builder.moveField(pageKey, fieldKey, direction)
}

function changeFieldTypeByKey(pageKey: string, fieldKey: string, nextType: FormForgeFieldType): void {
  const page = findPage(pageKey)
  if (page === undefined) {
    return
  }

  const field = page.fields.find((item) => item.field_key === fieldKey)
  if (field === undefined) {
    return
  }

  onFieldTypeChange(field, nextType)
}

function addFieldBelowByKey(pageKey: string, fieldKey: string, type: FormForgeFieldType): void {
  builder.insertFieldAfter(pageKey, fieldKey, type)
  builder.normalizeFieldLocations()
}

function moveFieldToBlockByKey(pageKey: string, fieldKey: string, targetPageKey: string): void {
  builder.moveFieldToPage(pageKey, fieldKey, targetPageKey)
  builder.normalizeFieldLocations()
}

function duplicateField(page: FormForgePageSchema, fieldKey: string): void {
  builder.duplicateField(page.page_key, fieldKey)
  builder.normalizeFieldLocations()
}

function syncPublication() {
  const model = props.modelValue as Record<string, unknown> | undefined
  isPublished.value = typeof model?.is_published === 'boolean' ? model.is_published : props.defaultPublished
}
syncPublication()

watch(() => props.defaultPublished, (value) => {
  if (typeof props.modelValue === 'object' && props.modelValue !== null && 'is_published' in props.modelValue) {
    return
  }

  isPublished.value = value
})

watch(() => draft.value, (value) => {
  if (activeSource === sourceKey.value && !loadingRemoteForm.value) emit('update:modelValue', value)
}, {
  deep: true
})

watch(() => [props.autosave, props.readonly, editorUnavailable.value] as const, ([value]) => {
  builder.autosaveEnabled.value = value && !props.readonly && !editorUnavailable.value
  if (!builder.autosaveEnabled.value) {
    builder.clearAutosave()
  }
}, {
  immediate: true
})

watch(() => props.autosaveDelay, (value) => {
  builder.autosaveDelay.value = value
}, {
  immediate: true
})

watch(() => props.autoPublishOnSave, (value) => {
  builder.autoPublishOnSave.value = value
}, {
  immediate: true
})

const sourceKey = computed(() => formForgeSnapshot([
  props.loadFormKey, props.loadFormVersion, props.formRouteKey, builder.connectionKey.value,
  props.formKey, props.formUuid, props.revisionId
]))
let activeSource = sourceKey.value
let activeModel = props.modelValue
let activeRevision = props.revisionId
watch(sourceKey, async (source, previous) => {
  if (props.loadFormKey || props.formRouteKey) {
    await loadFormIntoBuilder(props.loadFormKey, props.loadFormVersion, props.formRouteKey)
    return
  }
  const identifier = externalIdentifier()
  if (previous !== undefined && identifier && (props.modelValue === activeModel || props.revisionId === activeRevision)) {
    await loadFormIntoBuilder(identifier)
    return
  }
  const id = ++loadRequestId
  if (previous !== undefined) {
    if ((builder.dirty.value || saving.value || publishing.value) && !await builder.canLeave()) return
    if (id !== loadRequestId) return
    syncPublication()
    builder.resetExternal()
  }
  activeSource = source
  activeModel = props.modelValue
  activeRevision = props.revisionId
  loadingModel = undefined
  loadFailed.value = false
  loadingRemoteForm.value = false
}, { immediate: true })

watch(() => props.modelValue, async (value) => {
  if (!value || loadingRemoteForm.value || sourceKey.value !== activeSource) return
  activeModel = value
  if (value === draft.value) return
  if ((value.key && value.key !== draft.value.key) || (value.uuid && value.uuid !== draft.value.uuid)) {
    if (props.loadFormKey || props.formRouteKey) return
    await loadFormIntoBuilder(value.key ?? value.uuid ?? undefined)
    return
  }
  builder.applyExternal(value)
}, { deep: true })

onScopeDispose(() => { loadRequestId++ })

watch(() => safePages.value, (pages) => {
  syncSelectionWithDraft(pages)
}, {
  deep: true,
  immediate: true
})

watch(
  () => [selectedPageKey.value, selectedFieldKey.value] as const,
  ([pageKey, fieldKey]) => {
    emit('selection-change', pageKey, fieldKey)
  },
  {
    immediate: true
  }
)

watch(settingsHidden, (value) => {
  if (value) {
    selectedTab.value = 'builder'
  }
}, {
  immediate: true
})

watch(builder.saveStatus, status => emit('save-status-change', status), { immediate: true })
watch(builder.dirty, dirty => emit('dirty-change', dirty))
watch(saving, value => { if (value) emit('save-start') }, { flush: 'sync' })
watch(builder.savedCount, () => { if (lastSavedAt.value) emit('save-success', lastSavedAt.value) }, { flush: 'sync' })
watch(builder.failure, (value) => {
  if (!value) return
  emit('save-error', value)
  if (builder.saveStatus.value === 'conflict') emit('conflict', value)
})
watch(selectedTab, () => { if (props.autosave) builder.blur() })
const guard = () => !props.guardUnsavedChanges || builder.canLeave()
useFormForgeNavigation(guard)

const builderExpose = {
  async flush() {
    ensureLoaded()
    await builder.flush()
  },
  async retry() {
    if (loadFailed.value) {
      await loadFormIntoBuilder(props.loadFormKey ?? (props.formRouteKey ? undefined : externalIdentifier()), props.loadFormVersion, props.formRouteKey)
      ensureLoaded()
      return
    }
    ensureLoaded()
    await builder.retry()
  },
  canLeave: builder.canLeave,
  async restoreVersion(version: string) {
    ensureLoaded()
    await builder.restoreVersion(version)
  },
  async discardChanges() {
    ensureLoaded()
    await builder.discardChanges()
    emit('discard')
  },
  get saving() { return saving.value },
  get dirty() { return builder.dirty.value },
  get publishing() { return publishing.value },
  get isPublished() { return isPublished.value },
  get hasUnpublishedChanges() { return builder.hasUnpublishedChanges.value },
  get saveStatus() { return builder.saveStatus.value },
  get lastSavedAt() { return lastSavedAt.value },
  get error() { return builder.failure.value },
  save,
  publish,
  unpublish,
  togglePublishState
} satisfies FormForgeBuilderExpose

defineExpose(builderExpose)
</script>

<template>
  <div
    class="formforge ff:formforge:w-full"
    @focusout="autosaveOnBlur && builder.blur()"
  >
    <div class="ff:formforge:flex ff:formforge:flex-wrap ff:formforge:items-center ff:formforge:gap-2">
      <span v-if="loadingRemoteForm">{{ t('builder.loadingForm') }}</span>
      <slot
        v-if="showSaveStatus"
        name="save-status"
        :editor="builderExpose"
      >
        <FormForgeSaveStatus
          :status="builder.saveStatus.value"
          :locale="props.locale"
          @retry="internal(builderExpose.retry)"
        />
        <span
          v-if="isPublished || builder.hasUnpublishedChanges.value"
          class="ff:formforge:text-sm ff:formforge:text-muted"
        >
          {{ t(builder.hasUnpublishedChanges.value ? 'autosave.unpublished' : 'autosave.live') }}
        </span>
      </slot>
      <slot
        v-if="builder.saveStatus.value === 'conflict'"
        name="conflict"
        :editor="builderExpose"
      >
        <span
          v-if="!showSaveStatus"
          role="alert"
        >{{ t('autosave.conflict') }}</span>
      </slot>
      <slot
        v-else-if="builderError"
        name="error"
        :editor="builderExpose"
      >
        <span
          role="alert"
          class="ff:formforge:text-error"
        >{{ builderError }}</span>
      </slot>
      <slot
        name="actions"
        :editor="builderExpose"
      >
        <UButton
          v-if="showSaveButton"
          type="button"
          :loading="saving"
          :disabled="readonly || editorUnavailable || publishing"
          @click="internal(save)"
        >
          {{ t('builder.save') }}
        </UButton>
      </slot>
      <slot
        name="publication"
        :editor="builderExpose"
      >
        <UButton
          v-if="showPublishButton && !disablePublishAction && !defaultPublished"
          type="button"
          :loading="publishing"
          :disabled="!canTogglePublish"
          @click="internal(togglePublishState)"
        >
          {{ t(unpublishing ? 'builder.unpublish' : 'builder.publish') }}
        </UButton>
      </slot>
    </div>
    <div
      :class="builderLayoutClass"
      :inert="editorUnavailable"
    >
      <div
        class="ff:formforge:grid ff:formforge:min-w-0 ff:formforge:gap-6"
      >
        <template v-if="!settingsHidden">
          <UTabs
            v-model="selectedTab"
            :items="builderTabs"
            value-key="slot"
            class="ff:formforge:w-full"
            :ui="{
              list: 'ff:formforge:w-full',
              trigger: 'ff:formforge:flex-1 ff:formforge:justify-center'
            }"
          >
            <template #builder>
              <div class="ff:formforge:grid ff:formforge:gap-6">
                <Draggable
                  v-model="draftPages"
                  item-key="page_key"
                  handle=".formforge-page-drag-handle"
                  group="formforge-pages"
                  class="ff:formforge:grid ff:formforge:gap-6"
                >
                  <template #item="{ element: page, index }">
                    <FormForgeBuilderBlockCard
                      :page="page"
                      :pages="safePages"
                      :page-index="index"
                      :total-pages="safePages.length"
                      :selected-field-key="selectedFieldKey"
                      :readonly="readonly"
                      :field-type-items="fieldTypeItems"
                      @select-field="selectFieldByKey"
                      @move-page="builder.movePage"
                      @duplicate-page="builder.duplicatePage"
                      @remove-page="builder.removePage"
                      @add-question="addField"
                      @move-field="moveFieldByKey"
                      @duplicate-field="duplicateFieldByKey"
                      @remove-field="removeFieldByKey"
                      @change-field-type="changeFieldTypeByKey"
                      @add-field-below="addFieldBelowByKey"
                      @move-field-to-block="moveFieldToBlockByKey"
                    />
                  </template>
                </Draggable>

                <div class="ff:formforge:flex ff:formforge:flex-col ff:formforge:items-center ff:formforge:justify-between ff:formforge:gap-3 ff:formforge:rounded-lg ff:formforge:border-thin ff:formforge:border-dashed-thin ff:formforge:border-muted ff:formforge:p-4 ff:formforge:sm:flex-row">
                  <div class="ff:formforge:stack-1">
                    <p class="ff:formforge:text-sm ff:formforge:weight-600 ff:formforge:text-default">
                      {{ t('builder.block.addNewBlock') }}
                    </p>
                    <p class="ff:formforge:text-sm ff:formforge:text-muted">
                      {{ t('builder.block.addNewBlockDescription') }}
                    </p>
                  </div>
                  <UButton
                    color="neutral"
                    variant="soft"
                    icon="i-lucide-plus"
                    :disabled="readonly"
                    @click="addPage()"
                  >
                    {{ t('builder.rail.addPage') }}
                  </UButton>
                </div>
              </div>
            </template>

            <template #settings>
              <FormForgeSettings
                :model-value="settingsModel"
                :endpoint="props.endpoint"
                :scope="props.scope"
                :client="props.client"
                :client-config="props.clientConfig"
                :locale="props.locale"
                :category-route-key="props.categoryRouteKey"
                :readonly="readonly || editorUnavailable"
                :disable-title-input="disableTitleInput"
                :disable-category-control="disableCategoryControl"
                @update:model-value="updateSettingsModel"
                @save="internal(save)"
                @error="emit('error', $event)"
              >
                <template #actions>
                  <span />
                </template>
              </FormForgeSettings>
            </template>
          </UTabs>
        </template>

        <div
          v-else
          class="ff:formforge:grid ff:formforge:gap-6"
        >
          <Draggable
            v-model="draftPages"
            item-key="page_key"
            handle=".formforge-page-drag-handle"
            group="formforge-pages"
            class="ff:formforge:grid ff:formforge:gap-6"
          >
            <template #item="{ element: page, index }">
              <FormForgeBuilderBlockCard
                :page="page"
                :pages="safePages"
                :page-index="index"
                :total-pages="safePages.length"
                :selected-field-key="selectedFieldKey"
                :readonly="readonly"
                :field-type-items="fieldTypeItems"
                @select-field="selectFieldByKey"
                @move-page="builder.movePage"
                @duplicate-page="builder.duplicatePage"
                @remove-page="builder.removePage"
                @add-question="addField"
                @move-field="moveFieldByKey"
                @duplicate-field="duplicateFieldByKey"
                @remove-field="removeFieldByKey"
                @change-field-type="changeFieldTypeByKey"
                @add-field-below="addFieldBelowByKey"
                @move-field-to-block="moveFieldToBlockByKey"
              />
            </template>
          </Draggable>

          <div class="ff:formforge:flex ff:formforge:flex-col ff:formforge:items-center ff:formforge:justify-between ff:formforge:gap-3 ff:formforge:rounded-lg ff:formforge:border-thin ff:formforge:border-dashed-thin ff:formforge:border-muted ff:formforge:p-4 ff:formforge:sm:flex-row">
            <div class="ff:formforge:stack-1">
              <p class="ff:formforge:text-sm ff:formforge:weight-600 ff:formforge:text-default">
                {{ t('builder.block.addNewBlock') }}
              </p>
              <p class="ff:formforge:text-sm ff:formforge:text-muted">
                {{ t('builder.block.addNewBlockDescription') }}
              </p>
            </div>
            <UButton
              color="neutral"
              variant="soft"
              icon="i-lucide-plus"
              :disabled="readonly"
              @click="addPage()"
            >
              {{ t('builder.rail.addPage') }}
            </UButton>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div
    v-if="loadingRemoteForm"
    class="ff:formforge:stack-6"
  >
    <UCard>
      <div class="ff:formforge:text-sm ff:formforge:text-muted">
        {{ t('builder.loadingBuilder') }}
      </div>
    </UCard>
  </div>
</template>
