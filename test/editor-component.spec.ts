import { createSSRApp, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it, vi } from 'vitest'
import type { FormForgeEditorExpose } from '../src/runtime'
import Builder from '../src/runtime/renderers/default/FormForgeBuilder.vue'
import Status from '../src/runtime/renderers/default/FormForgeSaveStatus.vue'

vi.mock('#imports', async () => ({
  ...await import('vue'),
  useRuntimeConfig: () => ({ public: {} }),
  useNuxtApp: () => ({})
}))
vi.mock('@nuxt/ui/composables/useToast', () => ({ useToast: () => ({ add: vi.fn() }) }))
vi.mock('../src/runtime/renderers/default/FormForgeSettings.vue', () => ({ default: {} }))
vi.mock('../src/runtime/renderers/default/builder/FormForgeBuilderBlockCard.vue', () => ({ default: {} }))

it('renders a translated accessible status', async () => {
  const html = await renderToString(h(Status, { locale: 'fr', status: 'error' }))
  expect(html).toContain('role="status"')
  expect(html).toContain('Réessayer')
})

it('exposes editor actions through slots and emits initial status without saving', async () => {
  const status = vi.fn()
  const createForm = vi.fn()
  let editor: FormForgeEditorExpose | undefined
  const app = createSSRApp({
    render: () => h(Builder as Component, { client: { createForm }, onSaveStatusChange: status }, {
      actions: (props: { editor: FormForgeEditorExpose }) => {
        editor = props.editor
        return h('span', 'Custom actions')
      },
      publication: () => 'Publish slot',
      'save-status': () => 'Status slot'
    })
  })
  for (const name of ['UTabs', 'UButton', 'UDropdownMenu', 'UIcon', 'UTooltip']) app.component(name, { render: () => null })
  const html = await renderToString(app)
  expect(html).toContain('Custom actions')
  expect(html).toContain('Publish slot')
  expect(html).toContain('Status slot')
  expect(status).toHaveBeenCalledWith('idle')
  expect(editor?.dirty).toBe(false)
  expect(editor?.flush).toBeTypeOf('function')
  expect(editor?.publish).toBeTypeOf('function')
  expect(createForm).not.toHaveBeenCalled()
})
