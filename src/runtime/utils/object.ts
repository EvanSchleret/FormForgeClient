import type { FormForgeJsonObject, FormForgeJsonValue } from '../types'

export function isFormForgeJsonObject(value: FormForgeJsonValue | null | undefined): value is FormForgeJsonObject {
  if (value === null) {
    return false
  }

  return !Array.isArray(value) && typeof value === 'object'
}

export function getFormForgeString(value: FormForgeJsonValue | undefined): string | undefined {
  if (typeof value === 'string') {
    return value
  }

  return undefined
}

export function getFormForgeNumber(value: FormForgeJsonValue | undefined): number | undefined {
  if (typeof value === 'number') {
    return value
  }

  return undefined
}

export function getFormForgeBoolean(value: FormForgeJsonValue | undefined): boolean | undefined {
  if (typeof value === 'boolean') {
    return value
  }

  return undefined
}

export function getFormForgeStringArray(value: FormForgeJsonValue | undefined): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }

  const items: string[] = []

  for (const item of value) {
    if (typeof item === 'string') {
      items.push(item)
    }
  }

  return items
}

export function pickFormForgeDataEnvelope(payload: FormForgeJsonObject): FormForgeJsonObject {
  const value: FormForgeJsonValue | undefined = payload.data

  if (isFormForgeJsonObject(value)) {
    return value
  }

  return payload
}

export function formForgeSnapshot(value: unknown): string {
  const ordered = new WeakMap<object, object>()
  return JSON.stringify(value, (_, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item
    const cached = ordered.get(item)
    if (cached) return cached
    const keys = Object.keys(item)
    const result = keys.some((key, i) => i > 0 && key < keys[i - 1])
      ? Object.fromEntries(keys.sort().map(key => [key, Reflect.get(item, key)]))
      : item
    ordered.set(item, result)
    return result
  })
}
