import { createApp, createSSRApp, h, nextTick, reactive, ref, shallowRef, type App, type Component, type FunctionalComponent } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import DescriptionField from '../src/runtime/renderers/default/builder/FormForgeBuilderDescriptionField.vue'
import RichText from '../src/runtime/renderers/default/FormForgeRichText.vue'
import ResponseView from '../src/runtime/renderers/default/FormForgeResponse.vue'
import BlockSettings from '../src/runtime/renderers/default/FormForgeBuilderBlockSettingsModal.vue'
import Renderer from '../src/runtime/renderers/default/FormForgeRenderer.vue'
import Settings from '../src/runtime/renderers/default/FormForgeSettings.vue'
import Builder from '../src/runtime/renderers/default/FormForgeBuilder.vue'
import type { FormForgeBuilderDraft, FormForgeEditorExpose, FormForgeClientConfig } from '../src/runtime'
import { createFormForgeClient } from '../src/runtime/api/client'

vi.mock('@nuxt/ui/components/Input.vue', () => ({ default: { render: () => null } }))
vi.mock('@nuxt/ui/components/Progress.vue', () => ({ default: { render: () => null } }))
vi.mock('#imports', async () => ({
  ...await import('vue'),
  useRoute: () => ({ params: {} }),
  useRuntimeConfig: () => ({ public: {} }),
  useNuxtApp: () => ({})
}))
const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('@nuxt/ui/composables/useToast', () => ({ useToast: () => ({ add: toast }) }))
vi.mock('@nuxt/ui/composables/useOverlay', () => ({ useOverlay: () => ({}) }))

function legacy(key = 'old') {
  return {
    key, version: '4', revision_id: 'r1', is_published: false, has_unpublished_changes: true,
    schema: {
      key, schema_version: 1, title: 'Legacy', conditions: [], drafts: { enabled: true },
      pages: [{ page_key: 'p1', fields: [
        { name: 'short', type: 'text', field_key: 'short', label: 'Short', meta: null },
        { name: 'proof', type: 'file', field_key: 'proof', label: 'Proof', accept: null }
      ] }]
    }
  }
}

const apps: Array<() => void> = []
afterEach(() => {
  apps.splice(0).forEach(stop => stop())
  document.body.replaceChildren()
  vi.clearAllMocks()
  vi.useRealTimers()
})

function installControls(app: App, showHint = false) {
  const wrapper: FunctionalComponent = (_, { slots }) => slots.default?.()
  for (const name of 'UAlert UBadge UCard UDropdownMenu UEditorToolbar UCheckbox UCheckboxGroup URadioGroup UTextarea UFileUpload UForm UIcon UInputDate UInputNumber UInputTime USelect USelectMenu USeparator USwitch UTooltip'.split(' ')) {
    app.component(name, wrapper)
  }
  const input: FunctionalComponent = (_, { attrs, emit }) => h('input', {
    value: attrs.modelValue,
    onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value)
  })
  app.component('UFormField', (_, { slots }) => [slots.label?.(), showHint && slots.hint?.(), slots.default?.()])
  app.component('UInput', input)
  app.component('UEditor', input)
  app.component('UButton', (_, { attrs, slots }) => h('button', { 'data-icon': attrs.icon, onClick: attrs.onClick }, slots.default?.()))
  app.component('UTabs', (_, { slots, attrs, emit }) => h('div', [
    h('button', { id: 'tab', onClick: () => emit('update:modelValue', attrs.modelValue === 'builder' ? 'settings' : 'builder') }),
    slots[String(attrs.modelValue)]?.()
  ]))
}

function mountChild(component: Component, props: Record<string, unknown>) {
  const app = createApp(component, props)
  installControls(app)
  app.component('UModal', (_, { slots }) => slots.body?.())
  const root = document.createElement('div')
  app.mount(root)
  return { root, unmount: () => app.unmount() }
}

