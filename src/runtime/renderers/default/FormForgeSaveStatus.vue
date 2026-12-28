<script setup lang="ts">
import { useFormForgeI18n } from '../../composables/useFormForgeI18n'
import type { FormForgeSaveStatus } from '../../composables/useFormForgeAutosave'

const props = defineProps<{ status: FormForgeSaveStatus, locale?: string }>()
defineEmits<{ retry: [] }>()
const { t } = useFormForgeI18n({ locale: () => props.locale })
</script>

<template>
  <span
    role="status"
    aria-live="polite"
    aria-atomic="true"
    class="formforge ff:formforge:text-sm ff:formforge:text-muted"
  >
    {{ t(`autosave.${status}`) }}
    <button
      v-if="status === 'error'"
      type="button"
      class="ff:formforge:text-error ff:formforge:underline"
      @click="$emit('retry')"
    >{{ t('autosave.retry') }}</button>
  </span>
</template>
