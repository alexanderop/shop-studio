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
  it('sends only the exact revision that was checked', () => {
    const s = fresh('proposal', 'a')
    s.phase = 'review'
    s.head = 'b'
    expect(permitted(s, 'send')).toBe(false)
    s.verified = 'b'
    expect(permitted(s, 'send')).toBe(true)
    s.head = 'c'
    expect(permitted(s, 'send')).toBe(false)
    invalidate(s)
    expect([s.approved, s.verified, s.destination]).toEqual(['', '', ''])
  })
  it('continues after sending until a developer takes over, merges or closes it', () => {
    const s = fresh('proposal', 'a')
    s.head = s.sent = s.verified = 'b'
    s.pr = 'https://github.com/owner/shop/pull/1'
    s.phase = 'published'
    expect(permitted(s, 'prompt')).toBe(true)
    expect(permitted(s, 'fix')).toBe(false)
    s.review = { state: 'feedback', feedback: [{ id: 'comment-1', author: 'dev', text: 'Too big' }] }
    expect(permitted(s, 'fix')).toBe(true)
    s.phase = 'review'
    expect(permitted(s, 'send')).toBe(false)
    s.head = s.verified = 'c'
    expect(permitted(s, 'send')).toBe(true)
    for (const state of ['developer', 'merged', 'closed'] as const) {
      s.review = { ...s.review, state }
      for (const action of ['prompt', 'fix', 'undo', 'send'] as const)
        expect(permitted(s, action)).toBe(false)
      expect(permitted(s, 'new')).toBe(true)
    }
  })
  it('blocks new edits during ambiguous publication', () => {
    const s = fresh('proposal', 'a')
    s.phase = 'uncertain'
    expect(permitted(s, 'prompt')).toBe(false)
    expect(permitted(s, 'new')).toBe(false)
  })
})
