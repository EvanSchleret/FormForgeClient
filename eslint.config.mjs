import eslint from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import vueParser from 'vue-eslint-parser'

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', '.nuxt/**', '.output/**', 'coverage/**', 'playground/.nuxt/**', 'playground/.output/**']
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['src/runtime/renderers/default/FormForgeRendererField.vue'],
    rules: { 'vue/no-v-html': ['warn', { ignorePattern: '^(labelHtml|helpTextHtml)\\(\\)$' }] }
  },
  {
    files: ['src/runtime/renderers/default/builder/FormForgeBuilderQuestionRow.vue'],
    rules: { 'vue/no-v-html': ['warn', { ignorePattern: '^questionLabelHtml\\(\\)$' }] }
  },
  {
    files: ['src/runtime/renderers/default/FormForgeResponse.vue'],
    rules: { 'vue/no-v-html': ['warn', { ignorePattern: '^item\\.question$' }] }
  },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        ecmaVersion: 'latest',
        sourceType: 'module',
        extraFileExtensions: ['.vue']
      }
    }
  },
  {
    files: ['**/*.{ts,vue}'],
    rules: {
      'no-undef': 'off'
    }
  }
)
