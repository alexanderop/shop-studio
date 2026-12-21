import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch()
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 920 } })
  p.setDefaultTimeout(8000)
  p.on('pageerror', console.error)
  const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
  await p.goto('http://127.0.0.1:' + (process.env.STUDIO_PORT || 4177))
  const shop = p.frameLocator('iframe')
  await p.locator('.branch').waitFor()
  {
    const previous = await p.locator('.branch').getAttribute('data-proposal')
    await click('New proposal')
    await click('Start new proposal')
    await p.waitForFunction(
      (old) => document.querySelector('.branch')?.getAttribute('data-proposal') !== old,
      previous,
    )
  }
  await shop.locator('[data-product="1"]').waitFor()
  assert.equal(await p.locator('.apiBtn').count(), 0)
  await p.getByLabel('Project menu').click()
  await click('Show developer details')
  await click('Close dialog')
  await p.locator('.apiBtn').waitFor()
  await p.getByText('What should we build?').waitFor()
  await p.evaluate(() => document.fonts.ready.then(() => true))
  await p.screenshot({ path: '.studio/ux.png' })
  await p.locator('.apiBtn').click()
  await p.getByText('GET /api/products', { exact: true }).first().waitFor()
  await click('Assistant')
  await click('Edit text')
  await shop.getByRole('heading', { name: 'Drinks & more' }).click()
  await p.getByLabel('Replacement text').fill('Your drinks')
  await click('Add to prompt')
  const box = p.getByLabel('Describe a change')
  assert.match(await box.inputValue(), /Your drinks/)
  await box.fill('')
  await p.locator('.chip').click()
  await p.setViewportSize({ width: 390, height: 844 })
  await p.screenshot({ path: '.studio/phone.png' })
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Preview')
  await shop.locator('[data-product="1"]').waitFor()
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Select')
  await shop.getByRole('heading', { name: 'Drinks & more' }).click()
  await p.locator('.chip').waitFor()
  await p.getByLabel('Project menu').click()
  await p.getByLabel('Search proposals').fill('absent-search-marker')
  assert.equal(await p.locator('.saved').count(), 0)
  await p.getByLabel('Search proposals').fill('')
  assert((await p.locator('.saved').count()) > 0)
  await click('Close dialog')
  if (process.argv.includes('--plan')) {
    await click('Plan')
    await box.fill(
      'How would you display the total product count with a new API route? Give a two sentence plan.',
    )
    await click('Send request')
    await p.getByText('Use plan in Build').waitFor({ timeout: 90000 })
    await click('Use plan in Build')
    assert.match(await box.inputValue(), /Implement this plan/)
    assert.equal(await p.locator('.reviewButton.primary').count(), 0)
  }
  console.log('UX checks passed')
} finally {
  await b.close()
}