async function mountEditor(
  form: ReturnType<typeof legacy> | Record<string, unknown> = legacy(),
  overrides: Record<string, unknown> = {},
  config: FormForgeClientConfig = {},
  component: Component = Builder,
  ssr = false
) {
  vi.useFakeTimers()
  const writes: RequestInit[] = []
  const requests: string[] = []
  const client = createFormForgeClient({
    ...config,
    fetch: async (url, init) => {
      requests.push(String(url))
      if (init?.method !== 'GET') writes.push(init!)
      if (config.fetch) return config.fetch(url, init)
      if (init?.method === 'GET') return Response.json({ data: [form] })
      const published = String(url).endsWith('/publish')
      return Response.json({ data: {
        ...form, revision_id: 'r' + (writes.length + 1),
        is_published: published, has_unpublished_changes: !published
      } })
    }
  })
  const props = reactive<Record<string, unknown>>({
    loadFormKey: form.key, hideSettings: true, autosave: true, autosaveOnBlur: true,
    autosaveDelay: 1200, showSaveButton: false, showPublishButton: false,
    showSaveStatus: false, showSuccessNotifications: false, ...overrides
  })
  const editor = shallowRef<FormForgeEditorExpose>()
  const model = shallowRef<FormForgeBuilderDraft>()
  const events = vi.fn()
  const host = () => h(component, {
    client, ...props, ref: editor, onSaveStart: events, onSaveSuccess: events, onSaveError: events,
    'onUpdate:modelValue': (value: FormForgeBuilderDraft) => {
      model.value = value
      if ('modelValue' in overrides) props.modelValue = value
    }
  })
  const root = document.createElement('div')
  document.body.appendChild(root)
  if (ssr) {
    const server = createSSRApp(host)
    installControls(server)
    root.innerHTML = await renderToString(server)
  }
  const app = ssr ? createSSRApp(host) : createApp(host)
  installControls(app)
  app.mount(root)
  apps.push(() => app.unmount())
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
  return { editor: editor.value!, model, writes, props, root, requests, events, client }
}

it('opens a legacy text and file form without writing and sends only the first title edit', async () => {
  const { editor, model, writes, root, events } = await mountEditor()
  expect(model.value?.title).toBe('Legacy')
  await vi.advanceTimersByTimeAsync(4800)
  expect(writes.map(request => [request.method, JSON.parse(String(request.body))])).toEqual([])
  expect(editor).toMatchObject({ dirty: false, saving: false, saveStatus: 'idle', error: null, lastSavedAt: null, hasUnpublishedChanges: true })
  const input = root.querySelector('input')!
  input.focus()
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  input.blur()
  for (const label of ['Proof', 'Short']) {
    const question = Array.from(root.querySelectorAll('span')).find(span => span.textContent === label)!
    question.click()
    await nextTick()
    root.querySelector('input')?.focus()
    root.querySelector('input')?.blur()
  }
  await vi.advanceTimersByTimeAsync(3600)
  expect(events).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  expect(writes).toEqual([])
  await editor.flush()
  expect(await editor.canLeave()).toBe(true)
  model.value!.title = 'Updated'
  await vi.advanceTimersByTimeAsync(4800)
  expect(writes).toHaveLength(1)
  expect(JSON.parse(String(writes[0].body))).toEqual({ title: 'Updated' })
  expect(new Headers(writes[0].headers).get('If-Match')).toBe('"r1"')
  expect(editor.dirty).toBe(false)
  expect(await editor.canLeave()).toBe(true)
})

