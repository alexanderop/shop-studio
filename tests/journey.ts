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
    const previous = await page.locator('.branch').getAttribute('data-proposal')
    await click('New proposal')
    await click('Start new proposal')
    await page.waitForFunction(
      (old) => document.querySelector('.branch')?.getAttribute('data-proposal') !== old,
      previous,
    )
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
    await click('Select')
    await shop.getByRole('heading', { name: 'Drinks & more' }).click()
    await page.locator('.chip').waitFor()
    const send = async (text: string) => {
      await page.getByLabel('Describe a change').fill(text)
      await click('Send request')
    }
    await send(
      'Create a separate Vue component in components/Welcome.vue and import it into App.vue. It should show a slim dismissible bar above the header with exact text "Fresh arrivals" and a button labeled "Dismiss". Keep the existing app intact.',
    )
    const verified = page.getByText('Desktop and mobile checks passed.', { exact: false })
    await verified.first().waitFor({ timeout: 320000 })
    assert(duplicateChecked)
    await shop.getByText('Fresh arrivals', { exact: true }).waitFor()
    await shop.getByRole('button', { name: 'Dismiss' }).click()
    await shop.getByText('Fresh arrivals', { exact: true }).waitFor({ state: 'hidden' })
    await page.reload()
    await shop.getByText('Fresh arrivals', { exact: true }).waitFor()
    await click('Mobile')
    await page.screenshot({ path: '.studio/edited.png' })
    await page.locator('.wide').first().click()
    await click('Before')
    await click('Phone')
    await click('After')
    await page.locator('summary').click()
    assert.match(await page.locator('pre').innerText(), /components\/Welcome.vue/)
    await page.getByLabel('Check 1', { exact: true }).waitFor()
    await click('Close dialog')
    await send('Change only the message in the bar you just created to exactly "Today only".')
    await verified.nth(1).waitFor({ timeout: 320000 })
    await shop.getByText('Today only', { exact: true }).waitFor()
    await click('Undo last edit')
    await verified.nth(2).waitFor({ timeout: 60000 })
    await shop.getByText('Fresh arrivals', { exact: true }).waitFor()
    await click('Undo last edit')
    await page.getByText('Original files restored.', { exact: false }).waitFor()
    await shop.getByText('Fresh arrivals', { exact: true }).waitFor({ state: 'detached' })
    console.log(
      'Passed: picker, duplicate commands, multi-file edit, dismissal, reload, review, follow-up, two undos.',
    )
  }
} finally {
  await browser.close()
}
