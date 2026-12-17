import { addComponent, addImports, addPlugin, addTypeTemplate, createResolver, defineNuxtModule } from '@nuxt/kit'
import type {
  FormForgeClientConfig,
  FormForgeDatetimeMode,
  FormForgeScopedRouteMap,
  FormForgeScopeParams,
  FormForgeUploadMode
} from './runtime/types'
export type { FormForgeBuilderExpose } from './runtime/composables/useFormForgeBuilder'
export type { FormForgeAccessState, UseFormForgeAccessOptions } from './runtime/composables/useFormForgeAccess'
export type { FormForgeSettingsExpose } from './runtime/types'

export interface ModuleOptions {
  baseURL?: string
  baseURLParams?: Record<string, string | number | undefined>
  scopedRoutes?: FormForgeScopedRouteMap
  defaultScope?: string
  scopeParams?: FormForgeScopeParams
  credentials?: RequestCredentials
  headers?: Record<string, string>
  uploadMode?: FormForgeUploadMode
  datetimeMode?: FormForgeDatetimeMode
  locale?: string
  autoImports?: boolean
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@evanschleret/formforgeclient',
    configKey: 'formforgeClient',
    compatibility: {
      nuxt: '>=4.0.0'
    }
  },
  defaults: {
    baseURL: '/api/formforge/v1',
    scopedRoutes: {},
    defaultScope: undefined,
    scopeParams: {},
    credentials: 'include',
    headers: {},
    uploadMode: 'managed',
    datetimeMode: 'offset',
    locale: 'en',
    autoImports: true
  },
  setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)

    const runtimeConfig = nuxt.options.runtimeConfig.public.formforge as FormForgeClientConfig | undefined

    nuxt.options.runtimeConfig.public.formforge = {
      ...runtimeConfig,
      baseURL: options.baseURL,
      baseURLParams: options.baseURLParams,
      scopedRoutes: options.scopedRoutes,
      defaultScope: options.defaultScope,
      scopeParams: options.scopeParams,
      credentials: options.credentials,
      headers: options.headers,
      uploadMode: options.uploadMode,
      datetimeMode: options.datetimeMode,
      locale: options.locale
    }

    nuxt.options.css.push(resolver.resolve('./runtime/assets/formforge.css'))

    addPlugin(resolver.resolve('./runtime/plugin'))

    addComponent({
      name: 'FormForgeRenderer',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeRenderer.vue')
    })

    addComponent({
      name: 'FormForgeSaveStatus',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeSaveStatus.vue')
    })

    addComponent({
      name: 'FormForgeBuilder',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeBuilder.vue')
    })

    addComponent({
      name: 'FormForgeSettings',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeSettings.vue')
    })

    addComponent({
      name: 'FormForgeResponse',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeResponse.vue')
    })

    addComponent({
      name: 'FormForgeCategoryCreateModal',
      filePath: resolver.resolve('./runtime/renderers/default/FormForgeCategoryCreateModal.vue')
    })

    if (options.autoImports === true) {
      addImports([
        { from: resolver.resolve('./runtime/composables/useFormForgeApi'), name: 'useFormForgeApi' },
        { from: resolver.resolve('./runtime/composables/useFormForgeClient'), name: 'useFormForgeClient' },
        { from: resolver.resolve('./runtime/composables/useFormForgeSchema'), name: 'useFormForgeSchema' },
        { from: resolver.resolve('./runtime/composables/useFormForgeGetForm'), name: 'useFormForgeGetForm' },
        { from: resolver.resolve('./runtime/composables/useFormForgeI18n'), name: 'useFormForgeI18n' },
        { from: resolver.resolve('./runtime/composables/useFormForgeResolver'), name: 'useFormForgeResolver' },
        { from: resolver.resolve('./runtime/composables/useFormForgeDrafts'), name: 'useFormForgeDrafts' },
        { from: resolver.resolve('./runtime/composables/useFormForgeUploads'), name: 'useFormForgeUploads' },
        { from: resolver.resolve('./runtime/composables/useFormForgeForm'), name: 'useFormForgeForm' },
        { from: resolver.resolve('./runtime/composables/useFormForgeAccess'), name: 'useFormForgeAccess' },
        { from: resolver.resolve('./runtime/composables/useFormForgeSubmit'), name: 'useFormForgeSubmit' },
        { from: resolver.resolve('./runtime/composables/useFormForgeSubmission'), name: 'useFormForgeSubmission' },
        { from: resolver.resolve('./runtime/composables/useFormForgeResponses'), name: 'useFormForgeResponses' },
        { from: resolver.resolve('./runtime/composables/useFormForgeStatistics'), name: 'useFormForgeStatistics' },
        { from: resolver.resolve('./runtime/composables/useFormForgeCategory'), name: 'useFormForgeCategory' },
        { from: resolver.resolve('./runtime/composables/useFormForgeCategory'), name: 'useFormForgeCategoryOptions' },
        { from: resolver.resolve('./runtime/composables/useFormForgeManagement'), name: 'useFormForgeManagement' },
        { from: resolver.resolve('./runtime/composables/useFormForgeWizard'), name: 'useFormForgeWizard' },
        { from: resolver.resolve('./runtime/composables/useFormForgeAutosave'), name: 'useFormForgeAutosave' },
        { from: resolver.resolve('./runtime/composables/useFormForgeBuilder'), name: 'useFormForgeBuilder' },
        { from: resolver.resolve('./runtime/composables/useFormForgeSettings'), name: 'useFormForgeSettings' }
      ])
    }

    const typeTemplate = addTypeTemplate({
      filename: 'types/formforge-client.d.ts',
      getContents: () => `
import type { FormForgeBeforeRequestContext, FormForgeClient } from '@evanschleret/formforgeclient/runtime'

declare module '#app' {
  interface NuxtApp {
    $formforge: FormForgeClient
  }

  interface RuntimeNuxtHooks {
    'formforge:beforeRequest': (context: FormForgeBeforeRequestContext) => void | Promise<void>
  }
}

declare module 'vue' {
  interface ComponentCustomProperties {
    $formforge: FormForgeClient
  }
}

export {}
`
    })

    nuxt.hook('prepare:types', ({ references }) => {
      references.push({
        path: typeTemplate.dst
      })
    })
  }
})