it.each([
  [1, false, true],
  [2, true, false],
  [2, true, true]
] as const)('keeps schema v%i published=%s unpublished=%s idle', async (version, published, changed) => {
  const form = legacy()
  const uuid = '7e27565e-1364-4515-a247-446c203e8c94'
  const { editor, writes, requests, model } = await mountEditor({
    ...form, form_uuid: uuid, is_published: published, has_unpublished_changes: changed,
    schema: {
      ...form.schema, schema_version: version, api: { custom: { active: false } },
      drafts: { enabled: false, retention: 0 },
      conditions: [{ condition_key: 'c1', target_key: 'proof', when: [{ field_key: 'short', value: '' }] }],
      pages: [
        { ...form.schema.pages[0], meta: { logic: { rules: [{ then: { action: 'goto_block', block_index: 1 } }] } } },
        { page_key: 'p2', fields: [{ field_key: 'choice', name: 'choice', type: 'radio' }] }
      ]
    }
  }, { loadFormKey: uuid })
  await vi.advanceTimersByTimeAsync(6000)
  expect(requests).toHaveLength(1)
  expect(requests[0]).toContain(uuid)
  expect(editor).toMatchObject({ dirty: false, saving: false, saveStatus: 'idle', hasUnpublishedChanges: changed, isPublished: published })
  expect(model.value?.pages[1].fields[0].options).toHaveLength(2)
  expect(await editor.canLeave()).toBe(true)
  expect(writes).toEqual([])
})

it('loads by route and ignores technical key order but respects array order', async () => {
  const form = legacy()
  const { model, editor, requests, writes } = await mountEditor(form, { loadFormKey: undefined, formRouteKey: 'selected' })
  expect(requests).toHaveLength(2)
  const page = model.value!.pages[0]
  const field = page.fields[0]
  page.fields[0] = Object.fromEntries(Object.entries(field).reverse()) as typeof field
  await vi.advanceTimersByTimeAsync(3600)
  expect(editor.dirty).toBe(false)
  expect(writes).toEqual([])
  page.fields.reverse()
  await vi.advanceTimersByTimeAsync(1200)
  expect(JSON.parse(String(writes[0].body)).pages[0].fields[0].name).toBe('proof')
})

it('hydrates an external model and observes programmatic edits without interaction', async () => {
  const form = legacy()
  const external = reactive(form.schema)
  const { editor, writes, props } = await mountEditor(form, {
    loadFormKey: undefined, modelValue: external, revisionId: 'r1'
  }, {}, Builder, true)
  await vi.advanceTimersByTimeAsync(4800)
  expect(editor.saveStatus).toBe('idle')
  expect(external.pages[0].fields[0].meta).toBeNull()
  expect(writes).toEqual([])
  external.title = 'New'
  await vi.advanceTimersByTimeAsync(1200)
  expect(JSON.parse(String(writes[0].body))).toEqual({ title: 'New' })
  props.modelValue = { ...external, title: 'Replaced' }
  await vi.advanceTimersByTimeAsync(1200)
  expect(JSON.parse(String(writes[1].body))).toEqual({ title: 'Replaced' })
})

it('does not create an untouched new form or warn on navigation', async () => {
  const { editor, writes, root } = await mountEditor(legacy(), { loadFormKey: undefined })
  root.querySelector('input')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await editor.flush()
  expect(await editor.canLeave()).toBe(true)
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
  apps.pop()!()
  await vi.advanceTimersByTimeAsync(5000)
  expect(writes).toEqual([])
})

it('switches tabs, edits through a child and saves once on blur', async () => {
  const { root, writes, editor } = await mountEditor(legacy(), { hideSettings: false, disableCategoryControl: true })
  for (let i = 0; i < 2; i++) {
    root.querySelector<HTMLButtonElement>('#tab')!.click()
    await vi.advanceTimersByTimeAsync(3600)
  }
  expect(writes).toEqual([])
  const input = root.querySelector('input')!
  input.focus()
  input.value = 'Changed label'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.blur()
  await vi.advanceTimersByTimeAsync(0)
  expect(writes).toHaveLength(1)
  expect(JSON.parse(String(writes[0].body)).pages[0].fields[0].label).toBe('Changed label')
  expect(editor.dirty).toBe(false)
})

it('keeps standalone settings idle on mount and focus exit', async () => {
  const { root, writes, editor } = await mountEditor(legacy(), { formKey: 'old', disableCategoryControl: true }, {}, Settings)
  await vi.advanceTimersByTimeAsync(3600)
  expect(root.querySelector('input')?.value).toBe('Legacy')
  root.querySelector('input')?.focus()
  root.querySelector('input')?.blur()
  await editor.flush()
  expect(editor.saveStatus).toBe('idle')
  expect(writes).toEqual([])
})

