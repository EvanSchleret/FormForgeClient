# Changelog

All notable changes to this project will be documented in this file.

The format is based on Keep a Changelog.

## v3.0.1 - 2026-12-17

### v3.0.1

#### ✨ Highlights

##### 🌟 Open legacy forms without triggering autosave

Enable autosave as soon as the builder mounts. Opening a saved form, selecting a question or leaving an unchanged field sends no write request. The editor starts with `dirty === false` and `saveStatus === 'idle'`. Use `hasUnpublishedChanges` separately to show a draft awaiting publication.

```vue
<FormForgeBuilder
  load-form-key="contact"
  autosave
  autosave-on-blur
  :autosave-delay="1200"
/>
```
Editing only the title sends a PATCH containing only `title`, even when the editor fills in missing settings for older questions. Programmatic edits still trigger autosave without a click or keystroke.

##### 📦 Upgrade from 3.0.0

```sh
bun add @evanschleret/formforgeclient@3.0.1
```
No backend changes or database migrations are required for this patch. Remove any workaround that delays autosave until the first interaction. Keep existing navigation guards and explicit confirmation for sensitive settings.

#### 🐛 Bug Fixes

- **Editor** — Normalize definitions before tracking changes, ignore object key order and preserve meaningful list order. Pending saves keep their original scope and revision when switching forms. Late responses cannot replace a newer definition. [(dc37c67)](https://github.com/EvanSchleret/FormForgeClient/commit/dc37c672f49b7f0b0c8ba2c5e15151e8672e9687)
- **Uploads** — Preview legacy file fields with `accept: null` without a validation error. [(2901471)](https://github.com/EvanSchleret/FormForgeClient/commit/290147191ba7b4555d79e9ec8e2c02d4c13cd21e)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v3.0.0...v3.0.1](https://github.com/EvanSchleret/FormForgeClient/compare/v3.0.0...v3.0.1)

## v3.0.0 - 2026-12-17

### v3.0.0

#### ✨ Highlights

##### 🌟 Save drafts and publish after review

The builder and standalone settings share a save queue. Editors can see unsaved changes, pending writes, offline status and conflicts. Publication waits for confirmed saves. New edits made during a request stay in the editor.

```vue
<FormForgeBuilder
  load-form-key="contact"
  autosave
  autosave-on-blur
  :autosave-delay="1200"
/>
```
Builder autosave defaults to five seconds. Standalone settings use explicit saves by default. Keep a manual save action available for access codes, submission codes and API settings.

##### 📦 Breaking changes and upgrade

Install `@evanschleret/formforgeclient@^3.0.0` with FormForge 3.0 and its database migration. Follow the [3.0 migration guide](https://formforge.schleret.ch/docs/getting-started/migration-v3).

- Load working definitions through management. Supply the working token as `ifMatch` for custom mutations. Add `getPublishedForm` to custom clients and mocks.
- Autosave never publishes. Legacy `autoPublishOnSave` and `defaultPublished` can publish on explicit save.
- Handle rejected editor promises. Await `canLeave()` before changing forms or closing a panel. Remove duplicate timers and route guards.
- On 409 retain local edits and compare the current working revision. Retry a lost response with the same idempotency key and original token.

#### 🚀 Features

- **Editor** — Share autosave, expose typed status and retry controls, preserve edits across pending requests and support explicit restore, discard and publication. [(4c7b270)](https://github.com/EvanSchleret/FormForgeClient/commit/4c7b270)

#### 🐛 Bug Fixes

- **Uploads** — Correct the deprecation warning for `staged` and `direct`. Both remain available in 3.0 for compatibility. Use `managed` for new integrations. [(a84e083)](https://github.com/EvanSchleret/FormForgeClient/commit/a84e083)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.6.1...v3.0.0](https://github.com/EvanSchleret/FormForgeClient/compare/v2.6.1...v3.0.0)

## v2.6.1 - 2026-12-08

### v2.6.1

#### ✨ Highlights

##### 📎 Reliable multiple file uploads

Managed multipart submissions now send multiple-file fields using array keys. PHP and Laravel can receive every selected file, including when a multiple-file field contains only one file.

#### 🐛 Bug Fixes

- **Uploads**: serialize multiple files with `fieldName[]` while preserving `fieldName` for single-file fields. [(3a5e882)](https://github.com/EvanSchleret/FormForgeClient/commit/3a5e882)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.6.0...v2.6.1](https://github.com/EvanSchleret/FormForgeClient/compare/v2.6.0...v2.6.1)

## v2.6.0 - 2026-12-08

### v2.6.0

#### ✨ Highlights

##### 📤 Managed uploads by default

Form submissions now use managed uploads by default. Applications that explicitly select `staged` or `direct` uploads can continue to use them, but those modes are deprecated and will be removed in version 3.0.0.

##### 📏 File upload limits

Configure file limits in the builder and validate file size and count limits before submission. Form-wide limits are also available through the form schema.

#### 🚀 Features

- **Uploads**: use managed uploads by default and warn when deprecated `staged` or `direct` modes are selected. [(25793d8)](https://github.com/EvanSchleret/FormForgeClient/commit/25793d8)
- **Uploads**: configure file limits in the builder and validate file and submission-wide limits. [(a0b9df7)](https://github.com/EvanSchleret/FormForgeClient/commit/a0b9df7)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.5.0...main](https://github.com/EvanSchleret/FormForgeClient/compare/v2.5.0...main)

## v2.5.0 - 2026-10-25

### v2.5.0

#### ✨ Highlights

##### ⚙️ Standalone form settings

Use `FormForgeSettings` on a dedicated page to load and save a form’s settings without embedding the settings UI in `FormForgeBuilder`.

```vue
<FormForgeSettings form-key="customer-survey" />



```
##### 🔐 Protected form rendering

`FormForgeRenderer` now checks whether access is required before loading the form schema. When protection is enabled, it displays the challenge first and loads the form after successful verification. Existing `submission_code` behavior remains available for protecting submissions.

##### 🌍 Normalized, localized address countries

Address country values are normalized to country codes, with translated, searchable country names in the renderer.

#### 🚀 Features

- **Settings**: expose the standalone `FormForgeSettings` component and `useFormForgeSettings` composable ([ (22d8c22) ](https://github.com/EvanSchleret/FormForgeClient/commit/22d8c2217745915c84c0735ab7a29bbaae91204e))
- **Renderer**: add the access challenge flow and load protected schemas only after authorization ([ (3f7b54c) ](https://github.com/EvanSchleret/FormForgeClient/commit/3f7b54c052ea70effd66761d320d27ee0e696b97))
- **Address field**: normalize country values and show localized country options ([ (8edb225) ](https://github.com/EvanSchleret/FormForgeClient/commit/8edb2253bb7eafb52344f53a75a87f8182cbc5b8))

#### 🐛 Bug Fixes

- **Builder**: assign a default page title when creating or repairing pages in the form draft ([ (16785d0) ](https://github.com/EvanSchleret/FormForgeClient/commit/16785d035a8505c93f1407760fddaea10a6dd3e1))

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.4.0...v2.5.0](https://github.com/EvanSchleret/FormForgeClient/compare/v2.4.0...v2.5.0)

## v2.4.1 - 2026-10-25

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.4.0...v2.4.1

## v2.4.0 - 2026-10-25

### v2.4.0

#### ✨ Highlights

##### 📊 Typed statistics client

FormForgeClient can now retrieve form statistics with typed totals, response time series, and question level aggregates. Use `useFormForgeStatistics` to fetch the data on demand and refresh it with query filters.

```ts
const { statistics, fetchStatistics } = useFormForgeStatistics({
  key: 'customer-survey',
  query: { version: '2', granularity: 'week', timezone: 'Europe/Zurich' },
  immediate: false
})

await fetchStatistics()





```
##### 🎨 Host theme compatibility

FormForge renderer styles now stay scoped to FormForge and follow the host application’s Nuxt UI theme. This prevents the package from changing global styles in the integrating application.

#### 🚀 Features

- **Statistics**: Add a typed statistics API helper, `getFormStatistics` client method, and `useFormForgeStatistics` composable. ([#39](https://github.com/EvanSchleret/FormForgeClient/pull/39)) [(5f3bc02)](https://github.com/EvanSchleret/FormForgeClient/commit/5f3bc0256cc66bedaa123a77b727b6b8e350e9b0)

#### 🐛 Bug Fixes

- **Builder**: Keep dropdown menus readable by sizing the question picker to its trigger and giving the icon menu a minimum width. ([#39](https://github.com/EvanSchleret/FormForgeClient/pull/39)) [(199a1c7)](https://github.com/EvanSchleret/FormForgeClient/commit/199a1c72304f532b57d55c3cfd1f62b88657f670)
- **Statistics**: Preserve the response type and API error details when statistics requests fail. ([#39](https://github.com/EvanSchleret/FormForgeClient/pull/39)) [(bb671d5)](https://github.com/EvanSchleret/FormForgeClient/commit/bb671d549a04ad04716319dd1d1867c22d3b3df1)
- **Styles**: Scope FormForge styles to its own root and use host theme tokens without importing the host UI stylesheet. ([#39](https://github.com/EvanSchleret/FormForgeClient/pull/39)) [(f7ea093)](https://github.com/EvanSchleret/FormForgeClient/commit/f7ea093e1d77fc5d0a3af7e4e3cbe86a8db2e7ad), [(21d6c1e)](https://github.com/EvanSchleret/FormForgeClient/commit/21d6c1ef14a522017e88e54539ee7b73ff2971f1)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.3.2...v2.4.0](https://github.com/EvanSchleret/FormForgeClient/compare/v2.3.2...v2.4.0)

## v2.3.2 - 2026-09-30

### v2.3.2

#### ✨ Highlights

##### 🔐 Patched Nuxt security dependencies

The client now requires Nuxt 4.5.1 or later and locks to Nuxt 4.5.2 and Nuxt DevTools 3.4.2.

#### 🐛 Bug Fixes

- **Dependencies**: raise the Nuxt and `@nuxt/kit` minimum versions to 4.5.1 and update the lockfile to patched Nuxt and DevTools releases ([#36](https://github.com/EvanSchleret/FormForgeClient/pull/36)) ([(61f8736)](https://github.com/EvanSchleret/FormForgeClient/commit/61f8736))

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: [v2.3.1...v2.3.2](https://github.com/EvanSchleret/FormForgeClient/compare/v2.3.1...v2.3.2)

## v2.3.1 - 2026-07-21

### ✨ Highlights

#### 🔒 Reliable read-only rendering

Using `:disabled="true"` now correctly disables all rendered fields, including composite fields such as address inputs.

### 🐛 Bug Fixes

- **Renderer**: apply the global `disabled` prop to every rendered field (`5675103`)

### ❤️ Contributors

- @EvanSchleret

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.3.0...v2.3.1

## v2.3.0 - 2026-07-19

### ✨ Highlights

#### 📦 Configurable file upload constraints

File fields now support accepted types, per-file size limits, maximum file counts, and cumulative size limits.

```ts
{
  type: 'file',
  multiple: true,
  accept: ['.pdf', 'image/*'],
  max_size: 5_000_000,
  max_files: 3,
  max_total_size: 10_000_000
}








```
#### 🧹 Cleaner paginated rendering

Obsolete page titles and descriptions are no longer rendered by `FormForgeRenderer`, matching the current builder experience.

### 🚀 Features

- **File uploads**: add client-side validation for accepted types, file count, per-file size, and cumulative size (`65d4399`)

### 🐛 Bug Fixes

- **Renderer**: remove obsolete page headings and descriptions from rendered pages (`0af8c55`)

### ❤️ Contributors

- @EvanSchleret

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.2.0...v2.3.0

## v2.2.0 - 2026-07-17

### ✨ Highlights

#### 📄 Single-view renderer mode

`FormForgeRenderer` now supports `pagination="none"` to display all visible form fields on a single view.

The default `pagination="auto"` behavior remains unchanged. In single-view mode, navigation controls and the progress indicator are hidden while validation, payload structure, and conditional rules continue to work as before.

### 🚀 Features

- **Renderer**: add `auto` and `none` pagination modes (`0d07d2d`)

### ❤️ Contributors

- @EvanSchleret

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.1.0...v2.2.0

## v2.1.0 - 2026-07-17

### ✨ Highlights

#### 🧩 Clearer conditional logic

Conditional rules now support requiring questions in the current block, use clearer labels, provide more consistent deletion controls, and handle empty operators correctly.

#### 🏠 Readable address responses

Address answers are now displayed as readable, comma-separated values instead of raw JSON.

### 🐛 Bug Fixes

- **Conditional logic**: allow requiring questions in the current block (`9725d05`)
- **Conditional logic**: clarify deletion controls (`ebe78c6`)
- **Conditional logic**: clarify conditional rule labels (`8090efb`)
- **Conditional logic**: handle empty condition operators correctly (`4f3073c`)
- **Responses**: format address answers as readable text (`1a895b6`)

### ❤️ Contributors

- @EvanSchleret

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.0.3...v2.1.0

## v2.0.3 - 2026-07-17

### ✨ Highlights

#### 🧩 Safer field type changes

`FormForgeBuilder` now resets type-specific field state when changing types, preventing stale validation rules and incompatible properties from being carried over.

#### 🧱 Add new blocks from the builder

The builder now includes an **Add page** action in both layouts. New blocks are created with their first question and automatically selected for editing.

### 🚀 Features

- **Builder**: add new blocks/pages directly from the form editor (`a126109`)

### 🐛 Bug Fixes

- **Renderer**: hide the submit button by default when using `v-model` (`1435cb5`)
- **Builder**: reset field-specific properties when changing field types (`d32cab3`)

### ❤️ Contributors

- @EvanSchleret

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.0.2...v2.0.3

## v2.0.2 - 2026-07-17

### v2.0.2

#### ✨ Highlights

##### 🧩 Automatic `v-model` mode detection

`FormForgeRenderer` now automatically hides the submit button when used with `v-model`. The button can still be explicitly re-enabled with `:show-submit="true"`.

#### 🐛 Bug Fixes

- **Renderer**: hide the submit button by default with `v-model` while preserving the default behavior without an external model (`1435cb5`)

#### ❤️ Contributors

- @EvanSchleret

Full Changelog: \[[v2.0.1...v2.0.2](https://github.com/EvanSchleret/FormForgeClient/compare/v2.0.1...v2.0.2)\](https://github.com/EvanSchleret/FormForgeClient/compare/v2.0.1...v2.0.2)

## v2.0.1 - 2026-07-01

### What's Changed

* fix(lang): add missing lang keys by @EvanSchleret in https://github.com/EvanSchleret/FormForgeClient/pull/16
* chore: update deps by @EvanSchleret in https://github.com/EvanSchleret/FormForgeClient/pull/17

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v2.0.0...v2.0.1

## v2.0.0 - 2026-06-30

### v2.0.0

We are thrilled to announce FormForge v2.0.0, a major release that brings a more reliable, schema-driven foundation to exports, imports, and form resolution.

##### Added

- Introduced a schema-driven exportable field model for stable CSV template generation, import mapping, and column validation
- Added explicit flattening for composite fields, with `address` expanded into exportable leaf fields
- Added public form resolution by `form_uuid`, with deterministic latest-version selection across backend and scoped managers
- Expanded runtime APIs and type exports to make the new schema and submission primitives reusable by downstream consumers

##### Changed

- Export, import, and validation now share one schema-aware source of truth instead of relying on field-to-column assumptions
- Builder and renderer now operate on the same normalized schema shape, keeping defaults, validation, and payload hydration aligned
- External payload alias resolution remains stable for both `name` and `field_key`

##### Tests

- Added coverage for simple fields, composite fields, `address` expansion, header validation, latest-by-uuid resolution, and Zod/schema normalization

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.2.4...v2.0.0

## v1.2.4 - 2026-06-05

### v1.2.4

#### Fixed

- `FormForgeRenderer` no longer drops the injected `beforeRequest` hook when `clientConfig` is provided
- Bearer authentication now remains active when passing renderer-specific overrides such as `scopeParams`
- `useFormForgeClient` now preserves the existing injected FormForge client when merging config overrides

#### Tests

- Added a regression test to verify that `beforeRequest` is still executed when `clientConfig` overrides are passed to `useFormForgeClient`

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.2.3...v1.2.4

## v1.2.3 - 2026-05-28

### v1.2.3

#### Fixed

- `FormForgeRenderer` now accepts external `modelValue` payload keys indexed by `field_key` in addition to `field.name`
- Hydration/sanitation now resolves field aliases (`name` + `field_key`) to one canonical field entry
- When both `name` and `field_key` are provided for the same field, `name` takes precedence
- Unknown payload keys continue to be removed during sanitation

#### Tests

- Added renderer payload tests for:
  - `name`-only hydration
  - `field_key`-only hydration
  - mixed payload with `name` precedence
  - unknown fields rejection
  

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.2.2...v1.2.3

## v1.2.1 - 2026-05-28

### v1.2.1

#### Changed

- Refactored `useFormForgeManagement` list APIs to return contextual list results:
  
  - `listForms(...)` now returns `{ data, refresh }`
  - `listFormRoute(...)` now returns `{ data, refresh }`
  
- `refresh()` on the returned list result now reliably re-runs the same original request context (endpoint, scope, filters, and route key when applicable).
  

#### Fixed

- Fixed ambiguity where global `management.refresh()` could refresh a different list source than the one previously loaded (for example falling back to `/forms` after loading `/form-routes/{key}`).

#### Compatibility

- Existing reactive state (`management.forms`) remains available for current integrations.
- Global `refreshForms()` / `refresh()` is kept as a fallback, while per-result `refresh()` is now the recommended pattern.

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.2.0...v1.2.1

## Unreleased

## v1.2.0 - 2026-05-28

### v1.2.0

#### Added

- Added client API methods:
  
  - `listFormRoute(routeKey, options?)`
  - `listCategoryRoute(routeKey, query?, options?)`
  
- Added management composable support:
  
  - `useFormForgeManagement().listFormRoute(...)`
  
- Added category composable support:
  
  - `useFormForgeCategory().listCategoryRoute(...)`
  - `categoryRouteKey` option for initial loading behavior
  
- Added UI integration props:
  
  - `FormForgeBuilder`:
    
    - `formRouteKey`
    - `categoryRouteKey`
    
  - `FormForgeCategoryCreateModal`:
    
    - `categoryRouteKey`
    
  

#### Changed

- Builder can now preload a form from a configured form route when `loadFormKey` is not provided.
- Category loading in builder/modal can be aligned with backend `category-routes` definitions.

#### Documentation

- Added dedicated backend documentation page for query routes.
- Updated management/composables/component docs to include query route usage.

**Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.1.3...v1.2.0

## v1.1.2 - 2026-04-17

### FormForge Client v1.1.2 🚀

The **v1.1.2** is focused on a targeted standalone renderer fix to prevent stale external fields from leaking into submission payloads.

Since **v1.1.0**, package-level runtime changes are intentionally minimal and centered on this bug fix.

#### ✨ Highlights

- Safer standalone `v-model` payload handling in `FormForgeRenderer`
- Automatic cleanup of unknown keys when form schema fields no longer exist

#### ➕ Added

- Runtime payload sanitization in standalone/external-model mode:
  - keeps only keys present in current schema field names
  - emits cleaned `update:modelValue` when stale keys are detected
  

#### ⚡ Improved

- Better resilience when forms evolve (e.g. fields removed after initial model hydration)
- Cleaner parent state synchronization in standalone usage

#### 🐛 Fixed

- Unknown field submission errors caused by outdated keys in external `v-model` payloads (e.g. `Payload contains unknown fields: short_text`)


---

**📘 Full Changelog**: [v1.1.0...v1.1.2](https://github.com/EvanSchleret/FormForgeClient/compare/v1.1.0...v1.1.2)

## v1.1.0 - 2026-04-14

### FormForge Client v1.1.0 🚀

I'm excited to announce **v1.1.0**, focused on stronger standalone integration, clearer publishing workflows, and better validation control in embedded/custom form setups.

This release improves how FormForge works when integrated into external parent forms while also simplifying management API publication behavior through payload-driven actions.

#### ✨ Highlights

- Payload-driven auto-publication for form create/update workflows
- `defaultPublished` builder behavior aligned with create/patch actions (no extra publish call)
- Better standalone validation ergonomics with exposed renderer validation APIs
- Improved blur-based validation behavior in external `v-model` integrations
- Continued stability improvements for scoped route resolution

#### ➕ Added

- Management payload support for:
  
  - `auto_publish: true`
  - `autoPublish: true` (normalized to `auto_publish`)
  
- `FormForgeRenderer` exposed methods for host apps:
  
  - `validate(options?)`
  - `validateField(name)`
  - `clearErrors(path?)`
  - `getErrors(path?)`
  
- New renderer props for validation triggers:
  
  - `validateOn`
  - `validateOnBlur`
  

#### ⚡ Improved

- Builder save flow now supports auto-publication via payload on create/patch
- `defaultPublished` now relies on the management mutation path instead of issuing a separate `/publish` request
- Standalone/external-model UX with explicit field-level blur validation handling
- Scope param resilience when resolving named scoped routes after navigation

#### 🐛 Fixed

- Cases where named scope params could be missed after route transitions
- TypeScript lint issue (`no-explicit-any`) in submission response typing


---

** 📘 Full Changelog**: https://github.com/EvanSchleret/FormForgeClient/compare/v1.0.0...v1.1.0
