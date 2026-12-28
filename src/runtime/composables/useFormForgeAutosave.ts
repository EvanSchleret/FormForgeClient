import { formForgeSnapshot } from '../utils/object'
import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { FormForgeClientError } from '../types'

export type FormForgeSaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'offline' | 'conflict'
export type FormForgeSaveError = FormForgeClientError | Error

export interface FormForgePersistenceExpose {
  save(): Promise<void>
  flush(): Promise<void>
  retry(): Promise<void>
  canLeave(): Promise<boolean>
  readonly dirty: boolean
  readonly saving: boolean
  readonly saveStatus: FormForgeSaveStatus
  readonly lastSavedAt: string | null
  readonly error: FormForgeSaveError | null
}

export interface FormForgeAutosaveOptions<T> {
  read: () => T
  persist: (snapshot: T, previous: T, key: string, current: () => boolean) => Promise<void>
  enabled?: () => boolean
  delay?: () => number
  allowAutomatic?: () => boolean
  guard?: () => boolean
}

export function useFormForgeAutosave<T>(options: FormForgeAutosaveOptions<T>) {
  const snapshot = computed(() => formForgeSnapshot(options.read()))
  const baseline = ref(snapshot.value)
  const unconfirmed = ref(false)
  const dirty = computed(() => unconfirmed.value || baseline.value !== snapshot.value)
  const saving = ref(false)
  const savedCount = ref(0)
  const lastSavedAt = ref<string | null>(null)
  const failure = shallowRef<FormForgeSaveError | null>(null)
  const error = ref<string | null>(null)
  const offline = ref(typeof window !== 'undefined' && window.navigator.onLine === false)
  const saveStatus = computed<FormForgeSaveStatus>(() => {
    if (saving.value) return 'saving'
    if (offline.value && dirty.value) return 'offline'
    if (failure.value) return 'status' in failure.value && failure.value.status === 409 ? 'conflict' : 'error'
    return dirty.value ? 'dirty' : lastSavedAt.value ? 'saved' : 'idle'
  })
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | undefined
  let pending: { value: string, key: string } | undefined

  function clearAutosave() {
    clearTimeout(timer)
    timer = undefined
  }

  function report(reason: unknown) {
    failure.value = reason && typeof reason === 'object' && 'message' in reason
      ? reason as FormForgeSaveError
      : new Error(String(reason))
    error.value = failure.value.message
  }

  function reset() {
    generation++
    clearAutosave()
    running = pending = undefined
    unconfirmed.value = false
    saving.value = false
    failure.value = error.value = lastSavedAt.value = null
    baseline.value = snapshot.value
  }

  function run(action?: () => Promise<void>, force = false, automatic = false, approved = snapshot.value): Promise<void> {
    clearAutosave()
    const id = generation
    const current = () => generation === id
    if (running) return running.then(() => {
      if (!current()) throw new Error('Editor context changed')
      return run(action, false, automatic, approved)
    })
    const drain = async () => {
      while (current() && (pending || force || dirty.value)) {
        if (automatic && (!enabled() || options.allowAutomatic?.() === false)) return
        if (!pending && !automatic && approved !== snapshot.value && options.allowAutomatic?.() === false) {
          throw new Error('Additional changes require confirmation')
        }
        if (offline.value) throw new Error('Offline')
        const attempt = pending ?? { value: snapshot.value, key: globalThis.crypto.randomUUID() }
        pending = attempt
        const sent = JSON.parse(attempt.value) as T
        saving.value = true
        try {
          await options.persist(sent, JSON.parse(baseline.value) as T, attempt.key, current)
        } catch (reason) {
          const status = reason && typeof reason === 'object' && 'status' in reason ? reason.status : undefined
          if (current() && status !== 0 && !(typeof status === 'number' && status >= 500)) pending = undefined
          if (current()) unconfirmed.value = Boolean(pending)
          throw reason
        }
        if (!current()) throw new Error('Editor context changed')
        baseline.value = formForgeSnapshot(sent)
        pending = undefined
        unconfirmed.value = false
        force = false
        lastSavedAt.value = new Date().toISOString()
        savedCount.value++
        saving.value = false
      }
    }
    running = Promise.resolve().then(async () => {
      if (!current()) throw new Error('Editor context changed')
      if (!action && !force && !dirty.value && !pending) return
      await drain()
      if (!current()) throw new Error('Editor context changed')
      if (action) {
        while (current() && dirty.value && !automatic) await drain()
        if (!current()) throw new Error('Editor context changed')
        await action()
        if (!current()) throw new Error('Editor context changed')
        await drain()
      }
      failure.value = error.value = null
    }).catch((reason) => {
      if (current()) report(reason)
      throw reason
    }).finally(() => {
      if (current()) {
        saving.value = false
        running = undefined
        if (!failure.value && dirty.value) scheduleAutosave()
      }
    })
    return running
  }

  const enabled = () => options.enabled?.() ?? true
  const flush = async () => {
    const id = generation
    const approved = snapshot.value
    do {
      await run(undefined, false, false, approved)
      if (id !== generation) throw new Error('Editor context changed')
    } while (dirty.value)
  }
  const canLeave = async () => {
    const id = generation
    try {
      if (running) await running
      if (id !== generation || saveStatus.value === 'conflict') return false
      if (dirty.value && (!enabled() || options.allowAutomatic?.() === false)) return false
      if (dirty.value || pending) await run(undefined, false, true)
      return id === generation && !dirty.value
    } catch {
      return false
    }
  }
  function blur() {
    if (enabled() && options.allowAutomatic?.() !== false && dirty.value && !running && !offline.value && saveStatus.value !== 'conflict') void run(undefined, false, true).catch(() => {})
  }
  function scheduleAutosave() {
    clearAutosave()
    if (typeof window === 'undefined' && import.meta.server) return
    if (!enabled() || !dirty.value || running || offline.value || saveStatus.value === 'conflict' || options.allowAutomatic?.() === false) return
    timer = setTimeout(blur, options.delay?.() ?? 1200)
  }
  watch([snapshot, enabled, () => options.delay?.()], scheduleAutosave)
  if (typeof window !== 'undefined' && getCurrentScope()) {
    const disconnect = () => { offline.value = true }
    const reconnect = () => {
      offline.value = false
      blur()
    }
    const guard = (event: BeforeUnloadEvent) => {
      if (options.guard?.() && (dirty.value || running || pending)) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('offline', disconnect)
    window.addEventListener('online', reconnect)
    window.addEventListener('beforeunload', guard)
    onScopeDispose(() => {
      window.removeEventListener('offline', disconnect)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('beforeunload', guard)
    })
  }
  if (getCurrentScope()) onScopeDispose(reset)
  return { savedCount, baseline: computed(() => baseline.value), dirty, saving, lastSavedAt, failure, error, saveStatus, flush, retry: flush, canLeave, run, reset, report, blur, scheduleAutosave, clearAutosave }
}