it('establishes a clean baseline after each lifecycle action', async () => {
  const { editor, writes } = await mountEditor()
  await editor.publish()
  expect(editor.hasUnpublishedChanges).toBe(false)
  await editor.unpublish()
  await editor.restoreVersion('2')
  await editor.discardChanges()
  await vi.advanceTimersByTimeAsync(5000)
  expect(editor.dirty).toBe(false)
  expect(writes.map(request => request.method)).toEqual(['POST', 'POST', 'PATCH', 'PATCH'])
  expect(writes.map(request => new Headers(request.headers).get('If-Match'))).toEqual(['"r1"', '"r2"', '"r3"', '"r4"'])
  expect(writes.slice(2).map(request => JSON.parse(String(request.body)))).toEqual([{ restore_version: '2' }, { discard_changes: true }])
})

it('keeps the newest response, revision and controls when keys are reused', async () => {
  let release!: () => void
  const first = legacy('first')
  const second = legacy('second')
  second.schema.title = 'Second'
  second.schema.pages[0].fields[0].label = 'Second label'
  second.revision_id = 'second-token'
  const { editor, requests, writes, model, props, root } = await mountEditor(first, {}, {
    fetch: async (url, init) => {
      if (init?.method !== 'GET') return Response.json({ data: { key: 'second', revision_id: 'saved' } })
      if (String(url).includes('first')) {
        await new Promise<void>((resolve) => { release = resolve })
        return Response.json({ data: [first] })
      }
      return Response.json({ data: [second] })
    }
  })
  props.loadFormKey = 'second'
  await vi.advanceTimersByTimeAsync(0)
  expect(model.value?.title).toBe('Second')
  release()
  await vi.advanceTimersByTimeAsync(3600)
  expect(root.textContent).toContain('Second label')
  expect(writes).toEqual([])
  expect(editor.saveStatus).toBe('idle')
  model.value!.title = 'Only second'
  await editor.flush()
  expect(requests.at(-1)).toMatch(/forms\/second$/)
  expect(new Headers(writes[0].headers).get('If-Match')).toBe('"second-token"')
})

