import type { DatabaseSync } from 'node:sqlite'
import { products } from '../catalog.ts'
import { Schema as S } from 'effect'

const Rating = S.Struct({
  stars: S.Int.check(S.isBetween({ minimum: 1, maximum: 5 })),
  comment: S.String.check(S.isMaxLength(400)),
})
export function handle(db: DatabaseSync, req: { path: string; method: string; body: unknown }) {
  const url = new URL(req.path, 'http://local')
  db.exec(`CREATE TABLE IF NOT EXISTS reviews (
 id INTEGER PRIMARY KEY, product INTEGER NOT NULL,
 stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5), comment TEXT NOT NULL
 )`)
  const json = (body: unknown, status = 200) => ({ status, body })
  if (req.method === 'GET' && url.pathname === '/api/products') {
    const origin = url.searchParams.get('origin')
    const stats = db.prepare(
      'SELECT count(*) AS reviews, round(avg(stars),1) AS score FROM reviews WHERE product=?',
    )
    return json(
      products.filter((p) => !origin || p.origin === origin).map((p) => ({ ...p, ...stats.get(p.id) })),
    )
  }
  const match = /^\/api\/products\/(\d+)\/reviews$/.exec(url.pathname)
  if (match) {
    const id = Number(match[1])
    if (!products.some((p) => p.id === id)) return json({ error: 'Unknown product' }, 404)
    if (req.method === 'GET')
      return json(
        db
          .prepare('SELECT id,stars,comment FROM reviews WHERE product=? ORDER BY id DESC LIMIT 50')
          .all(id),
      )
    if (req.method === 'POST') {
      if (!S.is(Rating)(req.body))
        return json({ error: 'Choose 1–5 stars and write at most 400 characters.' }, 400)
      const result = db
        .prepare('INSERT INTO reviews (product,stars,comment) VALUES (?,?,?)')
        .run(id, req.body.stars, req.body.comment.trim())
      return json({ id: result.lastInsertRowid }, 201)
    }
  }
  return json({ error: 'Route not found' }, 404)
}
