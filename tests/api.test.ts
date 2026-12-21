import { it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { handle } from '../apps/storefront/api/index'
it('filters by origin and validates reviews before counting them', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const call = (path: string, body?: unknown) =>
      handle(db, { path, method: body ? 'POST' : 'GET', body })
    const path = '/api/products/1/reviews'
    expect(call(path, { stars: 7, comment: '' }).status).toBe(400)
    expect(call(path, { stars: 3, comment: 'x'.repeat(401) }).status).toBe(400)
    expect(call('/api/products/999/reviews', { stars: 4, comment: '' }).status).toBe(404)
    expect(call(path, { stars: 4, comment: 'Great' }).status).toBe(201)
    expect(call(path, { stars: 5, comment: '' }).status).toBe(201)
    expect(call('/api/products?origin=Germany').body).toMatchObject([
      { id: 1, score: 4.5, reviews: 2 },
      { id: 5, score: null, reviews: 0 },
    ])
  } finally {
    db.close()
  }
})