it.each([['builder', Builder], ['settings', Settings]] as const)('pins pending %s edits to the original named scope and base URL', async (_, component) => {
  const tenant = ref('a')
  const form = legacy()
  const { requests, editor, root, writes, model } = await mountEditor(form, {
    scope: 'community', formKey: 'old', disableCategoryControl: true
  }, {
    baseURL: '/sites/{site}',
    baseURLParams: () => ({ site: tenant.value }),
    scopeParams: () => ({ id: tenant.value }),
    scopedRoutes: { community: { prefix: 'teams/{team}', paramsFromRoute: { team: 'id' } } },
    fetch: async (url, init) => {
      const key = String(url).includes('teams/a/') ? 'a' : 'b'
      const item = { ...form, revision_id: key, schema: { ...form.schema, title: key } }
      return Response.json({ data: init?.method === 'GET' ? [item] : item })
    }
  }, component)
  const editTitle = (title: string) => {
    if (component === Builder) model.value!.title = title
    else {
      const input = root.querySelector('input')!
      input.value = title
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }
  editTitle('Before switch')
  tenant.value = 'b'
  await vi.advanceTimersByTimeAsync(4800)
  expect(requests.map(path => path.split('?')[0])).toEqual([
    '/sites/a/teams/a/forms', '/sites/a/teams/a/forms/old', '/sites/b/teams/b/forms'
  ])
  expect(editor.saveStatus).toBe('idle')
  editTitle('After switch')
  await editor.flush()
  expect(requests.at(-1)).toBe('/sites/b/teams/b/forms/old')
  expect(writes.map(request => new Headers(request.headers).get('If-Match'))).toEqual(['"a"', '"b"'])
})

it('waits for a pending save before replacing an external model and revision', async () => {
  let release!: () => void
  const first = legacy('a')
  const second = legacy('b')
  second.schema.title = 'Second'
  const { editor, props, requests, writes, root } = await mountEditor(first, {
    loadFormKey: undefined, modelValue: first.schema, revisionId: 'first'
  }, {
    fetch: async (url) => {
      const key = String(url).split('/').at(-1)
      if (key === 'a') await new Promise<void>((resolve) => { release = resolve })
      return Response.json({ data: { key, revision_id: 'confirmed-' + key } })
    }
  })
  props.modelValue = { ...first.schema, title: 'Edit A' }
  await vi.advanceTimersByTimeAsync(1200)
  expect(editor.saving).toBe(true)
  props.modelValue = second.schema
  props.revisionId = 'second'
  await nextTick()
  release()
  await vi.advanceTimersByTimeAsync(3600)
  expect(requests).toHaveLength(1)
  expect(editor.saveStatus).toBe('idle')
  const input = root.querySelector('input')!
  input.value = 'Question B'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await editor.flush()
  expect(requests.at(-1)).toMatch(/forms\/b$/)
  expect(new Headers(writes[1].headers).get('If-Match')).toBe('"second"')
  expect(JSON.parse(String(writes[1].body)).pages[0].fields[0].label).toBe('Question B')
})

it('keeps legacy flat fields and opaque extensions out of a title-only patch', async () => {
  const form = legacy()
  const fields = Array.from({ length: 50 }, (_, i) => ({
    name: 'field_' + i, type: i === 1 ? 'file' : 'text', custom: { a: false, b: null, c: 0 }
  }))
  const { editor, writes, model } = await mountEditor({
    ...form, schema: { ...form.schema, pages: undefined, fields }
  })
  expect(model.value?.pages[0].fields).toHaveLength(50)
  expect(model.value?.pages[0].fields[0]).toMatchObject({ custom: fields[0].custom })
  model.value!.title = 'Only title'
  expect(await editor.canLeave()).toBe(true)
  expect(writes.map(w => JSON.parse(String(w.body)))).toEqual([{ title: 'Only title' }])
})

it('preserves an external edit made before the initial GET resolves without creating a form', async () => {
  let release!: () => void
  const form = legacy()
  const input = reactive({ title: '' })
  const { editor, writes, model } = await mountEditor(form, { modelValue: input }, {
    fetch: async (_, init) => {
      if (init?.method === 'GET') {
        await new Promise<void>(resolve => { release = resolve })
        return Response.json({ data: [form] })
      }
      return Response.json({ data: { key: form.key, revision_id: 'saved' } })
    }
  })
  input.title = 'Typed before loading'
  await vi.advanceTimersByTimeAsync(4800)
  expect(writes).toEqual([])
  release()
  await vi.advanceTimersByTimeAsync(4800)
  expect(model.value?.pages[0].fields).toHaveLength(2)
  expect(writes.map(w => [w.method, JSON.parse(String(w.body))])).toEqual([['PATCH', { title: input.title }]])
  expect(new Headers(writes[0].headers).get('If-Match')).toBe('"r1"')
  expect(editor.dirty).toBe(false)
})

it('groups flat legacy fields by page and opens a logic panel without changing the definition', async () => {
  const form = legacy()
  const fields = form.schema.pages[0].fields.map((field, index) => ({ ...field, page_key: 'p' + index }))
  const { editor, model, writes } = await mountEditor({
    ...form, schema: { ...form.schema, pages: [], fields }
  })
  const pages = model.value!.pages
  expect(pages.map(page => page.page_key)).toEqual(['p0', 'p1'])
  const panel = mountChild(BlockSettings, { page: pages[1], pages, pageIndex: 1 })
  expect(panel.root.querySelector('button')).toBeTruthy()
  panel.unmount()
  await vi.advanceTimersByTimeAsync(4800)
  expect(editor.dirty).toBe(false)
  expect(writes).toEqual([])
})

it('reloads an external form on scope change without reusing the previous revision', async () => {
  const form = legacy()
  const { requests, props, model, editor, writes } = await mountEditor(form, {
    loadFormKey: undefined, modelValue: form.schema, revisionId: 'original',
    scope: { prefix: 'sites/{site}', params: { site: 'a' } }
  })
  props.scope = { prefix: 'sites/{site}', params: { site: 'b' } }
  await vi.advanceTimersByTimeAsync(3600)
  expect(requests).toHaveLength(1)
  expect(requests[0]).toContain('/sites/b/forms')
  expect(writes).toEqual([])
  model.value!.title = 'Edited in B'
  await editor.flush()
  expect(new Headers(writes[0].headers).get('If-Match')).toBe('"r1"')
})

it('reloads after publication and refuses a mismatched working version', async () => {
  const { editor, props, writes } = await mountEditor()
  await editor.publish()
  props.loadFormVersion = '1'
  await vi.advanceTimersByTimeAsync(3600)
  expect(editor.saveStatus).toBe('error')
  props.loadFormVersion = '4'
  await vi.advanceTimersByTimeAsync(3600)
  expect(editor.saveStatus).toBe('idle')
  expect(writes.map(write => write.method)).toEqual(['POST'])
})

it('recovers when a route parameter becomes available after setup', async () => {
  const tenant = ref<string>()
  const { editor, requests, writes } = await mountEditor(legacy(), { scope: 'community' }, {
    scopeParams: () => ({ id: tenant.value }),
    scopedRoutes: { community: { prefix: 'teams/{team}', paramsFromRoute: { team: 'id' } } }
  })
  expect(editor.saveStatus).toBe('error')
  expect(requests).toEqual([])
  tenant.value = 'ready'
  await vi.advanceTimersByTimeAsync(3600)
  expect(requests[0]).toContain('/teams/ready/forms')
  expect(editor.saveStatus).toBe('idle')
  expect(writes).toEqual([])
})

it('previews the editable schema without persisting answers or the definition', async () => {
  const { client, editor, model, writes } = await mountEditor()
  const schema = { ...model.value, fields: model.value!.pages.flatMap(page => page.fields) }
  const preview = mountChild(Renderer, { clientConfig: client.config, schema, modelValue: {}, showSubmit: false })
  await nextTick()
  expect(preview.root.textContent).toContain('Short')
  preview.unmount()
  await vi.advanceTimersByTimeAsync(4800)
  expect(editor.dirty).toBe(false)
  expect(writes).toEqual([])
})

it('establishes an idle baseline for embedded settings and emits the first real edit', async () => {
  const { root, requests, editor, model } = await mountEditor(legacy(), {
    modelValue: { title: 'Embedded', drafts: { enabled: true } }, disableCategoryControl: true
  }, {}, Settings)
  await vi.advanceTimersByTimeAsync(4800)
  await editor.flush()
  expect(editor.saveStatus).toBe('idle')
  expect(await editor.canLeave()).toBe(true)
  expect(model.value).toBeUndefined()
  const input = root.querySelector('input')!
  input.value = 'Edited'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await vi.advanceTimersByTimeAsync(3600)
  expect(model.value?.title).toBe('Edited')
  expect(editor.dirty).toBe(true)
  expect(requests).toEqual([])
})

it('flushes to the previous endpoint before loading the new endpoint', async () => {
  const { props, requests, model, writes } = await mountEditor(legacy(), { endpoint: '/first' })
  model.value!.title = 'First edit'
  props.endpoint = '/second'
  await vi.advanceTimersByTimeAsync(3600)
  expect(requests.map(path => path.split('?')[0])).toEqual(['/api/formforge/v1/first', '/api/formforge/v1/first', '/api/formforge/v1/second'])
  expect(writes).toHaveLength(1)
  expect(JSON.parse(String(writes[0].body))).toEqual({ title: 'First edit' })
})

it('does not retry a conflict on blur or navigation', async () => {
  const form = legacy()
  const { editor, model, root, writes } = await mountEditor(form, {}, {
    fetch: async (_, init) => init?.method === 'GET'
      ? Response.json({ data: [form] })
      : Response.json({ message: 'stale' }, { status: 409 })
  })
  model.value!.title = 'Conflict'
  await vi.advanceTimersByTimeAsync(3600)
  expect(editor.saveStatus).toBe('conflict')
  root.querySelector('input')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  expect(await editor.canLeave()).toBe(false)
  expect(writes).toHaveLength(1)
  expect(editor.dirty).toBe(true)
})

for (const layout of ['line', 'column']) {
  it(`preserves formatted response labels in the ${layout} layout`, async () => {
    const label = '<p><strong>Name</strong> <a href="/info">Info</a></p>'
    const clientConfig: FormForgeClientConfig = {
      fetch: async url => String(url).endsWith('/responses/r1')
        ? Response.json({ payload: { short: 'Alice' } })
        : Response.json({ fields: [{ name: 'short', type: 'text', field_key: 'short', label }] })
    }
    const { root, unmount } = mountChild(ResponseView, { layout, formKey: 'old', responseUuid: 'r1', clientConfig })
    apps.push(unmount)
    await vi.waitFor(() => expect(root.textContent).toContain('Alice'))
    expect(root.querySelector('strong')?.textContent).toBe('Name')
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/info')
  })

  it(`renders response keys literally when the schema fails in the ${layout} layout`, async () => {
    const key = '<strong>Name</strong> &amp;'
    const clientConfig: FormForgeClientConfig = {
      fetch: async url => String(url).endsWith('/responses/r1')
        ? Response.json({ payload: { [key]: 'Alice' } })
        : Response.json({}, { status: 404 })
    }
    const { root, unmount } = mountChild(ResponseView, { layout, formKey: 'old', responseUuid: 'r1', clientConfig })
    apps.push(unmount)
    await vi.waitFor(() => expect(root.textContent).toContain('Alice'))
    expect(root.querySelector('strong')).toBeNull()
    expect(root.textContent).toContain(key)
  })
}

it('distinguishes a missing description from an empty one when adding, editing and removing it', async () => {
  const value = ref<string>()
  const app = createApp(() => h(DescriptionField, {
    modelValue: value.value,
    'onUpdate:modelValue': next => { value.value = next }
  }))
  installControls(app, true)
  const root = document.createElement('div')
  app.mount(root)
  apps.push(() => app.unmount())

  expect(root.querySelector('input')).toBeNull()
  root.querySelector('button')!.click()
  await nextTick()
  expect(value.value).toBe('')
  const input = root.querySelector('input')!
  input.value = 'Description'
  input.dispatchEvent(new Event('input'))
  await nextTick()
  expect(value.value).toBe('Description')
  root.querySelector('button')!.click()
  await nextTick()
  expect(value.value).toBeUndefined()
  expect(root.querySelector('input')).toBeNull()
})

it('hydrates inline rich text and switches to a literal fallback when the label is empty', async () => {
  const value = ref('<p><strong>Name</strong></p>')
  const host = () => h(RichText, { value: value.value, inline: true, fallback: '<em>Placeholder</em>' })
  const root = document.createElement('div')
  root.innerHTML = await renderToString(createSSRApp(host))
  const label = root.querySelector('span')
  expect(label?.innerHTML).toBe('<strong>Name</strong>')

  const app = createSSRApp(host)
  app.mount(root)
  apps.push(() => app.unmount())
  expect(root.querySelector('span')).toBe(label)
  expect(label?.innerHTML).toBe('<strong>Name</strong>')
  value.value = '<p></p>'
  await nextTick()
  expect(root.textContent).toBe('<em>Placeholder</em>')
  expect(root.querySelector('em')).toBeNull()
  value.value = '<em>Updated</em>'
  await nextTick()
  expect(root.querySelector('em')?.textContent).toBe('Updated')
})
