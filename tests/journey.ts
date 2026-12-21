import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.on('pageerror', (e) => console.error(e.message))
  page.setDefaultTimeout(15000)
  await page.goto('http://127.0.0.1:' + (process.env.STUDIO_PORT || 4177))
  const shop = page.frameLocator('iframe')
  const beer = shop.locator('[data-product="1"]')
  await beer.waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: '.studio/studio.png' })
  if (!process.argv.includes('--live')) process.exitCode = 0
  else {
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    const previous = await page.locator('.branch').textContent()
    await click('New proposal')
    await click('Start new proposal')
    await page.waitForFunction((old) => document.querySelector('.branch')?.textContent !== old, previous)
    await beer.waitFor()
    let duplicateChecked = false
    await page.route('**/command', async (route) => {
      const command = route.request().postDataJSON()
      if (command.action !== 'prompt') return route.continue()
      const response = await route.fetch()
      assert.equal(response.status(), 200)
      assert.equal((await route.fetch()).status(), 200)
      assert.equal((await route.fetch({ postData: { ...command, text: 'conflict' } })).status(), 409)
      assert.equal(
        (await route.fetch({ postData: { ...command, id: crypto.randomUUID() } })).status(),
        409,
      )
      duplicateChecked = true
      await route.fulfill({ response })
    })
    assert.equal(await shop.locator('.age').count(), 0)
    await click('Select')
    await beer.click()
    await page.getByText('Helles Lager · Product card').waitFor()
    await click('Add an age warning')
    await click('Send request')
    await page
      .getByText('Updated ProductCard.vue', { exact: false })
      .or(page.getByText('Review ProductCard.vue'))
      .or(page.getByText('Attention needed'))
      .first()
      .waitFor({ timeout: 135000 })
    await page.getByText('Review ProductCard.vue').waitFor({ timeout: 60000 })
    await shop.locator('.age').first().waitFor()
    assert(duplicateChecked)
    await page.reload()
    await beer.waitFor()
    assert.equal(await shop.locator('.age').count(), 3)
    assert.match(await beer.innerText(), /16\+/)
    assert.doesNotMatch(await shop.locator('[data-product="5"]').innerText(), /16\+/)
    await click('Mobile')
    await page.screenshot({ path: '.studio/edited.png' })
    await click('Review ProductCard.vue')
    await click('Before')
    await click('390px')
    await click('After')
    await page.locator('summary').click()
    assert.match(await page.locator('pre').innerText(), /product.age/)
    await page.screenshot({ path: '.studio/review.png' })
    await click('Apply changes')
    await page.getByText('Applied to this proposal only.', { exact: false }).waitFor()
    console.log('Selection, real edit, HMR/reload, conditional labels, review and approval passed')
    await click('Undo last edit')
    await page.getByText('Original card restored.', { exact: false }).waitFor({ timeout: 60000 })
    await page.getByRole('button', { name: 'Review changes 0' }).waitFor()
    await shop.locator('.age').first().waitFor({ state: 'detached' })
    console.log('Undo and duplicate command checks passed')
  }
} finally {
  await browser.close()
}
