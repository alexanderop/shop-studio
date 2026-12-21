import { chromium } from 'playwright'
import { preview } from '../apps/server/preview.ts'
import { project } from '../studio.config.ts'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { rmSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
const ids = [0, 1].map(() => 'proposal-' + randomUUID())
try {
  for (const [step, i] of [0, 1, 0].entries()) {
    const server = await preview(resolve(project.source), ids[i])
    try {
      const url = server.url + 'api/products/1/reviews'
      const list = async () => await (await fetch(url)).json()
      const rows = await list()
      if (i === 1) assert.equal(rows.length, 0)
      else if (step === 0) {
        assert.equal(rows.length, 0)
        const page = await browser.newPage()
        page.setDefaultTimeout(10000)
        await page.goto(server.url)
        await project.ready(page)
        await project.check(page)
        assert.equal((await list()).length, 1)
        await page.close()
      } else assert.equal(rows[0].comment, 'Verification sample')
      console.log('Database', i, 'review count at startup', rows.length)
    } finally {
      await server.close()
    }
  }
} finally {
  for (const id of ids) rmSync(resolve('.studio/data', id), { recursive: true, force: true })
  await browser.close()
}
