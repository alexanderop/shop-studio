import { describe, it, expect } from 'vitest'
import { fresh, permitted, invalidate } from '../packages/core/proposal'
describe('proposal lifecycle', () => {
  it('excludes a second writer and a competing reset', () => {
    const s = fresh('proposal', 'a')
    s.phase = 'editing'
    expect(permitted(s, 'prompt')).toBe(false)
    expect(permitted(s, 'new')).toBe(false)
    expect(permitted(s, 'cancel')).toBe(true)
  })
  it('binds evidence to the exact approved revision', () => {
    const s = fresh('proposal', 'a')
    s.phase = 'review'
    s.head = 'b'
    expect(permitted(s, 'approve')).toBe(false)
    s.verified = 'b'
    expect(permitted(s, 'approve')).toBe(true)
    s.phase = 'approved'
    s.approved = 'b'
    expect(permitted(s, 'publish')).toBe(true)
    s.head = 'c'
    expect(permitted(s, 'publish')).toBe(false)
    invalidate(s)
    expect([s.approved, s.verified, s.destination]).toEqual(['', '', ''])
  })
  it('blocks new edits during ambiguous publication', () => {
    const s = fresh('proposal', 'a')
    s.phase = 'uncertain'
    expect(permitted(s, 'prompt')).toBe(false)
    expect(permitted(s, 'new')).toBe(false)
  })
})
