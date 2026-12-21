import { chromium } from 'playwright'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { products } from '../storefront/catalog.ts'
import { dir, materialize } from './git.ts'
import type { Proposal } from '../../packages/core/proposal.ts'
export async function preview(root: string, port = 0) {
  const server = await createServer({
    root,
    configFile: false,
    plugins: [vue()],
    cacheDir: join(dir, 'cache', root.split('/').at(-2) || 'shop', root.split('/').at(-1) || 'web'),
    server: {
      host: '127.0.0.1',
      port: port || 5188,
      strictPort: !!port,
      fs: { strict: true, allow: [root, join(process.cwd(), 'node_modules'), join(dir, 'cache')] },
      cors: false,
    },
    logLevel: 'error',
  })
  try {
    await server.listen()
    return server
  } catch (e) {
    await server.close()
    throw e
  }
}
export const shot = (head: string, width: number) => join(dir, head + '-' + width + '.png')
export async function verify(s: Proposal, progress: (msg: string) => void) {
  const browser = await chromium.launch()
  try {
    for (const head of [s.base, s.head]) {
      if (head === s.base && [390, 1440].every((w) => existsSync(shot(head, w)))) continue
      const server = await preview(materialize(head))
      try {
        for (const width of [1440, 390]) {
          const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 980 } })
          page.setDefaultTimeout(12000)
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await page.goto(server.resolvedUrls!.local[0])
          await page.locator('article').first().waitFor()
          await page.evaluate(() => document.fonts.ready.then(() => true))
          if (
            (await page.locator('article').count()) !== products.length ||
            (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
          )
            throw Error('Missing items or horizontal overflow at ' + width + 'px')
          for (const p of products) {
            const card = page.locator('[data-product="' + p.id + '"]')
            const age = await card.locator('.age').allTextContents()
            const expected = head !== s.base && s.layout.order.includes('age') ? p.age : ''
            if (
              (expected ? age.length !== 1 || !age[0].endsWith(expected) : age.length !== 0) ||
              !(await card.innerText()).toLowerCase().includes(p.name.toLowerCase()) ||
              !(await card.locator('.price').innerText()).includes(p.price.toFixed(2))
            )
              throw Error('Incorrect card content for ' + p.name)
          }
          await page.screenshot({ path: shot(head, width), fullPage: true })
          const favorites = head === s.base || s.layout.favorites !== false
          const save = page.getByRole('button', { name: /^Save / })
          const favoritesTab = page.getByRole('button', { name: 'Favorites', exact: true })
          if (
            (await save.count()) !== (favorites ? products.length : 0) ||
            (await favoritesTab.count()) !== Number(favorites)
          )
            throw Error('Unexpected favorites controls')
          if (favorites) {
            await save.first().click()
            await favoritesTab.click()
            if ((await page.locator('article').count()) !== 1) throw Error('Favorites filtering failed')
            await page.getByRole('button', { name: 'Shop', exact: true }).click()
          }
          await page.getByLabel('Add Helles Lager', { exact: true }).click()
          await page.getByRole('button', { name: 'Cart 1' }).waitFor()
          await page.getByLabel('Search products').click()
          await page.getByLabel('Search drinks').fill('Pale Ale')
          if (
            (await page.locator('article').count()) !== 1 ||
            (await page.locator('.age').count()) ||
            errors.length
          )
            throw Error('Search or page error')
          await page.close()
          if (head === s.head)
            progress(width + 'px · 8 cards, prices, restrictions, favorites, cart and search passed')
        }
      } finally {
        await server.close()
      }
    }
  } finally {
    await browser.close()
  }
}
