import { describe, it, expect } from 'vitest'
import { initial, renderCard, decodeLayout } from '../packages/core/card'
import { fresh, permitted, invalidate } from '../packages/core/proposal'
import { readResult } from '../apps/server/claude'
import { readFileSync } from 'node:fs'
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
describe('card compiler', () => {
  it('round trips the original checked-in source', () =>
    expect(renderCard(initial)).toBe(readFileSync('apps/storefront/ProductCard.vue', 'utf8')))
  it('uses the supplied classification and leaves the price intact', () => {
    const code = renderCard(decodeLayout({ ...initial, order: ['name', 'price', 'age'] }))
    expect(code).toContain('v-if="product.age"')
    expect(code.indexOf('product.age')).toBeGreaterThan(code.indexOf('product.price'))
    expect(code).not.toContain('16+')
  })
  it.each([
    { order: ['price'] },
    { order: ['name', 'price', 'name'] },
    { ageLabel: '{{ secret }}' },
    { priceColor: 'url(https://example.com)' },
    { ageSize: 50 },
  ])('rejects invalid changes %o', (change) =>
    expect(() => decodeLayout({ ...initial, ...change })).toThrow(),
  )
  it('rejects refusal or truncated JSON without writing any files', () => {
    expect(() => readResult('{"unsupported":"No"}')).toThrow('No')
    expect(() => readResult('{"order":')).toThrow()
  })
})

import { withoutFavorites } from '../packages/core/favorites'
it('removes favorites state and actions without affecting the basket or offers', () => {
  const original = readFileSync('apps/storefront/App.vue', 'utf8')
  const updated = withoutFavorites(original)
  expect(updated).not.toMatch(/Heart|saved|favorite|Save /i)
  expect(updated).toContain("['Shop', 'Offers']")
  expect(updated).toContain('change(p.id, 1)')
  expect(() => withoutFavorites(updated)).toThrow()
})
