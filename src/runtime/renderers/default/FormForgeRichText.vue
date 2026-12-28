<script setup lang="ts">
import { computed } from 'vue'
import { sanitizeFormForgeInlineRichText, sanitizeFormForgeRichText } from '../../utils/rich-text'

const props = withDefaults(defineProps<{
  value: string | null | undefined
  inline?: boolean
  fallback?: string
}>(), {
  inline: false,
  fallback: ''
})

const sanitizedHtml = computed(() => props.inline
  ? sanitizeFormForgeInlineRichText(props.value)
  : sanitizeFormForgeRichText(props.value))
</script>

<template>
  <span v-if="!sanitizedHtml && fallback">{{ fallback }}</span>
  <span
    v-else-if="inline"
    v-html="sanitizedHtml"
  />
  <div
    v-else
    v-html="sanitizedHtml"
  />
</template>
