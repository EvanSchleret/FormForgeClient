<p align="center">
  <img src=".github/assets/banner.png" alt="FormForge banner" width="100%" />
</p>

<h1 align="center">FormForge Client</h1>

<p align="center">
  Nuxt 4 client and Nuxt UI v4 renderer for FormForge.
</p>

<p align="center">
  <a href="https://github.com/EvanSchleret/FormForgeClient/actions/workflows/ci.yml"><img src="https://github.com/EvanSchleret/FormForgeClient/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Nuxt-4.x-00DC82" alt="Nuxt 4.x" />
  <img src="https://img.shields.io/badge/Nuxt_UI-4.x-0EA5E9" alt="Nuxt UI 4.x" />
</p>

## Documentation

Full documentation is available at:

- [formforge.schleret.ch](https://formforge.schleret.ch)

Use this README as a quick start only.

## Requirements

- Nuxt `4.x`
- `@nuxt/ui` `4.x`
- Node.js compatible with your Nuxt version, or Bun for SSR. CI verifies the packed module with the Node.js version in `.nvmrc` and the Bun version in `packageManager`.
- Bun `>=1.3` for the development commands below.

Rich text uses DOMPurify with the browser DOM on the client and a parse5-backed window from `purify-edge` on the server. Both use the same tag, attribute and URL rules.

## Install

```bash
bun add @evanschleret/formforgeclient
```

## Minimal setup

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@evanschleret/formforgeclient'],
  formforgeClient: {
    baseURL: '/api/formforge/v1',
    credentials: 'include'
  }
})
```

## Minimal renderer usage

```vue
<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <FormForgeRenderer :form-key="String(route.params.form)" />
</template>
```

## Playground

Run the local playground with:

```bash
bun run playground
```

It mounts `FormForgeBuilder` in `standalone` mode with sample data.

## Scoped routes quick example

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  formforgeClient: {
    baseURL: '/api/formforge/v1',
    scopedRoutes: {
      team: {
        prefix: 'teams/{team}',
        paramsFromRoute: {
          team: 'team'
        }
      }
    },
    defaultScope: 'team'
  }
})
```

```ts
const management = useFormForgeManagement()

const forms = await management.listForms(false)
```

## Useful links

- Backend package: [evanschleret/formforge](https://github.com/EvanSchleret/formforge)
- Security policy: [SECURITY.md](SECURITY.md)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)
- License: [LICENSE](LICENSE)

## Definition editors in 3.0

