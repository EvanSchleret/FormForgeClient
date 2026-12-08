import { describe, expect, it } from 'vitest'
import { buildManagedFormData } from '../src/runtime/utils/form-data'

describe('buildManagedFormData', () => {
  it('builds payload fields as payload[...] entries', () => {
    const formData = buildManagedFormData({
      name: 'Evan',
      age: 20,
      consent: true,
      interests: ['music', 'art'],
      range: {
        start: '2026-03-20',
        end: '2026-03-21'
      }
    }, {
      channel: 'web'
    })

    expect(formData.get('payload[name]')).toBe('Evan')
    expect(formData.get('payload[age]')).toBe('20')
    expect(formData.get('payload[consent]')).toBe('true')
    expect(formData.get('payload[interests][0]')).toBe('music')
    expect(formData.get('payload[interests][1]')).toBe('art')
    expect(formData.get('payload[range][start]')).toBe('2026-03-20')
    expect(formData.get('meta[channel]')).toBe('web')
  })

  it('appends multiple files with an array key', () => {
    const files = [new File(['one'], 'one.txt'), new File(['two'], 'two.txt')]
    const formData = buildManagedFormData({ documents: files })

    expect(formData.getAll('documents[]')).toEqual(files)
    expect(formData.has('documents')).toBe(false)
  })

  it('uses an array key for a multiple field with one file', () => {
    const file = new File(['one'], 'one.txt')
    const formData = buildManagedFormData({ documents: [file] })

    expect(formData.getAll('documents[]')).toEqual([file])
    expect(formData.has('documents')).toBe(false)
  })

  it('uses the field name for a single file', () => {
    const file = new File(['one'], 'one.txt')
    const formData = buildManagedFormData({ document: file })

    expect(formData.get('document')).toEqual(file)
    expect(formData.has('document[]')).toBe(false)
  })
})
