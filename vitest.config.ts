import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['test/**/*.spec.ts'], exclude: ['test/editor-hydration.spec.ts'] } },
      {
        extends: true,
        resolve: { alias: { '#imports': new URL('./test/fixtures/vue-imports.ts', import.meta.url).pathname } },
        test: { name: 'editor', environment: 'happy-dom', include: ['test/editor-hydration.spec.ts'] }
      }
    ]
  }
})