Read the [3.0 migration guide](https://formforge.schleret.ch/docs/getting-started/migration-v3) before deploying the Laravel and Nuxt packages.

Pair with FormForge 3.0 and its workspace migration. Use management data for editing. Public schema URLs now resolve the published snapshot only. The builder loads the working definition with `load-form-key`. A supplied `load-form-version` must match that working version. Call `restoreVersion` explicitly after confirmation to edit historical content. With an externally loaded model supply its current `revision-id`, key and complete initial state. Keep respondent answer drafts independent.

### Autosave on load (3.0.1)

Enable `autosave` and `autosave-on-blur` directly, including during SSR hydration. Opening a definition, changing the selection, blurring an unchanged control, calling `flush()` or leaving a clean editor sends no mutation. The editor starts with `dirty === false`, `saveStatus === 'idle'` and `lastSavedAt === null`. Use `hasUnpublishedChanges` separately to show work awaiting publication.

Legacy fields and page logic are prepared in memory before change tracking starts. Changing only the title sends only `title` in the PATCH. Object property order is ignored, while page, question and option order matters. An empty new builder stays local until a valid edit triggers autosave or the consumer explicitly saves or publishes a valid form. Fields requiring confirmation still require an explicit action.

For an external `v-model`, changes within the same form and revision count as edits, including programmatic changes. Before switching forms or tenants, await `editor.canLeave()` and stop if it returns false. Supply a replacement model and its matching `revision-id` together. When the target changes without a fresh model and revision, the builder can reload the working definition by identifier. Keep keys and UUIDs immutable within an editing session.

### External actions

```vue
<script setup lang="ts">
import type { FormForgeEditorExpose, FormForgeSaveStatus } from '@evanschleret/formforgeclient/runtime'

const editor = useTemplateRef<FormForgeEditorExpose>('editor')
const status = ref<FormForgeSaveStatus>('idle')
const issue = ref<string>()

async function act(method: 'publish' | 'retry') {
  issue.value = undefined
  try {
    await editor.value?.[method]()
  } catch {
    issue.value = editor.value?.error?.message
  }
}

onBeforeRouteLeave(async () => await editor.value?.canLeave() ?? true)
</script>

<template>
  <FormForgeSaveStatus :status="status" @retry="act('retry')" />
  <UButton :loading="editor?.publishing" @click="act('publish')">Publish</UButton>
  <p v-if="issue" role="alert">{{ issue }}</p>
  <FormForgeBuilder
    ref="editor"
    load-form-key="registration"
    autosave
    autosave-on-blur
    :autosave-delay="1200"
    :guard-unsaved-changes="false"
    :show-save-status="false"
    :show-save-button="false"
    :show-publish-button="false"
    :show-success-notifications="false"
    @save-status-change="status = $event"
  />
</template>
```

See [the playground](playground/app.vue) for a live preview and custom controls. With the guard disabled the host owns both route protection and native beforeunload handling.

### Public API

- `FormForgeEditorExpose` provides `save()`, `flush()`, `retry()`, `publish()`, `unpublish()`, `discardChanges()`, `restoreVersion(version: string)` and `canLeave()`. All return promises. Only `canLeave` converts failures to false. Confirm discard or restore in the host before calling. `FormForgeBuilderExpose` adds `togglePublishState()`. The default toggle offers publication when changes exist and withdrawal when up to date.
- Read `dirty`, `saving`, `publishing`, `saveStatus`, `lastSavedAt`, `isPublished`, `hasUnpublishedChanges` and `error` from the component ref. `lastSavedAt` is the client time of the latest confirmed save. `dirty` refers to local work. A saved draft can still have unpublished changes. `FormForgeSaveError` is an Error or FormForgeClientError with HTTP details and optional fieldErrors.
- `useFormForgeBuilder` and `useFormForgeSettings` return refs. Read structured errors from `failure`, display text from `error` and the latest token from `revisionId`. Settings retain `load(identifier)`, `changedFields`, `hasChanges` and a save result of the updated resource or null. `FormForgeSettingsExpose` extends `FormForgePersistenceExpose` with `reload()`. Embedded settings send model updates to the parent builder. Use the parent's methods there.
- `useFormForgeAutosave<T>` accepts `FormForgeAutosaveOptions<T>`. Provide a JSON-serializable `read()` and asynchronous `persist(snapshot, previous, idempotencyKey, current)`. Check `current()` before applying response metadata. Use `reset()` after hydration, `blur()` on focus exit, `flush()` before operations and `canLeave()` before closing panels. Optional callbacks are `enabled`, `delay`, `allowAutomatic` and `guard`. Data is held in memory only.
- `FormForgeSaveStatus` is both the auto-registered indicator and an exported status type with idle, dirty, saving, saved, error, offline and conflict values. The component accepts status and locale and emits retry. English and French are supported.

### Configuration and events

Builder autosave defaults to true with a 5000 ms delay. Standalone settings default to manual saving with a 1200 ms delay when enabled. Both accept `autosave`, `autosave-delay`, `autosave-on-blur` (false), `guard-unsaved-changes` (true), `show-save-status`, `show-save-button` and `show-success-notifications` (true). The builder also accepts `show-publish-button`. Autosave is silent and never publishes. Legacy `auto-publish-on-save` and `default-published` affect explicit saves. Prefer explicit publish. Set `manual-fields` to top-level PATCH keys to hold automatic writes until confirmation. Defaults are api, access_code, access_code_required, submission_code and submission_code_required. Keep an explicit save action available. Passing an empty list opts all settings into automatic persistence.

Builder events include `update:modelValue` (draft), `dirty-change` (boolean), `save-status-change` (status), `save-start`, `save-success` (ISO timestamp), `save-error` and `conflict` (structured failure), `save` (explicit), `publish`, `unpublish` (draft), `discard`, `error` (message) and `selection-change`. The slots `save-status`, `actions`, `publication`, `error` and `conflict` receive `{ editor }`. Standalone settings also emit dirty and status changes and provide save-status and actions slots. Internal buttons handle rejections. Always await or catch public calls.

### Migration and conflicts

Use `client.listForms(false, { filters: { key } })` for work and `client.getPublishedForm(key)` for management inspection. Send `{ ifMatch: working.revision_id, idempotencyKey }` to patchForm, publishForm and unpublishForm. Use the response token for the next write. PATCH accepts `{ restore_version: '2' }` or `{ discard_changes: true }` separately. Unspecified keys survive. Supply complete nested objects and ordered pages. The backend can return 428 for missing tokens, 409 for conflicts and 422 for validation. Never replace an old token with a fresh one and replay blindly. Keep local input visible and let the user compare with fresh management data, merge deliberately or confirm a reload. Independently mounted editors can conflict even on disjoint changes.

A flush drains edits made during requests. Publication waits for a successful flush and uses its token. Edits during publication are saved against the returned version. Navigation guards wait for pending work or block on failure or manual changes. Call canLeave before switching forms or closing a modal. Native unload warnings cannot guarantee a network write. No sensitive content is cached in local storage. Remove duplicate timers and guards from consuming apps. Update custom management resources and client mocks for the new metadata and getPublishedForm.

Use `deleteForm(key, { ifMatch: working.revision_id })` to protect removal against concurrent edits. For multi-page forms send complete pages when changing fields. A non-empty flat replacement that loses grouping can now return 422.

Network failures, incomplete confirmations and server errors can leave a write unconfirmed. Retrying first replays the same snapshot and idempotency key. A clean editor can retry a failed publication with its original key. Changes to manual fields during an in-flight save require fresh confirmation. Keep the editor mounted until the save finishes and check `canLeave()` before changing the resource or scope.
