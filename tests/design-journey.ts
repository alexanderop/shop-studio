import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', console.error)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = (name: string) => button(name).click()
  await page.goto('http://127.0.0.1:' + (process.env.STUDIO_PORT || 4177))
  if (process.argv.includes('--new')) {
    await click('New proposal')
    // Opening a proposal closes dialogs, so wait until Studio has finished switching.
    const opened = page.waitForResponse('**/command')
    await click('Start new proposal')
    await opened
    await page.waitForTimeout(500)
    await page.getByText('What should we build?').waitFor()
  }
  const shop = page.frameLocator('[title="Application preview"]')
  await shop.getByRole('button', { name: 'Add Helles Lager' }).waitFor()
  const brand = () =>
    shop.locator('html').evaluate((el) => getComputedStyle(el).getPropertyValue('--brand'))
  const original = await brand()
  assert(original)
  await page.screenshot({ path: '.studio/grove.png' })
  await click('Design system')
  const gallery = page.frameLocator('[title="Component examples"]')
  await gallery.getByRole('button', { name: 'Open example' }).waitFor()
  await page.screenshot({ path: '.studio/library.png' })
  await gallery.getByRole('button', { name: 'Open example' }).click()
  await gallery.getByRole('button', { name: 'Close example' }).click()
  await click('Usage')
  await page.getByText('ProductCard.vue', { exact: true }).waitFor()
  await click('Colors')
  await page.getByLabel('brand', { exact: true }).fill('#563a97')
  await gallery.locator('html').evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        function poll() {
          if (getComputedStyle(el).getPropertyValue('--brand') === '#563a97') resolve()
          else requestAnimationFrame(poll)
        }
        poll()
      }),
  )
  assert.equal(await brand(), original)
  await click('Typography')
  await page.getByLabel('Heading font').selectOption('Georgia')
  await click('Spacing')
  await page.getByLabel(/Corner radius/).fill('18')
  await click('Guidelines')
  await page.getByLabel('Design guidelines').fill('Use consistent button variants.')
  await page.setViewportSize({ width: 390, height: 844 })
  assert(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await page.screenshot({ path: '.studio/library-mobile.png' })
  await page.setViewportSize({ width: 1440, height: 940 })
  await click('Reset')
  assert(await button('Save changes').isDisabled())
  if (process.argv.includes('--save')) {
    await click('Colors')
    await page.getByLabel('brand', { exact: true }).fill('#563a97')
    await click('Save changes')
    await page.getByText('Shop checks passed', { exact: true }).waitFor({ timeout: 60000 })
    await shop.getByRole('button', { name: 'Add Helles Lager' }).waitFor()
    assert.equal(await brand(), '#563a97')
    await click('Undo last edit')
    await page.getByText('Original files restored.', { exact: false }).first().waitFor()
    await shop.getByRole('button', { name: 'Add Helles Lager' }).waitFor()
    assert.equal(await brand(), original)
  } else await click('Close dialog')
  console.log('Design manager journey passed')
} finally {
  await browser.close()
}
