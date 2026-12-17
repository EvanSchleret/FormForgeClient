import { effectScope, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFormForgeAutosave } from '../src/runtime/composables/useFormForgeAutosave'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('definition autosave', () => {
  it('debounces real edits, skips hydration and reverts, flushes on blur and disposes', async () => {
    vi.useFakeTimers()
    const value = ref('start')
    const persist = vi.fn(async () => {})
    const scope = effectScope()
    const state = scope.run(() => useFormForgeAutosave({ read: () => value.value, delay: () => 50, persist }))!
    value.value = 'loaded'
    state.reset()
    await nextTick()
    value.value = 'edited'
    await nextTick()
    value.value = 'loaded'
    await vi.advanceTimersByTimeAsync(100)
    expect(persist).not.toHaveBeenCalled()
    value.value = 'A'
    await vi.advanceTimersByTimeAsync(40)
    value.value = 'B'
    await vi.advanceTimersByTimeAsync(49)
    expect(persist).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(persist).toHaveBeenCalledTimes(1)
    value.value = 'C'
    state.blur()
    await vi.advanceTimersByTimeAsync(0)
    expect(persist).toHaveBeenCalledTimes(2)
    value.value = 'D'
    await nextTick()
    scope.stop()
    await vi.advanceTimersByTimeAsync(100)
    expect(persist).toHaveBeenCalledTimes(2)
  })

  it('waits for the newest value on navigation and serializes requests', async () => {
    const value = ref('')
    const requests: string[] = []
    let release!: () => void
    const state = useFormForgeAutosave({
      read: () => value.value,
      persist: async (sent) => {
        requests.push(sent)
        if (sent === 'A') await new Promise<void>((resolve) => { release = resolve })
      }
    })
    value.value = 'A'
    const first = state.flush()
    await nextTick()
    value.value = 'B'
    const leave = state.canLeave()
    value.value = 'C'
    expect(requests).toEqual(['A'])
    release()
    await first
    expect(await leave).toBe(true)
    expect(requests).toEqual(['A', 'C'])
    expect(state.saveStatus.value).toBe('saved')
  })

  it.each([409, 422, 500])('keeps local edits after HTTP %i', async (status) => {
    const value = ref('')
    const failure = { status, message: 'Rejected', fieldErrors: { title: ['Invalid'] } }
    const persist = vi.fn(async () => {}).mockRejectedValueOnce(failure)
    const state = useFormForgeAutosave({ read: () => value.value, persist })
    value.value = 'local'
    await expect(state.flush()).rejects.toBe(failure)
    expect(state.saveStatus.value).toBe(status === 409 ? 'conflict' : 'error')
    expect(state.dirty.value).toBe(true)
    await state.retry()
    expect(state.dirty.value).toBe(false)
  })

  it('retains a network attempt key and drains later edits on reconnect', async () => {
    const target = Object.assign(new EventTarget(), { navigator: { onLine: true } })
    vi.stubGlobal('window', target)
    const value = ref('')
    const persist = vi.fn<(sent: string, previous: string, key: string) => Promise<void>>().mockResolvedValue(undefined).mockRejectedValueOnce({ status: 0, message: 'Network' })
    const scope = effectScope()
    const state = scope.run(() => useFormForgeAutosave({ read: () => value.value, persist, guard: () => true }))!
    value.value = 'A'
    expect(await state.canLeave()).toBe(false)
    target.dispatchEvent(new Event('offline'))
    expect(state.saveStatus.value).toBe('offline')
    value.value = 'B'
    expect(persist).toHaveBeenCalledTimes(1)
    target.dispatchEvent(new Event('online'))
    await state.flush()
    expect(persist.mock.calls.map(call => call[0])).toEqual(['A', 'A', 'B'])
    expect(persist.mock.calls[1]?.[2]).toEqual(persist.mock.calls[0]?.[2])
    scope.stop()
  })

  it('ignores stale completion after context reset', async () => {
    const value = ref('')
    let release!: () => void
    const state = useFormForgeAutosave({ read: () => value.value, persist: () => new Promise<void>((resolve) => { release = resolve }) })
    value.value = 'first'
    const saving = state.flush()
    await nextTick()
    value.value = 'second'
    state.reset()
    release()
    await expect(saving).rejects.toThrow('context')
    expect(state.saveStatus.value).toBe('idle')
  })
})
